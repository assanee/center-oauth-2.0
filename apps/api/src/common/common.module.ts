import {
  Module,
  NestModule,
  MiddlewareConsumer,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CspReportController } from './controllers/csp-report.controller';
import { RequestIdMiddleware } from './middleware/request-id.middleware';
import { WinstonLoggerService } from './services/winston-logger.service';
import { SqlSecurityAuditor } from './services/sql-security-auditor.service';

/**
 * Common module for shared functionality
 * - CSP violation reporting
 * - Request ID tracking
 * - Structured logging (Winston)
 * - SQL security auditing
 * - Input sanitization (global pipe in main.ts)
 * - Rate limit headers (global interceptor in main.ts)
 */
@Module({
  imports: [ConfigModule, TypeOrmModule],
  controllers: [CspReportController],
  providers: [
    {
      provide: WinstonLoggerService,
      useFactory: (configService: ConfigService) => {
        return new WinstonLoggerService(configService);
      },
      inject: [ConfigService],
    },
    SqlSecurityAuditor,
  ],
  exports: [WinstonLoggerService, SqlSecurityAuditor],
})
export class CommonModule implements NestModule, OnModuleInit {
  constructor(private sqlAuditor: SqlSecurityAuditor) {}

  configure(consumer: MiddlewareConsumer) {
    // Apply Request ID middleware to all routes
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }

  async onModuleInit() {
    // Run SQL security audit on startup
    await this.sqlAuditor.auditQueries();
  }
}
