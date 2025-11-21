import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MfaService } from './services/mfa.service';
import { JwtRsaService } from './services/jwt-rsa.service';
import { RateLimiterService } from './services/rate-limiter.service';
import { AuditLoggerService } from '../common/services/audit-logger.service';
import { OAuthService } from '../oauth/oauth.service';
import { TokenRevocationService } from '../oauth/services/token-revocation.service';
import { RevokedToken } from '../oauth/entities/revoked-token.entity';
import { OAuthClient } from '../oauth/entities/oauth-client.entity';
import { OAuthCode } from '../oauth/entities/oauth-code.entity';
import { OAuthDeviceCode } from '../oauth/entities/oauth-device-code.entity';
import { RedisProvider } from './providers/redis.provider';
import { NotificationsModule } from '../notifications/notifications.module';

import { User } from '../users/entities/user.entity';
import { Session } from './entities/session.entity';
import { MfaMethod } from './entities/mfa-method.entity';
import { MfaChallenge } from './entities/mfa-challenge.entity';
import { MfaLoginChallenge } from './entities/mfa-login-challenge.entity';
import { LinkedAccount } from './entities/linked-account.entity';
import { SecurityEvent } from './entities/security-event.entity';

import { JwtStrategy } from './strategies/jwt.strategy';
import { GoogleStrategy } from './strategies/google.strategy';
import { FacebookStrategy } from './strategies/facebook.strategy';
import { AppleStrategy } from './strategies/apple.strategy';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Session, MfaMethod, MfaChallenge, MfaLoginChallenge, LinkedAccount, SecurityEvent, RevokedToken, OAuthClient, OAuthCode, OAuthDeviceCode]),
    PassportModule,
    ConfigModule,
    NotificationsModule,
  ],
  controllers: [AuthController],
  providers: [
    RedisProvider,
    AuthService,
    MfaService,
    JwtRsaService,
    RateLimiterService,
    AuditLoggerService,
    OAuthService,
    TokenRevocationService,
    JwtStrategy,
    GoogleStrategy,
    FacebookStrategy,
    AppleStrategy,
  ],
  exports: [AuthService, MfaService, JwtRsaService, RateLimiterService, AuditLoggerService, RedisProvider],
})
export class AuthModule {}