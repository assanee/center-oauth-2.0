import { Injectable, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../../auth/providers/redis.provider';
import { RevokedToken } from '../entities/revoked-token.entity';

@Injectable()
export class TokenRevocationService {
  constructor(
    @InjectRepository(RevokedToken)
    private revokedTokenRepository: Repository<RevokedToken>,
    @Inject(REDIS_CLIENT)
    private readonly redisClient: Redis,
  ) {}

  /**
   * Check if a token is revoked
   * Uses Redis cache for performance, falls back to database
   */
  async isRevoked(tokenHash: string): Promise<boolean> {
    // Check cache first (Redis)
    const cacheKey = `revoked:${tokenHash}`;
    const cached = await this.redisClient.get(cacheKey);

    if (cached !== null) {
      return cached === 'true';
    }

    // Check database
    const revoked = await this.revokedTokenRepository.findOne({
      where: { tokenHash },
    });

    if (revoked) {
      // Cache the result until token expires (TTL in seconds)
      const ttl = Math.max(0, Math.floor((revoked.expiresAt.getTime() - Date.now()) / 1000));
      if (ttl > 0) {
        await this.redisClient.setex(cacheKey, ttl, 'true');
      }
      return true;
    }

    // Cache negative result for short time to prevent database hammering
    await this.redisClient.setex(cacheKey, 60, 'false'); // 1 minute
    return false;
  }

  /**
   * Revoke a single token
   */
  async revokeToken(
    tokenHash: string,
    tokenType: 'access_token' | 'refresh_token',
    expiresAt: Date,
    userId?: string,
    clientId?: string,
  ): Promise<void> {
    // Save to database
    const revokedToken = this.revokedTokenRepository.create({
      tokenHash,
      tokenType,
      expiresAt,
      userId,
      clientId,
    });
    await this.revokedTokenRepository.save(revokedToken);

    // Cache immediately (TTL in seconds)
    const cacheKey = `revoked:${tokenHash}`;
    const ttl = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
    if (ttl > 0) {
      await this.redisClient.setex(cacheKey, ttl, 'true');
    }
  }

  /**
   * Revoke all tokens for a specific user
   * Used for security events (logout all devices, password change, etc.)
   */
  async revokeAllUserTokens(userId: string): Promise<void> {
    // Add user to temporary blacklist
    const cacheKey = `user_revoked:${userId}`;
    const timestamp = Date.now().toString();
    await this.redisClient.setex(cacheKey, 3600, timestamp); // 1 hour

    // Note: Actual token revocation happens when tokens are validated
    // This cache serves as an additional security layer
  }

  /**
   * Check if a user has all tokens revoked
   */
  async isUserRevoked(userId: string): Promise<boolean> {
    const cacheKey = `user_revoked:${userId}`;
    const timestamp = await this.redisClient.get(cacheKey);
    return timestamp !== null;
  }

  /**
   * Remove user from revocation list
   * Called after user re-authenticates
   */
  async unrevokeUser(userId: string): Promise<void> {
    const cacheKey = `user_revoked:${userId}`;
    await this.redisClient.del(cacheKey);
  }

  /**
   * Clean up expired revoked tokens from database
   * Should be called periodically (e.g., cron job)
   */
  async cleanupExpiredTokens(): Promise<number> {
    const result = await this.revokedTokenRepository
      .createQueryBuilder()
      .delete()
      .where('expiresAt < :now', { now: new Date() })
      .execute();

    return result.affected || 0;
  }
}