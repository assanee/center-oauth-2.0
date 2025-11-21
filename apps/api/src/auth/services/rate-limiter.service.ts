import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Redis from 'ioredis';

interface RateLimitRecord {
  attempts: number;
  windowStart: number;
  lastAttempt: number;
}

@Injectable()
export class RateLimiterService {
  private readonly logger = new Logger(RateLimiterService.name);
  private redis: Redis.Redis | null = null;
  private readonly useRedis: boolean;

  // Fallback in-memory storage when Redis is not available
  private attemptStore = new Map<string, RateLimitRecord>();

  // Rate limiting configuration (loaded from environment)
  private readonly MAX_ATTEMPTS: number;
  private readonly WINDOW_SIZE_MS: number;
  private readonly LOCKOUT_DURATION_MS: number;

  constructor(private configService: ConfigService) {
    this.useRedis = this.configService.get<boolean>('REDIS_ENABLED', false);

    // Load rate limit configuration from environment
    this.MAX_ATTEMPTS = this.configService.get<number>('RATE_LIMIT_MAX_ATTEMPTS', 5);
    this.WINDOW_SIZE_MS = this.configService.get<number>('RATE_LIMIT_WINDOW_SIZE_MS', 5 * 60 * 1000);
    this.LOCKOUT_DURATION_MS = this.configService.get<number>('RATE_LIMIT_LOCKOUT_DURATION_MS', 15 * 60 * 1000);

    this.initializeRedis();
  }

  private async initializeRedis(): Promise<void> {
    if (!this.useRedis) {
      this.logger.log('🔧 Redis disabled, using in-memory rate limiting');
      return;
    }

    try {
      const redisConfig = {
        host: this.configService.get<string>('REDIS_HOST', 'localhost'),
        port: this.configService.get<number>('REDIS_PORT', 6379),
        password: this.configService.get<string>('REDIS_PASSWORD'),
        db: this.configService.get<number>('REDIS_DB', 0),
        retryDelayOnFailover: 100,
        enableReadyCheck: false,
        maxRetriesPerRequest: 3,
        lazyConnect: true,
      };

      this.redis = new Redis.Redis(redisConfig);

      this.redis.on('connect', () => {
        this.logger.log('✅ Redis connected for rate limiting');
      });

      this.redis.on('error', (error) => {
        this.logger.error('❌ Redis connection error:', error);
        this.redis = null; // Fall back to in-memory
      });

      this.redis.on('close', () => {
        this.logger.warn('⚠️ Redis connection closed, falling back to in-memory');
        this.redis = null;
      });

      // Test connection
      await this.redis.ping();
      this.logger.log('🚀 Redis rate limiter initialized successfully');
    } catch (error) {
      this.logger.error('❌ Failed to initialize Redis, using in-memory fallback:', error);
      this.redis = null;
    }
  }

  async checkRateLimit(
    userId: string,
    action: 'backup_code' | 'totp' | 'login'
  ): Promise<{
    allowed: boolean;
    attemptsRemaining: number;
    windowResetTime: number;
    isLocked: boolean;
  }> {
    const key = `rate_limit:${action}:${userId}`;
    const now = Date.now();

    if (this.redis) {
      return this.checkRateLimitRedis(key, now);
    } else {
      return this.checkRateLimitMemory(key, now);
    }
  }

  private async checkRateLimitRedis(key: string, now: number): Promise<{
    allowed: boolean;
    attemptsRemaining: number;
    windowResetTime: number;
    isLocked: boolean;
  }> {
    try {
      const recordStr = await this.redis!.get(key);
      let record: RateLimitRecord;

      if (!recordStr) {
        record = {
          attempts: 0,
          windowStart: now,
          lastAttempt: now
        };
      } else {
        record = JSON.parse(recordStr);

        // Reset window if needed
        if ((now - record.windowStart) > this.WINDOW_SIZE_MS) {
          record = {
            attempts: 0,
            windowStart: now,
            lastAttempt: now
          };
        }
      }

      // Check if user is in lockout period
      const timeSinceLastAttempt = now - record.lastAttempt;
      const isLocked = record.attempts >= this.MAX_ATTEMPTS && timeSinceLastAttempt < this.LOCKOUT_DURATION_MS;

      // If locked, extend the lockout
      if (isLocked) {
        record.lastAttempt = now;
        await this.redis!.setex(key, Math.ceil(this.LOCKOUT_DURATION_MS / 1000), JSON.stringify(record));

        return {
          allowed: false,
          attemptsRemaining: 0,
          windowResetTime: record.lastAttempt + this.LOCKOUT_DURATION_MS,
          isLocked: true
        };
      }

      // Reset if lockout period has passed
      if (record.attempts >= this.MAX_ATTEMPTS && timeSinceLastAttempt >= this.LOCKOUT_DURATION_MS) {
        record = {
          attempts: 0,
          windowStart: now,
          lastAttempt: now
        };
      }

      const attemptsRemaining = Math.max(0, this.MAX_ATTEMPTS - record.attempts);
      const allowed = record.attempts < this.MAX_ATTEMPTS;

      return {
        allowed,
        attemptsRemaining,
        windowResetTime: record.windowStart + this.WINDOW_SIZE_MS,
        isLocked: false
      };
    } catch (error) {
      this.logger.error('Redis checkRateLimit error, falling back to memory:', error);
      this.redis = null;
      return this.checkRateLimitMemory(key, now);
    }
  }

  private checkRateLimitMemory(key: string, now: number): {
    allowed: boolean;
    attemptsRemaining: number;
    windowResetTime: number;
    isLocked: boolean;
  } {
    let record = this.attemptStore.get(key);

    // Initialize or reset window if needed
    if (!record || (now - record.windowStart) > this.WINDOW_SIZE_MS) {
      record = {
        attempts: 0,
        windowStart: now,
        lastAttempt: now
      };
    }

    // Check if user is in lockout period
    const timeSinceLastAttempt = now - record.lastAttempt;
    const isLocked = record.attempts >= this.MAX_ATTEMPTS && timeSinceLastAttempt < this.LOCKOUT_DURATION_MS;

    // If locked, extend the lockout
    if (isLocked) {
      record.lastAttempt = now;
      this.attemptStore.set(key, record);

      return {
        allowed: false,
        attemptsRemaining: 0,
        windowResetTime: record.lastAttempt + this.LOCKOUT_DURATION_MS,
        isLocked: true
      };
    }

    // Reset if lockout period has passed
    if (record.attempts >= this.MAX_ATTEMPTS && timeSinceLastAttempt >= this.LOCKOUT_DURATION_MS) {
      record = {
        attempts: 0,
        windowStart: now,
        lastAttempt: now
      };
    }

    const attemptsRemaining = Math.max(0, this.MAX_ATTEMPTS - record.attempts);
    const allowed = record.attempts < this.MAX_ATTEMPTS;

    return {
      allowed,
      attemptsRemaining,
      windowResetTime: record.windowStart + this.WINDOW_SIZE_MS,
      isLocked: false
    };
  }

  async recordAttempt(
    userId: string,
    action: 'backup_code' | 'totp' | 'login',
    success: boolean
  ): Promise<void> {
    const key = `rate_limit:${action}:${userId}`;
    const now = Date.now();

    if (this.redis) {
      await this.recordAttemptRedis(key, now, success, action, userId);
    } else {
      this.recordAttemptMemory(key, now, success, action, userId);
    }
  }

  private async recordAttemptRedis(
    key: string,
    now: number,
    success: boolean,
    action: string,
    userId: string
  ): Promise<void> {
    try {
      const recordStr = await this.redis!.get(key);
      let record: RateLimitRecord;

      if (!recordStr || success) {
        if (success) {
          await this.redis!.del(key);
          this.logger.log(`✅ Rate limit reset for ${action}:${userId} after successful attempt`);
          return;
        }

        record = {
          attempts: 0,
          windowStart: now,
          lastAttempt: now
        };
      } else {
        record = JSON.parse(recordStr);

        // Reset window if needed
        if ((now - record.windowStart) > this.WINDOW_SIZE_MS) {
          record = {
            attempts: 0,
            windowStart: now,
            lastAttempt: now
          };
        }
      }

      // Record failed attempt
      record.attempts++;
      record.lastAttempt = now;

      // Set expiration based on the longer of window or lockout duration
      const ttl = Math.max(this.WINDOW_SIZE_MS, this.LOCKOUT_DURATION_MS);
      await this.redis!.setex(key, Math.ceil(ttl / 1000), JSON.stringify(record));

      this.logger.log(`📊 Rate limit: ${record.attempts}/${this.MAX_ATTEMPTS} attempts for ${action}:${userId}`);

      // Log security event for repeated failures
      if (record.attempts >= this.MAX_ATTEMPTS) {
        this.logger.warn(`🚨 SECURITY: User ${userId} exceeded rate limit for ${action}. Locked out for ${this.LOCKOUT_DURATION_MS / 1000 / 60} minutes.`);
      }
    } catch (error) {
      this.logger.error('Redis recordAttempt error, falling back to memory:', error);
      this.redis = null;
      this.recordAttemptMemory(key, now, success, action, userId);
    }
  }

  private recordAttemptMemory(
    key: string,
    now: number,
    success: boolean,
    action: string,
    userId: string
  ): void {
    let record = this.attemptStore.get(key);

    if (!record || (now - record.windowStart) > this.WINDOW_SIZE_MS) {
      record = {
        attempts: 0,
        windowStart: now,
        lastAttempt: now
      };
    }

    // If successful, reset the counter
    if (success) {
      this.attemptStore.delete(key);
      this.logger.log(`✅ Rate limit reset for ${action}:${userId} after successful attempt`);
      return;
    }

    // Record failed attempt
    record.attempts++;
    record.lastAttempt = now;
    this.attemptStore.set(key, record);

    this.logger.log(`📊 Rate limit: ${record.attempts}/${this.MAX_ATTEMPTS} attempts for ${action}:${userId}`);

    // Log security event for repeated failures
    if (record.attempts >= this.MAX_ATTEMPTS) {
      this.logger.warn(`🚨 SECURITY: User ${userId} exceeded rate limit for ${action}. Locked out for ${this.LOCKOUT_DURATION_MS / 1000 / 60} minutes.`);
    }
  }

  // Clean up old records (call periodically)
  async cleanup(): Promise<void> {
    if (this.redis) {
      // Redis automatically handles expiration with TTL, but we can log cleanup
      this.logger.log('🧹 Redis automatically handles rate limit cleanup via TTL');
      return;
    }

    // Clean up in-memory storage
    const now = Date.now();
    const expiredKeys: string[] = [];

    for (const [key, record] of this.attemptStore.entries()) {
      // Remove records older than lockout duration
      if ((now - record.lastAttempt) > this.LOCKOUT_DURATION_MS) {
        expiredKeys.push(key);
      }
    }

    expiredKeys.forEach(key => this.attemptStore.delete(key));

    if (expiredKeys.length > 0) {
      this.logger.log(`🧹 Cleaned up ${expiredKeys.length} expired rate limit records`);
    }
  }

  // Get current status for monitoring
  async getStatus(userId: string, action: string): Promise<{
    attempts: number;
    maxAttempts: number;
    windowStart: number;
    windowSize: number;
    isLocked: boolean;
    lockoutEndsAt?: number;
  }> {
    const key = `rate_limit:${action}:${userId}`;
    const now = Date.now();

    if (this.redis) {
      return this.getStatusRedis(key, now);
    } else {
      return this.getStatusMemory(key, now);
    }
  }

  private async getStatusRedis(key: string, now: number): Promise<{
    attempts: number;
    maxAttempts: number;
    windowStart: number;
    windowSize: number;
    isLocked: boolean;
    lockoutEndsAt?: number;
  }> {
    try {
      const recordStr = await this.redis!.get(key);

      if (!recordStr) {
        return {
          attempts: 0,
          maxAttempts: this.MAX_ATTEMPTS,
          windowStart: now,
          windowSize: this.WINDOW_SIZE_MS,
          isLocked: false
        };
      }

      const record: RateLimitRecord = JSON.parse(recordStr);
      const timeSinceLastAttempt = now - record.lastAttempt;
      const isLocked = record.attempts >= this.MAX_ATTEMPTS && timeSinceLastAttempt < this.LOCKOUT_DURATION_MS;

      return {
        attempts: record.attempts,
        maxAttempts: this.MAX_ATTEMPTS,
        windowStart: record.windowStart,
        windowSize: this.WINDOW_SIZE_MS,
        isLocked,
        lockoutEndsAt: isLocked ? record.lastAttempt + this.LOCKOUT_DURATION_MS : undefined
      };
    } catch (error) {
      this.logger.error('Redis getStatus error, falling back to memory:', error);
      this.redis = null;
      return this.getStatusMemory(key, now);
    }
  }

  private getStatusMemory(key: string, now: number): {
    attempts: number;
    maxAttempts: number;
    windowStart: number;
    windowSize: number;
    isLocked: boolean;
    lockoutEndsAt?: number;
  } {
    const record = this.attemptStore.get(key);

    if (!record) {
      return {
        attempts: 0,
        maxAttempts: this.MAX_ATTEMPTS,
        windowStart: now,
        windowSize: this.WINDOW_SIZE_MS,
        isLocked: false
      };
    }

    const timeSinceLastAttempt = now - record.lastAttempt;
    const isLocked = record.attempts >= this.MAX_ATTEMPTS && timeSinceLastAttempt < this.LOCKOUT_DURATION_MS;

    return {
      attempts: record.attempts,
      maxAttempts: this.MAX_ATTEMPTS,
      windowStart: record.windowStart,
      windowSize: this.WINDOW_SIZE_MS,
      isLocked,
      lockoutEndsAt: isLocked ? record.lastAttempt + this.LOCKOUT_DURATION_MS : undefined
    };
  }
}