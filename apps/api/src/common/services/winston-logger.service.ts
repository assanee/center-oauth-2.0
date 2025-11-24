import { Injectable, LoggerService } from '@nestjs/common';
import * as winston from 'winston';
import { ConfigService } from '@nestjs/config';

/**
 * Winston-based structured logging service
 * Provides JSON-formatted logs for production and readable logs for development
 */
@Injectable()
export class WinstonLoggerService implements LoggerService {
  private logger: winston.Logger;
  private context?: string;

  constructor(
    private configService?: ConfigService,
    context?: string,
  ) {
    this.context = context;
    const isProduction = this.configService?.get('NODE_ENV') === 'production';

    // Configure log format based on environment
    const logFormat = isProduction
      ? winston.format.combine(
          winston.format.timestamp(),
          winston.format.errors({ stack: true }),
          winston.format.json(),
        )
      : winston.format.combine(
          winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
          winston.format.errors({ stack: true }),
          winston.format.colorize(),
          winston.format.printf(
            ({ timestamp, level, message, context, requestId, ...meta }) => {
              let msg = `${timestamp} [${level}]`;
              if (context) msg += ` [${context}]`;
              if (requestId) msg += ` [${requestId}]`;
              msg += `: ${message}`;

              // Add metadata if present
              const metaStr = Object.keys(meta).length
                ? JSON.stringify(meta, null, 2)
                : '';
              return metaStr ? `${msg}\n${metaStr}` : msg;
            },
          ),
        );

    // Configure transports
    const transports: winston.transport[] = [new winston.transports.Console()];

    // Add file transports in production
    if (isProduction) {
      transports.push(
        new winston.transports.File({
          filename: 'logs/error.log',
          level: 'error',
          maxsize: 5242880, // 5MB
          maxFiles: 5,
        }),
        new winston.transports.File({
          filename: 'logs/combined.log',
          maxsize: 5242880, // 5MB
          maxFiles: 10,
        }),
      );
    }

    this.logger = winston.createLogger({
      level: this.configService?.get('LOG_LEVEL', 'info'),
      format: logFormat,
      transports,
      exitOnError: false,
    });
  }

  /**
   * Set context for all subsequent logs
   */
  setContext(context: string) {
    this.context = context;
  }

  /**
   * Log info level message
   */
  log(message: string, context?: string, metadata?: any) {
    this.logger.info(message, {
      context: context || this.context,
      ...metadata,
    });
  }

  /**
   * Log error level message
   */
  error(message: string, trace?: string, context?: string, metadata?: any) {
    this.logger.error(message, {
      context: context || this.context,
      trace,
      ...metadata,
    });
  }

  /**
   * Log warning level message
   */
  warn(message: string, context?: string, metadata?: any) {
    this.logger.warn(message, {
      context: context || this.context,
      ...metadata,
    });
  }

  /**
   * Log debug level message
   */
  debug(message: string, context?: string, metadata?: any) {
    this.logger.debug(message, {
      context: context || this.context,
      ...metadata,
    });
  }

  /**
   * Log verbose level message
   */
  verbose(message: string, context?: string, metadata?: any) {
    this.logger.verbose(message, {
      context: context || this.context,
      ...metadata,
    });
  }

  /**
   * Log with custom level and metadata
   */
  logWithMetadata(level: string, message: string, metadata: any) {
    this.logger.log(level, message, {
      context: this.context,
      ...metadata,
    });
  }
}
