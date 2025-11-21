import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ConfigService } from '@nestjs/config';

interface ErrorLog {
  timestamp: string;
  method: string;
  url: string;
  statusCode: number;
  message: string;
  stack?: string;
  userAgent?: string;
  ip?: string;
  userId?: string;
  requestId?: string;
  correlationId?: string;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly configService: ConfigService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const { status, message, errorCode, details } = this.getErrorInfo(exception);
    const timestamp = new Date().toISOString();
    const requestId = request.headers['x-request-id'] as string;
    const correlationId = request.headers['x-correlation-id'] as string;

    // Create structured error log
    const errorLog: ErrorLog = {
      timestamp,
      method: request.method,
      url: request.url,
      statusCode: status,
      message: message,
      userAgent: request.get('User-Agent'),
      ip: this.getClientIp(request),
      userId: (request as any).user?.id,
      requestId,
      correlationId,
    };

    // Add stack trace for 5xx errors in development
    if (
      status >= 500 &&
      this.configService.get('NODE_ENV') === 'development' &&
      exception instanceof Error
    ) {
      errorLog.stack = exception.stack;
    }

    // Log error
    if (status >= 500) {
      this.logger.error(errorLog);
    } else if (status >= 400) {
      this.logger.warn(errorLog);
    }

    // Send response
    const errorResponse = {
      error: {
        code: errorCode,
        message: message,
        statusCode: status,
        timestamp,
        path: request.url,
        ...(requestId && { requestId }),
        ...(correlationId && { correlationId }),
        ...(details && { details }),
      },
    };

    // Don't expose internal error details in production
    if (
      status >= 500 &&
      this.configService.get('NODE_ENV') === 'production'
    ) {
      errorResponse.error.message = 'Internal server error';
    }

    response.status(status).json(errorResponse);
  }

  private getErrorInfo(exception: unknown): {
    status: number;
    message: string;
    errorCode: string;
    details?: any;
  } {
    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      const status = exception.getStatus();

      if (typeof response === 'object' && response !== null) {
        return {
          status,
          message: (response as any).message || exception.message,
          errorCode: (response as any).error || HttpStatus[status],
          details: (response as any).details,
        };
      }

      return {
        status,
        message: exception.message,
        errorCode: HttpStatus[status] || 'UNKNOWN_ERROR',
      };
    }

    if (exception instanceof Error) {
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        message: exception.message,
        errorCode: 'INTERNAL_SERVER_ERROR',
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'An unexpected error occurred',
      errorCode: 'INTERNAL_SERVER_ERROR',
    };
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
}