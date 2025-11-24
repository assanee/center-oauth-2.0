import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';

import { AppController } from './app.controller';
import { AppService } from './app.service';

import { CommonModule } from './common/common.module';
import { AuthModule } from './auth/auth.module';
import { OAuthModule } from './oauth/oauth.module';
import { UsersModule } from './users/users.module';
import { NotificationsModule } from './notifications/notifications.module';
import { HealthModule } from './health/health.module';

import { getDatabaseConfig } from './config/database.config';
import { envValidationSchema } from './config/env.validation';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.local'],
      validationSchema: envValidationSchema,
      validationOptions: {
        allowUnknown: false,
        abortEarly: true,
      },
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: getDatabaseConfig,
      inject: [ConfigService],
    }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => [
        {
          name: 'default',
          ttl: configService.get('THROTTLE_TTL', 60000), // 1 minute
          limit: configService.get('THROTTLE_DEFAULT_LIMIT', 100), // 100 requests per minute
        },
        {
          name: 'auth',
          ttl: configService.get('THROTTLE_TTL', 60000),
          limit: configService.get('THROTTLE_AUTH_LIMIT', 10), // 10 auth requests per minute
        },
        {
          name: 'login',
          ttl: configService.get('THROTTLE_TTL', 60000),
          limit: configService.get('THROTTLE_LOGIN_LIMIT', 5), // 5 login attempts (prevent brute force)
        },
        {
          name: 'register',
          ttl: configService.get('THROTTLE_REGISTER_TTL', 300000), // 5 minutes
          limit: configService.get('THROTTLE_REGISTER_LIMIT', 3), // 3 registrations per 5 min
        },
        {
          name: 'oauth',
          ttl: configService.get('THROTTLE_TTL', 60000),
          limit: configService.get('THROTTLE_OAUTH_LIMIT', 10), // 10 OAuth requests per minute
        },
        {
          name: 'password-reset',
          ttl: configService.get('THROTTLE_PASSWORD_RESET_TTL', 900000), // 15 minutes
          limit: configService.get('THROTTLE_PASSWORD_RESET_LIMIT', 3), // 3 password resets
        },
        {
          name: 'email-verification',
          ttl: configService.get('THROTTLE_EMAIL_VERIFICATION_TTL', 300000), // 5 minutes
          limit: configService.get('THROTTLE_EMAIL_VERIFICATION_LIMIT', 5), // 5 verifications
        },
        {
          name: 'mfa',
          ttl: configService.get('THROTTLE_TTL', 60000),
          limit: configService.get('THROTTLE_MFA_LIMIT', 5), // 5 MFA attempts (prevent brute force)
        },
      ],
    }),
    CommonModule,
    AuthModule,
    OAuthModule,
    UsersModule,
    NotificationsModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
