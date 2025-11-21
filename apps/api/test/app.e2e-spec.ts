import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { User } from '../src/users/entities/user.entity';
import { OAuthClient } from '../src/oauth/entities/oauth-client.entity';
import { OAuthCode } from '../src/oauth/entities/oauth-code.entity';
import { Session } from '../src/auth/entities/session.entity';
import { MfaMethod } from '../src/auth/entities/mfa-method.entity';
import * as crypto from 'crypto';
import * as bcrypt from 'bcryptjs';

describe('OAuth 2.0 Authentication System (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let testUser: User;
  let testClient: OAuthClient;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    
    dataSource = app.get(DataSource);
    await app.init();

    // Setup test data
    await setupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
    await app.close();
  });

  const setupTestData = async () => {
    // Create test user
    const hashedPassword = await bcrypt.hash('password123', 12);
    testUser = dataSource.getRepository(User).create({
      email: 'test@example.com',
      password: hashedPassword,
      displayName: 'Test User',
      status: 'active',
    });
    testUser = await dataSource.getRepository(User).save(testUser);

    // Create test OAuth client
    testClient = dataSource.getRepository(OAuthClient).create({
      clientId: 'test-client-id',
      clientSecret: await bcrypt.hash('test-client-secret', 12),
      name: 'Test Client',
      clientType: 'confidential',
      grantTypes: ['authorization_code', 'client_credentials', 'refresh_token'],
      redirectUris: ['http://localhost:3000/callback'],
      allowedScopes: ['openid', 'profile', 'email'],
      defaultScopes: ['openid'],
      accessTokenLifetime: 3600,
      refreshTokenLifetime: 2592000,
      requirePkce: true,
      isActive: true,
      ownerId: testUser.id,
    });
    testClient = await dataSource.getRepository(OAuthClient).save(testClient);
  };

  const cleanupTestData = async () => {
    await dataSource.getRepository(Session).delete({});
    await dataSource.getRepository(OAuthCode).delete({});
    await dataSource.getRepository(MfaMethod).delete({});
    await dataSource.getRepository(OAuthClient).delete({});
    await dataSource.getRepository(User).delete({});
  };

  describe('Authentication Endpoints', () => {
    describe('POST /auth/register', () => {
      it('should register a new user', async () => {
        const registerData = {
          email: 'newuser@example.com',
          password: 'password123',
          displayName: 'New User',
        };

        const response = await request(app.getHttpServer())
          .post('/auth/register')
          .send(registerData)
          .expect(201);

        expect(response.body).toHaveProperty('user');
        expect(response.body).toHaveProperty('tokens');
        expect(response.body.user.email).toBe(registerData.email);
        expect(response.body.user.displayName).toBe(registerData.displayName);
        expect(response.body.tokens).toHaveProperty('accessToken');
        expect(response.body.tokens).toHaveProperty('refreshToken');
      });

      it('should reject registration with existing email', async () => {
        const registerData = {
          email: testUser.email,
          password: 'password123',
          displayName: 'Duplicate User',
        };

        await request(app.getHttpServer())
          .post('/auth/register')
          .send(registerData)
          .expect(401);
      });

      it('should validate registration input', async () => {
        const invalidData = {
          email: 'invalid-email',
          password: '123', // Too short
          displayName: '', // Empty
        };

        await request(app.getHttpServer())
          .post('/auth/register')
          .send(invalidData)
          .expect(400);
      });
    });

    describe('POST /auth/login', () => {
      it('should login with valid credentials', async () => {
        const loginData = {
          email: testUser.email,
          password: 'password123',
        };

        const response = await request(app.getHttpServer())
          .post('/auth/login')
          .send(loginData)
          .expect(200);

        expect(response.body).toHaveProperty('user');
        expect(response.body).toHaveProperty('tokens');
        expect(response.body.user.email).toBe(testUser.email);
        expect(response.body.tokens).toHaveProperty('accessToken');
        expect(response.body.tokens).toHaveProperty('refreshToken');
      });

      it('should reject login with invalid credentials', async () => {
        const loginData = {
          email: testUser.email,
          password: 'wrongpassword',
        };

        await request(app.getHttpServer())
          .post('/auth/login')
          .send(loginData)
          .expect(401);
      });

      it('should reject login for non-existent user', async () => {
        const loginData = {
          email: 'nonexistent@example.com',
          password: 'password123',
        };

        await request(app.getHttpServer())
          .post('/auth/login')
          .send(loginData)
          .expect(401);
      });
    });

    describe('POST /auth/refresh', () => {
      let refreshToken: string;

      beforeEach(async () => {
        const loginResponse = await request(app.getHttpServer())
          .post('/auth/login')
          .send({
            email: testUser.email,
            password: 'password123',
          });
        
        refreshToken = loginResponse.body.tokens.refreshToken;
      });

      it('should refresh tokens with valid refresh token', async () => {
        const response = await request(app.getHttpServer())
          .post('/auth/refresh')
          .send({ refreshToken })
          .expect(200);

        expect(response.body).toHaveProperty('tokens');
        expect(response.body.tokens).toHaveProperty('accessToken');
        expect(response.body.tokens).toHaveProperty('refreshToken');
      });

      it('should reject invalid refresh token', async () => {
        await request(app.getHttpServer())
          .post('/auth/refresh')
          .send({ refreshToken: 'invalid-token' })
          .expect(401);
      });
    });

    describe('POST /auth/logout', () => {
      let refreshToken: string;

      beforeEach(async () => {
        const loginResponse = await request(app.getHttpServer())
          .post('/auth/login')
          .send({
            email: testUser.email,
            password: 'password123',
          });
        
        refreshToken = loginResponse.body.tokens.refreshToken;
      });

      it('should logout successfully', async () => {
        await request(app.getHttpServer())
          .post('/auth/logout')
          .send({ refreshToken })
          .expect(200);

        // Verify refresh token is invalidated
        await request(app.getHttpServer())
          .post('/auth/refresh')
          .send({ refreshToken })
          .expect(401);
      });
    });
  });

  describe('OAuth 2.0 Authorization Server', () => {
    describe('GET /oauth/authorize', () => {
      it('should return authorization page for valid request', async () => {
        const codeChallenge = crypto.randomBytes(32).toString('base64url');
        
        const response = await request(app.getHttpServer())
          .get('/oauth/authorize')
          .query({
            response_type: 'code',
            client_id: testClient.clientId,
            redirect_uri: testClient.redirectUris[0],
            scope: 'openid profile',
            state: 'random-state',
            code_challenge: codeChallenge,
            code_challenge_method: 'S256',
          })
          .expect(200);

        expect(response.body).toHaveProperty('client');
        expect(response.body.client.clientId).toBe(testClient.clientId);
      });

      it('should reject invalid client_id', async () => {
        await request(app.getHttpServer())
          .get('/oauth/authorize')
          .query({
            response_type: 'code',
            client_id: 'invalid-client',
            redirect_uri: testClient.redirectUris[0],
            scope: 'openid',
            state: 'state',
          })
          .expect(400);
      });

      it('should reject invalid redirect_uri', async () => {
        await request(app.getHttpServer())
          .get('/oauth/authorize')
          .query({
            response_type: 'code',
            client_id: testClient.clientId,
            redirect_uri: 'http://malicious-site.com/callback',
            scope: 'openid',
            state: 'state',
          })
          .expect(400);
      });
    });

    describe('POST /oauth/authorize', () => {
      let accessToken: string;

      beforeEach(async () => {
        const loginResponse = await request(app.getHttpServer())
          .post('/auth/login')
          .send({
            email: testUser.email,
            password: 'password123',
          });
        
        accessToken = loginResponse.body.tokens.accessToken;
      });

      it('should authorize and return authorization code', async () => {
        const codeChallenge = crypto.randomBytes(32).toString('base64url');
        
        const response = await request(app.getHttpServer())
          .post('/oauth/authorize')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({
            response_type: 'code',
            client_id: testClient.clientId,
            redirect_uri: testClient.redirectUris[0],
            scope: 'openid profile',
            state: 'random-state',
            code_challenge: codeChallenge,
            code_challenge_method: 'S256',
          })
          .expect(200);

        expect(response.body).toHaveProperty('code');
        expect(response.body).toHaveProperty('state', 'random-state');
        expect(response.body.code).toBeDefined();
      });

      it('should require authentication', async () => {
        await request(app.getHttpServer())
          .post('/oauth/authorize')
          .send({
            response_type: 'code',
            client_id: testClient.clientId,
            redirect_uri: testClient.redirectUris[0],
            scope: 'openid',
            state: 'state',
          })
          .expect(401);
      });
    });

    describe('POST /oauth/token', () => {
      let authCode: string;
      let codeVerifier: string;

      beforeEach(async () => {
        // Login and get access token
        const loginResponse = await request(app.getHttpServer())
          .post('/auth/login')
          .send({
            email: testUser.email,
            password: 'password123',
          });
        
        const accessToken = loginResponse.body.tokens.accessToken;

        // Generate PKCE parameters
        codeVerifier = crypto.randomBytes(32).toString('base64url');
        const codeChallenge = crypto.createHash('sha256')
          .update(codeVerifier)
          .digest('base64url');

        // Get authorization code
        const authResponse = await request(app.getHttpServer())
          .post('/oauth/authorize')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({
            response_type: 'code',
            client_id: testClient.clientId,
            redirect_uri: testClient.redirectUris[0],
            scope: 'openid profile',
            state: 'random-state',
            code_challenge: codeChallenge,
            code_challenge_method: 'S256',
          });

        authCode = authResponse.body.code;
      });

      it('should exchange authorization code for tokens', async () => {
        const response = await request(app.getHttpServer())
          .post('/oauth/token')
          .send({
            grant_type: 'authorization_code',
            code: authCode,
            client_id: testClient.clientId,
            client_secret: 'test-client-secret',
            redirect_uri: testClient.redirectUris[0],
            code_verifier: codeVerifier,
          })
          .expect(200);

        expect(response.body).toHaveProperty('access_token');
        expect(response.body).toHaveProperty('token_type', 'Bearer');
        expect(response.body).toHaveProperty('expires_in');
        expect(response.body).toHaveProperty('refresh_token');
        expect(response.body).toHaveProperty('scope');
      });

      it('should reject invalid authorization code', async () => {
        await request(app.getHttpServer())
          .post('/oauth/token')
          .send({
            grant_type: 'authorization_code',
            code: 'invalid-code',
            client_id: testClient.clientId,
            client_secret: 'test-client-secret',
            redirect_uri: testClient.redirectUris[0],
            code_verifier: codeVerifier,
          })
          .expect(400);
      });

      it('should reject invalid client credentials', async () => {
        await request(app.getHttpServer())
          .post('/oauth/token')
          .send({
            grant_type: 'authorization_code',
            code: authCode,
            client_id: testClient.clientId,
            client_secret: 'wrong-secret',
            redirect_uri: testClient.redirectUris[0],
            code_verifier: codeVerifier,
          })
          .expect(401);
      });

      it('should handle client_credentials grant', async () => {
        const response = await request(app.getHttpServer())
          .post('/oauth/token')
          .send({
            grant_type: 'client_credentials',
            client_id: testClient.clientId,
            client_secret: 'test-client-secret',
            scope: 'openid',
          })
          .expect(200);

        expect(response.body).toHaveProperty('access_token');
        expect(response.body).toHaveProperty('token_type', 'Bearer');
        expect(response.body).toHaveProperty('expires_in');
        expect(response.body).toHaveProperty('scope', 'openid');
        expect(response.body).not.toHaveProperty('refresh_token');
      });
    });
  });

  describe('OAuth Client Management', () => {
    let accessToken: string;

    beforeEach(async () => {
      const loginResponse = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: 'password123',
        });
      
      accessToken = loginResponse.body.tokens.accessToken;
    });

    describe('POST /oauth/clients', () => {
      it('should create new OAuth client', async () => {
        const clientData = {
          name: 'New Test Client',
          description: 'A client for testing',
          clientType: 'public',
          redirectUris: ['http://localhost:4000/callback'],
        };

        const response = await request(app.getHttpServer())
          .post('/oauth/clients')
          .set('Authorization', `Bearer ${accessToken}`)
          .send(clientData)
          .expect(201);

        expect(response.body).toHaveProperty('clientId');
        expect(response.body).toHaveProperty('name', clientData.name);
        expect(response.body).toHaveProperty('clientType', clientData.clientType);
        expect(response.body.redirectUris).toEqual(clientData.redirectUris);
      });

      it('should require authentication', async () => {
        await request(app.getHttpServer())
          .post('/oauth/clients')
          .send({
            name: 'Test Client',
            clientType: 'public',
            redirectUris: ['http://localhost:4000/callback'],
          })
          .expect(401);
      });
    });

    describe('GET /oauth/clients', () => {
      it('should list user OAuth clients', async () => {
        const response = await request(app.getHttpServer())
          .get('/oauth/clients')
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(200);

        expect(response.body).toBeInstanceOf(Array);
        expect(response.body.length).toBeGreaterThan(0);
        expect(response.body[0]).toHaveProperty('clientId');
      });

      it('should require authentication', async () => {
        await request(app.getHttpServer())
          .get('/oauth/clients')
          .expect(401);
      });
    });
  });

  describe('OpenID Connect Discovery', () => {
    it('should return OpenID configuration', async () => {
      const response = await request(app.getHttpServer())
        .get('/.well-known/openid-configuration')
        .expect(200);

      expect(response.body).toHaveProperty('issuer');
      expect(response.body).toHaveProperty('authorization_endpoint');
      expect(response.body).toHaveProperty('token_endpoint');
      expect(response.body).toHaveProperty('userinfo_endpoint');
      expect(response.body).toHaveProperty('jwks_uri');
      expect(response.body).toHaveProperty('response_types_supported');
      expect(response.body).toHaveProperty('grant_types_supported');
      expect(response.body).toHaveProperty('scopes_supported');
    });
  });

  describe('Multi-Factor Authentication', () => {
    let accessToken: string;

    beforeEach(async () => {
      const loginResponse = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: 'password123',
        });
      
      accessToken = loginResponse.body.tokens.accessToken;
    });

    describe('POST /auth/mfa/setup-totp', () => {
      it('should setup TOTP for user', async () => {
        const response = await request(app.getHttpServer())
          .post('/auth/mfa/setup-totp')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ label: 'My Phone' })
          .expect(201);

        expect(response.body).toHaveProperty('secret');
        expect(response.body).toHaveProperty('qrCode');
        expect(response.body).toHaveProperty('backupCodes');
      });

      it('should require authentication', async () => {
        await request(app.getHttpServer())
          .post('/auth/mfa/setup-totp')
          .send({ label: 'My Phone' })
          .expect(401);
      });
    });

    describe('GET /auth/mfa/methods', () => {
      it('should list user MFA methods', async () => {
        const response = await request(app.getHttpServer())
          .get('/auth/mfa/methods')
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(200);

        expect(response.body).toBeInstanceOf(Array);
      });

      it('should require authentication', async () => {
        await request(app.getHttpServer())
          .get('/auth/mfa/methods')
          .expect(401);
      });
    });
  });

  describe('Health Check', () => {
    it('should return health status', async () => {
      const response = await request(app.getHttpServer())
        .get('/')
        .expect(200);

      expect(response.body).toHaveProperty('status');
      expect(response.body).toHaveProperty('timestamp');
    });
  });
});