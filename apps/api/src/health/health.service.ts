import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { HealthIndicatorResult, HealthIndicator } from '@nestjs/terminus';
import { createClient } from 'redis';

export interface HealthStatus {
  status: 'ok' | 'error';
  timestamp: string;
  version: string;
  uptime: number;
  environment: string;
}

export interface SystemHealth {
  memory: NodeJS.MemoryUsage;
  cpu: any;
  disk?: any;
  network?: any;
}

export interface ServiceHealth {
  database: {
    status: 'up' | 'down';
    responseTime?: number;
    error?: string;
  };
  redis: {
    status: 'up' | 'down';
    responseTime?: number;
    error?: string;
  };
  email: {
    status: 'up' | 'down' | 'not_configured';
    provider?: string;
    error?: string;
  };
  external?: {
    [key: string]: {
      status: 'up' | 'down';
      responseTime?: number;
      error?: string;
    };
  };
}

@Injectable()
export class HealthService extends HealthIndicator {
  private readonly logger = new Logger(HealthService.name);
  private redisClient: ReturnType<typeof createClient> | null = null;

  constructor(
    private readonly configService: ConfigService,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {
    super();
    this.initializeRedis();
  }

  private async initializeRedis() {
    try {
      const redisHost = this.configService.get('REDIS_HOST', 'localhost');
      const redisPort = this.configService.get('REDIS_PORT', 6379);
      const redisPassword = this.configService.get('REDIS_PASSWORD');

      this.redisClient = createClient({
        socket: {
          host: redisHost,
          port: redisPort,
        },
        password: redisPassword,
      });

      this.redisClient.on('error', (err) => {
        this.logger.error('Redis connection error:', err);
      });

      await this.redisClient.connect();
    } catch (error) {
      this.logger.error('Failed to initialize Redis client:', error);
      this.redisClient = null;
    }
  }

  async getBasicHealth(): Promise<HealthStatus> {
    const packageJson = require('../../package.json');

    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: packageJson.version || '1.0.0',
      uptime: Math.floor(process.uptime()),
      environment: this.configService.get('NODE_ENV', 'development'),
    };
  }

  async getSystemHealth(): Promise<SystemHealth> {
    const memory = process.memoryUsage();

    // Get CPU usage (simplified)
    const cpuUsage = process.cpuUsage();

    return {
      memory: {
        rss: memory.rss,
        heapTotal: memory.heapTotal,
        heapUsed: memory.heapUsed,
        external: memory.external,
        arrayBuffers: memory.arrayBuffers,
      },
      cpu: {
        user: cpuUsage.user,
        system: cpuUsage.system,
      },
    };
  }

  async getServiceHealth(): Promise<ServiceHealth> {
    const [databaseHealth, redisHealth, emailHealth] = await Promise.all([
      this.checkDatabaseHealth(),
      this.checkRedisHealth(),
      this.checkEmailHealth(),
    ]);

    return {
      database: databaseHealth,
      redis: redisHealth,
      email: emailHealth,
    };
  }

  async checkRedis(): Promise<HealthIndicatorResult> {
    const key = 'redis_health_check';
    const startTime = Date.now();

    try {
      if (!this.redisClient || !this.redisClient.isOpen) {
        throw new Error('Redis client not connected');
      }

      await this.redisClient.set(key, 'ok', { EX: 10 });
      const result = await this.redisClient.get(key);
      const responseTime = Date.now() - startTime;

      if (result !== 'ok') {
        throw new Error('Redis health check failed');
      }

      return this.getStatus('redis', true, { responseTime });
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.logger.error('Redis health check failed:', error);
      return this.getStatus('redis', false, {
        responseTime,
        error: error.message
      });
    }
  }

  async checkEmail(): Promise<HealthIndicatorResult> {
    const emailService = this.configService.get('EMAIL_SERVICE');

    if (!emailService || emailService === 'none') {
      return this.getStatus('email', true, {
        status: 'not_configured'
      });
    }

    try {
      // Basic configuration check
      const smtpHost = this.configService.get('SMTP_HOST');
      const smtpPort = this.configService.get('SMTP_PORT');

      if (!smtpHost || !smtpPort) {
        throw new Error('SMTP configuration incomplete');
      }

      return this.getStatus('email', true, {
        provider: emailService,
        host: smtpHost,
        port: smtpPort,
      });
    } catch (error) {
      this.logger.error('Email health check failed:', error);
      return this.getStatus('email', false, {
        error: error.message
      });
    }
  }

  private async checkDatabaseHealth() {
    const startTime = Date.now();

    try {
      await this.dataSource.query('SELECT 1');
      const responseTime = Date.now() - startTime;

      return {
        status: 'up' as const,
        responseTime,
      };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.logger.error('Database health check failed:', error);

      return {
        status: 'down' as const,
        responseTime,
        error: error.message,
      };
    }
  }

  private async checkRedisHealth() {
    const startTime = Date.now();

    try {
      if (!this.redisClient || !this.redisClient.isOpen) {
        throw new Error('Redis client not connected');
      }

      await this.redisClient.ping();
      const responseTime = Date.now() - startTime;

      return {
        status: 'up' as const,
        responseTime,
      };
    } catch (error) {
      const responseTime = Date.now() - startTime;

      return {
        status: 'down' as const,
        responseTime,
        error: error.message,
      };
    }
  }

  private async checkEmailHealth() {
    const emailService = this.configService.get('EMAIL_SERVICE');

    if (!emailService || emailService === 'none') {
      return {
        status: 'not_configured' as const,
      };
    }

    try {
      // Basic configuration check
      const smtpHost = this.configService.get('SMTP_HOST');
      const smtpPort = this.configService.get('SMTP_PORT');

      if (!smtpHost || !smtpPort) {
        throw new Error('SMTP configuration incomplete');
      }

      return {
        status: 'up' as const,
        provider: emailService,
      };
    } catch (error) {
      return {
        status: 'down' as const,
        error: error.message,
      };
    }
  }
}