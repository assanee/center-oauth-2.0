import * as Joi from 'joi';

export const envValidationSchema = Joi.object().options({ allowUnknown: true }).keys({
  // Node Environment
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),

  // Server Configuration
  PORT: Joi.number()
    .port()
    .default(3001),

  // Database Configuration
  POSTGRES_HOST: Joi.string()
    .hostname()
    .default('localhost'),
  POSTGRES_PORT: Joi.number()
    .port()
    .default(5432),
  POSTGRES_USER: Joi.string()
    .min(1)
    .required(),
  POSTGRES_PASSWORD: Joi.string()
    .min(8)
    .required(),
  POSTGRES_DB: Joi.string()
    .min(1)
    .required(),

  // Redis Configuration
  REDIS_HOST: Joi.string()
    .hostname()
    .default('localhost'),
  REDIS_PORT: Joi.number()
    .port()
    .default(6379),
  REDIS_PASSWORD: Joi.string()
    .optional(),

  // JWT Configuration
  JWT_ACCESS_EXPIRES_IN: Joi.string()
    .default('15m')
    .description('JWT access token expiration time'),
  JWT_REFRESH_EXPIRES_IN: Joi.string()
    .default('7d')
    .description('JWT refresh token expiration time'),

  // JWT RSA Configuration
  JWT_ALG: Joi.string()
    .valid('RS256', 'PS256', 'HS256')
    .default('PS256')
    .description('JWT signing algorithm'),
  JWT_ISS: Joi.string()
    .default('center.api')
    .description('JWT issuer'),
  JWT_AUD: Joi.string()
    .default('center.com')
    .description('JWT audience'),
  JWT_PRIVATE_KEY_PEM: Joi.string()
    .optional()
    .description('JWT private key for RSA signing'),
  JWT_PUBLIC_KEY_PEM: Joi.string()
    .optional()
    .description('JWT public key for RSA verification'),

  // JWKS Configuration
  JWKS_ROUTE_ENABLED: Joi.boolean()
    .default(false)
    .description('Enable JWKS endpoint'),
  JWKS_KID_CURRENT: Joi.string()
    .default('key-1')
    .description('Current key ID for JWKS'),

  // OAuth Configuration
  OAUTH_ISSUER: Joi.string()
    .uri()
    .required()
    .description('OAuth issuer URL'),
  OAUTH_AUTHORIZE_URL: Joi.string()
    .uri()
    .optional(),
  OAUTH_TOKEN_URL: Joi.string()
    .uri()
    .optional(),

  // Email Configuration
  EMAIL_FROM: Joi.string()
    .email()
    .required(),
  EMAIL_SERVICE: Joi.string()
    .valid('smtp', 'sendgrid', 'mailgun')
    .default('smtp'),
  SMTP_HOST: Joi.string()
    .hostname()
    .when('EMAIL_SERVICE', {
      is: 'smtp',
      then: Joi.required(),
      otherwise: Joi.optional()
    }),
  SMTP_PORT: Joi.number()
    .port()
    .when('EMAIL_SERVICE', {
      is: 'smtp',
      then: Joi.required(),
      otherwise: Joi.optional()
    }),
  SMTP_SECURE: Joi.boolean()
    .default(false),
  SMTP_USERNAME: Joi.string()
    .when('EMAIL_SERVICE', {
      is: 'smtp',
      then: Joi.required(),
      otherwise: Joi.optional()
    }),
  SMTP_PASSWORD: Joi.string()
    .when('EMAIL_SERVICE', {
      is: 'smtp',
      then: Joi.required(),
      otherwise: Joi.optional()
    }),

  // SMS Configuration (for MFA)
  TWILIO_ACCOUNT_SID: Joi.string()
    .optional(),
  TWILIO_AUTH_TOKEN: Joi.string()
    .optional(),
  TWILIO_PHONE_NUMBER: Joi.string()
    .optional(),

  // Social Login Configuration
  GOOGLE_CLIENT_ID: Joi.string()
    .optional(),
  GOOGLE_CLIENT_SECRET: Joi.string()
    .optional(),
  FACEBOOK_APP_ID: Joi.string()
    .optional(),
  FACEBOOK_APP_SECRET: Joi.string()
    .optional(),
  APPLE_CLIENT_ID: Joi.string()
    .optional(),
  APPLE_TEAM_ID: Joi.string()
    .optional(),
  APPLE_KEY_ID: Joi.string()
    .optional(),
  APPLE_PRIVATE_KEY: Joi.string()
    .optional(),

  // Security Configuration
  BCRYPT_ROUNDS: Joi.number()
    .integer()
    .min(10)
    .max(15)
    .default(12),
  MAX_LOGIN_ATTEMPTS: Joi.number()
    .integer()
    .min(3)
    .max(10)
    .default(5),
  LOCKOUT_TIME: Joi.number()
    .integer()
    .min(300000) // 5 minutes minimum
    .default(900000), // 15 minutes

  // Rate Limiting
  THROTTLE_TTL: Joi.number()
    .integer()
    .min(1000)
    .default(60000),
  THROTTLE_LIMIT: Joi.number()
    .integer()
    .min(1)
    .default(100),

  // CORS Configuration
  CORS_ORIGIN: Joi.alternatives().try(
    Joi.string().uri(),
    Joi.string().pattern(/^(https?:\/\/[^\s,]+)(,\s*https?:\/\/[^\s,]+)*$/),
    Joi.array().items(Joi.string().uri()),
    Joi.boolean()
  ).default('http://localhost:3000'),

  // Frontend URL
  FRONTEND_URL: Joi.string()
    .uri()
    .default('http://localhost:3000'),

  // Monitoring & Logging
  LOG_LEVEL: Joi.string()
    .valid('error', 'warn', 'info', 'debug', 'verbose')
    .default('info'),

  // File Upload Configuration
  MAX_FILE_SIZE: Joi.number()
    .integer()
    .min(1024) // 1KB minimum
    .default(5242880), // 5MB default

  // Session Configuration
  SESSION_SECRET: Joi.string()
    .min(32)
    .optional(),
  SESSION_MAX_AGE: Joi.number()
    .integer()
    .min(3600000) // 1 hour minimum
    .default(86400000), // 24 hours default

  // OAuth Client Configuration
  DEFAULT_ACCESS_TOKEN_LIFETIME: Joi.number()
    .integer()
    .min(300) // 5 minutes minimum
    .default(3600), // 1 hour default
  DEFAULT_REFRESH_TOKEN_LIFETIME: Joi.number()
    .integer()
    .min(86400) // 1 day minimum
    .default(2592000), // 30 days default

  // MFA Configuration
  MFA_ISSUER_NAME: Joi.string()
    .default('Center OAuth'),
  MFA_BACKUP_CODES_COUNT: Joi.number()
    .integer()
    .min(5)
    .max(20)
    .default(10),

  // Device Flow Configuration
  DEVICE_CODE_LIFETIME: Joi.number()
    .integer()
    .min(300) // 5 minutes minimum
    .default(1800), // 30 minutes default
  DEVICE_POLL_INTERVAL: Joi.number()
    .integer()
    .min(1)
    .default(5), // 5 seconds default
});

export interface EnvironmentVariables {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;

  // Database
  POSTGRES_HOST: string;
  POSTGRES_PORT: number;
  POSTGRES_USER: string;
  POSTGRES_PASSWORD: string;
  POSTGRES_DB: string;

  // Redis
  REDIS_HOST: string;
  REDIS_PORT: number;
  REDIS_PASSWORD?: string;

  // JWT
  JWT_ACCESS_EXPIRES_IN: string;
  JWT_REFRESH_EXPIRES_IN: string;

  // OAuth
  OAUTH_ISSUER: string;
  OAUTH_AUTHORIZE_URL?: string;
  OAUTH_TOKEN_URL?: string;

  // Email
  EMAIL_FROM: string;
  EMAIL_SERVICE: 'smtp' | 'sendgrid' | 'mailgun';
  SMTP_HOST?: string;
  SMTP_PORT?: number;
  SMTP_SECURE: boolean;
  SMTP_USERNAME?: string;
  SMTP_PASSWORD?: string;

  // SMS
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  TWILIO_PHONE_NUMBER?: string;

  // Social Login
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  FACEBOOK_APP_ID?: string;
  FACEBOOK_APP_SECRET?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY?: string;

  // Security
  BCRYPT_ROUNDS: number;
  MAX_LOGIN_ATTEMPTS: number;
  LOCKOUT_TIME: number;

  // Rate Limiting
  THROTTLE_TTL: number;
  THROTTLE_LIMIT: number;

  // CORS
  CORS_ORIGIN: string | string[] | boolean;
  FRONTEND_URL: string;

  // Monitoring
  LOG_LEVEL: 'error' | 'warn' | 'info' | 'debug' | 'verbose';

  // File Upload
  MAX_FILE_SIZE: number;

  // Session
  SESSION_SECRET?: string;
  SESSION_MAX_AGE: number;

  // OAuth Defaults
  DEFAULT_ACCESS_TOKEN_LIFETIME: number;
  DEFAULT_REFRESH_TOKEN_LIFETIME: number;

  // MFA
  MFA_ISSUER_NAME: string;
  MFA_BACKUP_CODES_COUNT: number;

  // Device Flow
  DEVICE_CODE_LIFETIME: number;
  DEVICE_POLL_INTERVAL: number;
}