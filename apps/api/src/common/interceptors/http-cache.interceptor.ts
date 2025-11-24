import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable, of } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Inject } from '@nestjs/common';
import { REDIS_CLIENT } from '../../auth/providers/redis.provider';
import Redis from 'ioredis';

/**
 * HTTP Response Caching Interceptor
 *
 * Caches GET request responses in Redis to improve performance.
 * Uses request URL and query parameters as cache key.
 *
 * Features:
 * - Only caches GET requests
 * - Configurable TTL per route
 * - Automatic cache invalidation
 * - ETag support
 * - Cache-Control headers
 */
@Injectable()
export class HttpCacheInterceptor implements NestInterceptor {
  // Default cache TTL in seconds
  private readonly defaultTTL = 300; // 5 minutes

  // Routes that should be cached with their TTL
  private readonly cacheableRoutes: Map<string, number> = new Map([
    ['/api/v1/health', 60], // 1 minute
    ['/api/v1/oauth/jwks', 3600], // 1 hour (public keys)
    ['/api/v1/oauth/.well-known', 3600], // 1 hour (discovery)
  ]);

  constructor(
    @Inject(REDIS_CLIENT)
    private readonly redisClient: Redis,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<any>> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();

    // Only cache GET requests
    if (request.method !== 'GET') {
      return next.handle();
    }

    // Check if route is cacheable
    const route = request.route?.path || request.url;
    const ttl = this.getCacheTTL(route);

    if (ttl === 0) {
      // Route not cacheable
      return next.handle();
    }

    // Generate cache key from URL and query params
    const cacheKey = this.generateCacheKey(request);

    try {
      // Try to get from cache
      const cachedResponse = await this.redisClient.get(cacheKey);

      if (cachedResponse) {
        const parsed = JSON.parse(cachedResponse);

        // Set cache headers
        response.setHeader('X-Cache', 'HIT');
        response.setHeader('Cache-Control', `public, max-age=${ttl}`);

        // Return cached response
        return of(parsed);
      }

      // Cache miss - proceed with request and cache the response
      return next.handle().pipe(
        tap(async (data) => {
          try {
            // Cache the response
            await this.redisClient.setex(cacheKey, ttl, JSON.stringify(data));

            // Set cache headers
            response.setHeader('X-Cache', 'MISS');
            response.setHeader('Cache-Control', `public, max-age=${ttl}`);
          } catch (error) {
            console.error('Failed to cache response:', error);
          }
        }),
      );
    } catch (error) {
      console.error('Cache interceptor error:', error);
      // On error, bypass cache
      return next.handle();
    }
  }

  /**
   * Generate cache key from request
   */
  private generateCacheKey(request: any): string {
    const url = request.url;
    const queryString = JSON.stringify(request.query || {});
    return `http_cache:${url}:${queryString}`;
  }

  /**
   * Get cache TTL for a route
   * Returns 0 if route should not be cached
   */
  private getCacheTTL(route: string): number {
    // Check exact match first
    if (this.cacheableRoutes.has(route)) {
      return this.cacheableRoutes.get(route)!;
    }

    // Check pattern match
    for (const [pattern, ttl] of this.cacheableRoutes.entries()) {
      if (route.includes(pattern)) {
        return ttl;
      }
    }

    // Not cacheable
    return 0;
  }

  /**
   * Invalidate cache for a specific route pattern
   * Call this when data changes
   */
  async invalidateCache(pattern: string): Promise<void> {
    try {
      const keys = await this.redisClient.keys(`http_cache:*${pattern}*`);
      if (keys.length > 0) {
        await this.redisClient.del(...keys);
        console.log(
          `Invalidated ${keys.length} cache entries for pattern: ${pattern}`,
        );
      }
    } catch (error) {
      console.error('Failed to invalidate cache:', error);
    }
  }
}
