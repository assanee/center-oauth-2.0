import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';

import { OAuthController } from './oauth.controller';
import { OAuthService } from './oauth.service';
import { JwksController } from './jwks.controller';
import { JwtRsaService } from '../auth/services/jwt-rsa.service';
import { MfaService } from '../auth/services/mfa.service';
import { RateLimiterService } from '../auth/services/rate-limiter.service';
import { TokenRevocationService } from './services/token-revocation.service';
import { RedisProvider } from '../auth/providers/redis.provider';

import { OAuthClient } from './entities/oauth-client.entity';
import { OAuthCode } from './entities/oauth-code.entity';
import { OAuthDeviceCode } from './entities/oauth-device-code.entity';
import { RevokedToken } from './entities/revoked-token.entity';
import { User } from '../users/entities/user.entity';
import { Session } from '../auth/entities/session.entity';
import { MfaChallenge } from '../auth/entities/mfa-challenge.entity';
import { MfaMethod } from '../auth/entities/mfa-method.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([OAuthClient, OAuthCode, OAuthDeviceCode, RevokedToken, User, Session, MfaChallenge, MfaMethod]),
    ConfigModule,
  ],
  controllers: [OAuthController, JwksController],
  providers: [RedisProvider, OAuthService, JwtRsaService, MfaService, RateLimiterService, TokenRevocationService],
  exports: [OAuthService, JwtRsaService, TokenRevocationService],
})
export class OAuthModule {}