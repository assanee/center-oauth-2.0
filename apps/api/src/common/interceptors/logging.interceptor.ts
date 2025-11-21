import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request, Response } from 'express';
import { randomUUID } from 'crypto';

interface RequestLog {
  requestId: string;
  method: string;
  url: string;
  userAgent?: string;
  ip: string;
  userId?: string;
  timestamp: string;
  duration?: number;
  statusCode?: number;
  contentLength?: number;
}

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    const requestId = request.headers['x-request-id'] as string || randomUUID();
    const startTime = Date.now();

    // Add request ID to request object for use in other parts of the application
    (request as any).requestId = requestId;
    response.setHeader('X-Request-ID', requestId);

    const requestLog: RequestLog = {
      requestId,
      method: request.method,
      url: request.url,
      userAgent: request.get('User-Agent'),
      ip: this.getClientIp(request),
      userId: (request as any).user?.id,
      timestamp: new Date().toISOString(),
    };

    // Log request (but skip health check and static assets)
    if (!this.shouldSkipLogging(request.url)) {
      this.logger.log(`→ ${request.method} ${request.url}`, JSON.stringify(requestLog));
    }

    return next.handle().pipe(
      tap(() => {
        const duration = Date.now() - startTime;
        const responseLog: RequestLog = {
          ...requestLog,
          duration,
          statusCode: response.statusCode,
          contentLength: response.get('content-length')
            ? parseInt(response.get('content-length') as string)
            : undefined,
        };

        // Log response (but skip health check and static assets)
        if (!this.shouldSkipLogging(request.url)) {
          const statusEmoji = this.getStatusEmoji(response.statusCode);
          this.logger.log(
            `← ${statusEmoji} ${response.statusCode} ${duration}ms`,
            JSON.stringify(responseLog)
          );
        }

        // Log slow requests (> 1 second)
        if (duration > 1000) {
          this.logger.warn(`Slow request detected: ${duration}ms`, JSON.stringify(responseLog));
        }
      }),
    );
  }

  private getClientIp(request: Request): string {
    const forwarded = request.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') {
      return forwarded.split(',')[0].trim();
    }

    return (
      request.headers['x-real-ip'] as string ||
      request.connection.remoteAddress ||
      request.ip ||
      'unknown'
    );
  }

  private shouldSkipLogging(url: string): boolean {
    const skipPatterns = [
      '/health',
      '/metrics',
      '/favicon.ico',
      '/.well-known/',
      '/static/',
      '/assets/',
    ];

    return skipPatterns.some(pattern => url.includes(pattern));
  }

  private getStatusEmoji(statusCode: number): string {
    if (statusCode >= 200 && statusCode < 300) return '✅';
    if (statusCode >= 300 && statusCode < 400) return '↩️';
    if (statusCode >= 400 && statusCode < 500) return '❌';
    if (statusCode >= 500) return '💥';
    return '❓';
  }
}