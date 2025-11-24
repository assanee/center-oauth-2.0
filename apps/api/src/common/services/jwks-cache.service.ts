import { Injectable, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { REDIS_CLIENT } from '../../auth/providers/redis.provider';
import Redis from 'ioredis';
import * as crypto from 'crypto';

/**
 * JWKS (JSON Web Key Set) Cache Service
 *
 * Caches JWKS public keys and JWT verification results to improve performance.
 * Reduces cryptographic operations by caching verification results.
 *
 * Features:
 * - Caches JWKS public keys (1 hour TTL)
 * - Caches JWT verification results (5 minute TTL)
 * - Automatic cache invalidation
 * - Key rotation support
 */
@Injectable()
export class JwksCacheService {
  private readonly JWKS_CACHE_KEY = 'jwks:public_keys';
  private readonly JWKS_TTL = 3600; // 1 hour
  private readonly JWT_VERIFICATION_TTL = 300; // 5 minutes

  constructor(
    @Inject(REDIS_CLIENT)
    private readonly redisClient: Redis,
    private configService: ConfigService,
  ) {}

  /**
   * Get cached JWKS public keys
   */
  async getCachedJwks(): Promise<any | null> {
    try {
      const cached = await this.redisClient.get(this.JWKS_CACHE_KEY);
      return cached ? JSON.parse(cached) : null;
    } catch (error) {
      console.error('Failed to get cached JWKS:', error);
      return null;
    }
  }

  /**
   * Cache JWKS public keys
   */
  async cacheJwks(jwks: any): Promise<void> {
    try {
      await this.redisClient.setex(
        this.JWKS_CACHE_KEY,
        this.JWKS_TTL,
        JSON.stringify(jwks),
      );
      console.log('✅ JWKS cached successfully');
    } catch (error) {
      console.error('Failed to cache JWKS:', error);
    }
  }

  /**
   * Invalidate JWKS cache (call when keys are rotated)
   */
  async invalidateJwksCache(): Promise<void> {
    try {
      await this.redisClient.del(this.JWKS_CACHE_KEY);
      console.log('✅ JWKS cache invalidated');
    } catch (error) {
      console.error('Failed to invalidate JWKS cache:', error);
    }
  }

  /**
   * Get cached JWT verification result
   *
   * @param token - JWT token
   * @returns Cached verification result or null
   */
  async getCachedVerification(token: string): Promise<any | null> {
    try {
      const tokenHash = this.hashToken(token);
      const cacheKey = `jwt_verify:${tokenHash}`;
      const cached = await this.redisClient.get(cacheKey);

      if (cached) {
        console.log('⚡ JWT verification cache HIT');
        return JSON.parse(cached);
      }

      return null;
    } catch (error) {
      console.error('Failed to get cached JWT verification:', error);
      return null;
    }
  }

  /**
   * Cache JWT verification result
   *
   * @param token - JWT token
   * @param verificationResult - Verification result (payload)
   */
  async cacheVerification(
    token: string,
    verificationResult: any,
  ): Promise<void> {
    try {
      const tokenHash = this.hashToken(token);
      const cacheKey = `jwt_verify:${tokenHash}`;

      await this.redisClient.setex(
        cacheKey,
        this.JWT_VERIFICATION_TTL,
        JSON.stringify(verificationResult),
      );

      console.log('✅ JWT verification result cached');
    } catch (error) {
      console.error('Failed to cache JWT verification:', error);
    }
  }

  /**
   * Invalidate JWT verification cache for a specific user
   * Call when user's tokens should be invalidated
   */
  async invalidateUserTokens(userId: string): Promise<void> {
    try {
      const pattern = `jwt_verify:*`;
      const keys = await this.redisClient.keys(pattern);

      // Filter keys belonging to this user (check cached payload)
      const userKeys: string[] = [];
      for (const key of keys) {
        const cached = await this.redisClient.get(key);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed.sub === userId || parsed.userId === userId) {
            userKeys.push(key);
          }
        }
      }

      if (userKeys.length > 0) {
        await this.redisClient.del(...userKeys);
        console.log(
          `✅ Invalidated ${userKeys.length} JWT cache entries for user ${userId}`,
        );
      }
    } catch (error) {
      console.error('Failed to invalidate user tokens:', error);
    }
  }

  /**
   * Hash JWT token for cache key
   * Uses SHA-256 to create a fixed-length cache key
   */
  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /**
   * Get cache statistics
   */
  async getCacheStats(): Promise<{
    jwksCached: boolean;
    jwtVerificationCount: number;
  }> {
    try {
      const jwksCached = await this.redisClient.exists(this.JWKS_CACHE_KEY);
      const jwtKeys = await this.redisClient.keys('jwt_verify:*');

      return {
        jwksCached: jwksCached === 1,
        jwtVerificationCount: jwtKeys.length,
      };
    } catch (error) {
      console.error('Failed to get cache stats:', error);
      return {
        jwksCached: false,
        jwtVerificationCount: 0,
      };
    }
  }
}
