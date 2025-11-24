import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { WinstonLoggerService } from '../services/winston-logger.service';

/**
 * Enhanced logging interceptor with structured logging and request tracking
 */
@Injectable()
export class EnhancedLoggingInterceptor implements NestInterceptor {
  private readonly logger: Logger | WinstonLoggerService;

  constructor(logger?: WinstonLoggerService) {
    this.logger = logger || new Logger(EnhancedLoggingInterceptor.name);
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const { method, url, body, headers } = request;
    const requestId = (request as any).id;
    const userAgent = headers['user-agent'];
    const ip = headers['x-forwarded-for'] || request.ip;

    const startTime = Date.now();

    // Log incoming request
    if (this.logger instanceof WinstonLoggerService) {
      this.logger.logWithMetadata('info', `Incoming ${method} ${url}`, {
        requestId,
        method,
        url,
        ip,
        userAgent,
        // Don't log sensitive data like passwords
        body: this.sanitizeBody(body),
      });
    } else {
      this.logger.log(`[${requestId}] ${method} ${url} - ${ip}`);
    }

    return next.handle().pipe(
      tap({
        next: (data) => {
          const response = context.switchToHttp().getResponse();
          const { statusCode } = response;
          const responseTime = Date.now() - startTime;

          // Log successful response
          if (this.logger instanceof WinstonLoggerService) {
            this.logger.logWithMetadata('info', `Response ${method} ${url}`, {
              requestId,
              method,
              url,
              statusCode,
              responseTime,
              responseSize: JSON.stringify(data).length,
            });
          } else {
            this.logger.log(
              `[${requestId}] ${method} ${url} ${statusCode} - ${responseTime}ms`,
            );
          }
        },
        error: (error) => {
          const responseTime = Date.now() - startTime;

          // Log error response
          if (this.logger instanceof WinstonLoggerService) {
            this.logger.error(
              `Error ${method} ${url}`,
              error.stack,
              undefined,
              {
                requestId,
                method,
                url,
                errorName: error.name,
                errorMessage: error.message,
                responseTime,
              },
            );
          } else {
            this.logger.error(
              `[${requestId}] ${method} ${url} - Error: ${error.message}`,
              error.stack,
            );
          }
        },
      }),
    );
  }

  /**
   * Remove sensitive fields from request body
   */
  private sanitizeBody(body: any): any {
    if (!body || typeof body !== 'object') {
      return body;
    }

    const sensitiveFields = [
      'password',
      'passwordConfirm',
      'currentPassword',
      'newPassword',
      'token',
      'refreshToken',
      'accessToken',
      'secret',
      'apiKey',
      'clientSecret',
    ];

    const sanitized = { ...body };

    for (const field of sensitiveFields) {
      if (field in sanitized) {
        sanitized[field] = '[REDACTED]';
      }
    }

    return sanitized;
  }
}
