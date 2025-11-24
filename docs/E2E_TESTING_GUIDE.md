# E2E Testing Guide - OAuth Flows

> [!WARNING]
> **Implementation Status**: E2E tests are not yet implemented. This guide provides complete test examples for all OAuth 2.0 flows. Implementation is planned as part of the overall testing strategy.

## 🎯 End-to-End Testing for OAuth 2.0


This guide provides complete E2E test examples for all OAuth 2.0 flows.

---

## 🔧 Setup

### 1. Test Configuration
```typescript
// test/e2e/setup.ts
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';

export async function createE2ETestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication();
  await app.init();
  
  return app;
}
```

---

## 🧪 Test Examples

### 1. Authorization Code Flow with PKCE

```typescript
// test/e2e/oauth-authorization-code.e2e-spec.ts
describe('OAuth 2.0 Authorization Code Flow (E2E)', () => {
  let app: INestApplication;
  let accessToken: string;
  let userId: string;

  beforeAll(async () => {
    app = await createE2ETestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should complete full authorization code flow with PKCE', async () => {
    // Step 1: Register a user
    const registerResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'oauth-test@example.com',
        password: 'Password123!',
        name: 'OAuth Test User'
      })
      .expect(201);

    userId = registerResponse.body.user.id;
    accessToken = registerResponse.body.tokens.accessToken;

    // Step 2: Generate PKCE challenge
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = generateCodeChallenge(codeVerifier);

    // Step 3: Authorize (get authorization code)
    const authorizeResponse = await request(app.getHttpServer())
      .get('/api/v1/oauth/authorize')
      .query({
        client_id: 'test-client-id',
        redirect_uri: 'http://localhost:3000/callback',
        response_type: 'code',
        scope: 'openid profile email',
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        state: 'random-state'
      })
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(302);

    // Extract code from redirect URL
    const location = authorizeResponse.headers.location;
    const code = new URL(location).searchParams.get('code');
    expect(code).toBeDefined();

    // Step 4: Exchange code for tokens
    const tokenResponse = await request(app.getHttpServer())
      .post('/api/v1/oauth/token')
      .send({
        grant_type: 'authorization_code',
        code: code,
        client_id: 'test-client-id',
        client_secret: 'test-client-secret',
        redirect_uri: 'http://localhost:3000/callback',
        code_verifier: codeVerifier
      })
      .expect(200);

    expect(tokenResponse.body.access_token).toBeDefined();
    expect(tokenResponse.body.refresh_token).toBeDefined();
    expect(tokenResponse.body.token_type).toBe('Bearer');
    expect(tokenResponse.body.expires_in).toBe(3600);

    // Step 5: Use access token to get user info
    const userInfoResponse = await request(app.getHttpServer())
      .get('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${tokenResponse.body.access_token}`)
      .expect(200);

    expect(userInfoResponse.body.email).toBe('oauth-test@example.com');
  });
});

// Helper functions
function generateCodeVerifier(): string {
  const crypto = require('crypto');
  return crypto.randomBytes(32).toString('base64url');
}

function generateCodeChallenge(verifier: string): string {
  const crypto = require('crypto');
  return crypto
    .createHash('sha256')
    .update(verifier)
    .digest('base64url');
}
```

---

### 2. Refresh Token Flow

```typescript
describe('OAuth 2.0 Refresh Token Flow (E2E)', () => {
  it('should refresh access token using refresh token', async () => {
    // Step 1: Login to get initial tokens
    const loginResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'test@example.com',
        password: 'Password123!'
      })
      .expect(200);

    const { accessToken, refreshToken } = loginResponse.body.tokens;

    // Step 2: Wait a moment to ensure different timestamps
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Step 3: Refresh the token
    const refreshResponse = await request(app.getHttpServer())
      .post('/api/v1/oauth/token')
      .send({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: 'test-client-id',
        client_secret: 'test-client-secret'
      })
      .expect(200);

    expect(refreshResponse.body.access_token).toBeDefined();
    expect(refreshResponse.body.access_token).not.toBe(accessToken);
    expect(refreshResponse.body.refresh_token).toBeDefined();

    // Step 4: Verify old refresh token is invalid
    await request(app.getHttpServer())
      .post('/api/v1/oauth/token')
      .send({
        grant_type: 'refresh_token',
        refresh_token: refreshToken, // Old token
        client_id: 'test-client-id',
        client_secret: 'test-client-secret'
      })
      .expect(401);
  });
});
```

---

### 3. Device Authorization Flow

```typescript
describe('OAuth 2.0 Device Authorization Flow (E2E)', () => {
  it('should complete device authorization flow', async () => {
    // Step 1: Device requests authorization
    const deviceAuthResponse = await request(app.getHttpServer())
      .post('/api/v1/oauth/device/authorize')
      .send({
        client_id: 'test-client-id',
        scope: 'openid profile'
      })
      .expect(200);

    const { device_code, user_code, verification_uri } = deviceAuthResponse.body;

    expect(device_code).toBeDefined();
    expect(user_code).toBeDefined();
    expect(verification_uri).toBeDefined();

    // Step 2: User verifies on another device (simulate)
    const verifyResponse = await request(app.getHttpServer())
      .post('/api/v1/oauth/device/verify')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        user_code: user_code
      })
      .expect(200);

    expect(verifyResponse.body.success).toBe(true);

    // Step 3: Device polls for token
    const tokenResponse = await request(app.getHttpServer())
      .post('/api/v1/oauth/device/token')
      .send({
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        device_code: device_code,
        client_id: 'test-client-id'
      })
      .expect(200);

    expect(tokenResponse.body.access_token).toBeDefined();
  });
});
```

---

### 4. Client Credentials Flow

```typescript
describe('OAuth 2.0 Client Credentials Flow (E2E)', () => {
  it('should get token with client credentials', async () => {
    const tokenResponse = await request(app.getHttpServer())
      .post('/api/v1/oauth/token')
      .send({
        grant_type: 'client_credentials',
        client_id: 'test-client-id',
        client_secret: 'test-client-secret',
        scope: 'api:read'
      })
      .expect(200);

    expect(tokenResponse.body.access_token).toBeDefined();
    expect(tokenResponse.body.token_type).toBe('Bearer');
    expect(tokenResponse.body.expires_in).toBeDefined();
  });
});
```

---

### 5. Token Revocation

```typescript
describe('OAuth 2.0 Token Revocation (E2E)', () => {
  it('should revoke access token', async () => {
    // Step 1: Get tokens
    const loginResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'test@example.com',
        password: 'Password123!'
      })
      .expect(200);

    const { accessToken } = loginResponse.body.tokens;

    // Step 2: Verify token works
    await request(app.getHttpServer())
      .get('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    // Step 3: Revoke token
    await request(app.getHttpServer())
      .post('/api/v1/oauth/revoke')
      .send({
        token: accessToken,
        token_type_hint: 'access_token',
        client_id: 'test-client-id',
        client_secret: 'test-client-secret'
      })
      .expect(200);

    // Step 4: Verify token no longer works
    await request(app.getHttpServer())
      .get('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(401);
  });
});
```

---

### 6. MFA Flow

```typescript
describe('MFA Flow (E2E)', () => {
  it('should complete login with TOTP MFA', async () => {
    // Step 1: Setup TOTP
    const setupResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/totp/setup')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const { secret } = setupResponse.body;

    // Step 2: Generate TOTP token
    const speakeasy = require('speakeasy');
    const token = speakeasy.totp({
      secret: secret,
      encoding: 'base32'
    });

    // Step 3: Enable TOTP
    await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/totp/enable')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ token })
      .expect(200);

    // Step 4: Logout
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    // Step 5: Login (should require MFA)
    const loginResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'test@example.com',
        password: 'Password123!'
      })
      .expect(200);

    expect(loginResponse.body.mfaRequired).toBe(true);
    expect(loginResponse.body.mfaToken).toBeDefined();

    // Step 6: Complete MFA
    const newToken = speakeasy.totp({
      secret: secret,
      encoding: 'base32'
    });

    const mfaResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/verify')
      .send({
        mfaToken: loginResponse.body.mfaToken,
        mfaCode: newToken
      })
      .expect(200);

    expect(mfaResponse.body.tokens).toBeDefined();
  });
});
```

---

## 🚀 Running E2E Tests

```bash
# Run all E2E tests
npm run test:e2e

# Run specific test file
npm run test:e2e oauth-authorization-code.e2e-spec.ts

# Run with coverage
npm run test:e2e -- --coverage

# Watch mode
npm run test:e2e -- --watch
```

---

## ✅ E2E Test Checklist

- [ ] Authorization Code Flow
- [ ] Authorization Code with PKCE
- [ ] Refresh Token Flow
- [ ] Device Authorization Flow
- [ ] Client Credentials Flow
- [ ] JWT Bearer Token Flow
- [ ] Token Revocation
- [ ] Token Introspection
- [ ] MFA Login Flow
- [ ] Social Authentication (Google/Facebook/Apple)
- [ ] Session Management
- [ ] Password Reset Flow

---

## 📝 Best Practices

1. **Use Test Database** - Always use separate test database
2. **Clean Up** - Reset database between tests
3. **Real Dependencies** - Use real DB/Redis in E2E tests
4. **Complete Flows** - Test entire user journeys
5. **Error Scenarios** - Test both success and failure paths
6. **Performance** - Monitor test execution time
7. **Parallel Execution** - Ensure tests can run in parallel

**Target**: All OAuth flows covered with E2E tests within 3 weeks.
