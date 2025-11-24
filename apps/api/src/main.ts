import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { EnhancedLoggingInterceptor } from './common/interceptors/enhanced-logging.interceptor';
import { RateLimitHeadersInterceptor } from './common/interceptors/rate-limit-headers.interceptor';
import { SanitizationPipe } from './common/pipes/sanitization.pipe';
import { WinstonLoggerService } from './common/services/winston-logger.service';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });
  const configService = app.get(ConfigService);

  // Setup Winston logger
  const winstonLogger = app.get(WinstonLoggerService);
  winstonLogger.setContext('NestApplication');
  app.useLogger(winstonLogger);

  // API Versioning - prefix all routes with /api/v1
  app.setGlobalPrefix('api/v1');

  // Cookie parser middleware
  app.use(cookieParser());

  // Response compression for better performance
  app.use(compression());

  // Security headers with hardened CSP
  const isProduction = configService.get('NODE_ENV') === 'production';

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          // Remove unsafe-inline and unsafe-eval for production
          styleSrc: isProduction ? ["'self'"] : ["'self'", "'unsafe-inline'"],
          scriptSrc: isProduction ? ["'self'"] : ["'self'", "'unsafe-eval'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          mediaSrc: ["'self'"],
          frameSrc: ["'none'"],
          frameAncestors: ["'none'"], // Prevent clickjacking
          baseUri: ["'self'"], // Restrict <base> tag URLs
          formAction: ["'self'"], // Restrict form submissions
          reportUri: '/csp-report', // CSP violation reporting endpoint
          ...(isProduction && { upgradeInsecureRequests: [] }), // Force HTTPS in production
        },
      },
      crossOriginEmbedderPolicy: false,
      hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true,
      },
      // Additional security headers
      noSniff: true, // X-Content-Type-Options: nosniff
      frameguard: { action: 'deny' }, // X-Frame-Options: DENY
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' }, // Referrer-Policy
      hidePoweredBy: true, // Remove X-Powered-By header
      permittedCrossDomainPolicies: { permittedPolicies: 'none' }, // X-Permitted-Cross-Domain-Policies
    }),
  );

  // Global pipes
  app.useGlobalPipes(
    // Input sanitization to prevent XSS attacks
    new SanitizationPipe(),
    // Validation with improved error handling
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      // Return user-friendly error messages in production instead of disabling
      exceptionFactory: (errors) => {
        if (configService.get('NODE_ENV') === 'production') {
          return new BadRequestException(
            'Validation failed. Please check your input.',
          );
        }
        return new BadRequestException(errors);
      },
    }),
  );

  // Global filters
  app.useGlobalFilters(new AllExceptionsFilter(configService));

  // Global interceptors
  app.useGlobalInterceptors(
    new EnhancedLoggingInterceptor(winstonLogger),
    new RateLimitHeadersInterceptor(),
  );

  // CORS Configuration
  const corsOrigin = configService.get('CORS_ORIGIN', 'http://localhost:3000');
  const origins = Array.isArray(corsOrigin)
    ? corsOrigin
    : corsOrigin.split(',').map((origin) => origin.trim());
  app.enableCors({
    origin: origins,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: [
      'Origin',
      'X-Requested-With',
      'Content-Type',
      'Accept',
      'Authorization',
      'Cache-Control',
      'X-Request-ID',
      'X-Correlation-ID',
    ],
    credentials: true,
  });

  // API Documentation
  if (configService.get('NODE_ENV') !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Center OAuth 2.0 API')
      .setDescription(
        'Modern OAuth 2.0 Authentication System API Documentation',
      )
      .setVersion('1.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          name: 'JWT',
          description: 'Enter JWT token',
          in: 'header',
        },
        'JWT-auth',
      )
      .addOAuth2(
        {
          type: 'oauth2',
          flows: {
            authorizationCode: {
              authorizationUrl: '/oauth/authorize',
              tokenUrl: '/oauth/token',
              scopes: {
                openid: 'OpenID Connect scope',
                profile: 'Profile information',
                email: 'Email address',
              },
            },
          },
        },
        'OAuth2',
      )
      .addServer('http://localhost:3001', 'Development server')
      .addTag('Authentication', 'User authentication endpoints')
      .addTag('OAuth 2.0', 'OAuth 2.0 server endpoints')
      .addTag('Users', 'User management endpoints')
      .addTag('Health', 'Health check endpoints')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api', app, document, {
      swaggerOptions: {
        persistAuthorization: true,
        tagsSorter: 'alpha',
        operationsSorter: 'alpha',
      },
    });

    logger.log('📚 API Documentation available at http://localhost:3001/api');
  }

  const port = configService.get('PORT', 3001);
  await app.listen(port);

  logger.log(`🚀 Application is running on: http://localhost:${port}`);
  logger.log(`🏥 Health check available at: http://localhost:${port}/health`);
  logger.log(`🌍 Environment: ${configService.get('NODE_ENV', 'development')}`);
}

bootstrap().catch((error) => {
  console.error('Failed to start application:', error);
  process.exit(1);
});
