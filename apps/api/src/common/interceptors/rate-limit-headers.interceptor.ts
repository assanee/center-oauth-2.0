import { Injectable, NestInterceptor, ExecutionContext, CallHandler, Logger } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

/**
 * Interceptor to add rate limiting headers to responses
 * Provides clients with information about their rate limit status
 */
@Injectable()
export class RateLimitHeadersInterceptor implements NestInterceptor {
  private readonly logger = new Logger(RateLimitHeadersInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();

    // Note: These values should come from the actual rate limiter
    // For now, we set default values
    // In production, integrate with @nestjs/throttler to get actual values

    return next.handle().pipe(
      tap(() => {
        // Add rate limit headers if not already present
        if (!response.getHeader('X-RateLimit-Limit')) {
          // These are example values - should be replaced with actual throttler values
          const limit = this.getRateLimitForRoute(request.route?.path);
          const remaining = limit - 1; // This should come from Redis/throttler
          const resetTime = Math.floor(Date.now() / 1000) + 60; // Reset in 1 minute

          response.setHeader('X-RateLimit-Limit', limit.toString());
          response.setHeader('X-RateLimit-Remaining', remaining.toString());
          response.setHeader('X-RateLimit-Reset', resetTime.toString());
        }
      })
    );
  }

  /**
   * Get rate limit for specific route
   * This should be synchronized with ThrottlerModule configuration
   */
  private getRateLimitForRoute(routePath?: string): number {
    // Map route patterns to their limits (from app.module.ts configuration)
    const routeLimits: Record<string, number> = {
      '/auth/login': 5,
      '/auth/register': 3,
      '/auth/forgot-password': 3,
      '/auth/mfa': 5,
      '/oauth': 10,
      'default': 100,
    };

    if (!routePath) {
      return routeLimits.default;
    }

    // Find matching route limit
    for (const [pattern, limit] of Object.entries(routeLimits)) {
      if (routePath.includes(pattern)) {
        return limit;
      }
    }

    return routeLimits.default;
  }
}
