import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

/**
 * Middleware to add unique request ID to each request
 * Helps with request tracing and debugging across logs
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  private readonly logger = new Logger(RequestIdMiddleware.name);

  use(req: Request, res: Response, next: NextFunction) {
    // Try to get request ID from header, or generate new one
    const requestId = (req.headers['x-request-id'] as string) || uuidv4();

    // Attach request ID to request object for use in controllers/services
    (req as any).id = requestId;

    // Add request ID to response headers
    res.setHeader('X-Request-ID', requestId);

    // Log request with ID
    this.logger.log(`[${requestId}] ${req.method} ${req.url}`);

    next();
  }
}
