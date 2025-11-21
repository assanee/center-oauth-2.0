import { Controller, Get } from '@nestjs/common';
import { HealthService } from './health.service';
import {
  HealthCheck,
  HealthCheckService,
  HttpHealthIndicator,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';

@Controller('health')
export class HealthController {
  constructor(
    private readonly healthService: HealthService,
    private readonly health: HealthCheckService,
    private readonly http: HttpHealthIndicator,
    private readonly db: TypeOrmHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([
      () => this.db.pingCheck('database'),
      () => this.healthService.checkRedis(),
      () => this.healthService.checkEmail(),
    ]);
  }

  @Get('live')
  getLiveness() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
    };
  }

  @Get('ready')
  @HealthCheck()
  getReadiness() {
    return this.health.check([
      () => this.db.pingCheck('database'),
      () => this.healthService.checkRedis(),
    ]);
  }

  @Get('detailed')
  async getDetailedHealth() {
    const basicHealth = await this.healthService.getBasicHealth();
    const systemHealth = await this.healthService.getSystemHealth();
    const serviceHealth = await this.healthService.getServiceHealth();

    return {
      ...basicHealth,
      system: systemHealth,
      services: serviceHealth,
    };
  }
}