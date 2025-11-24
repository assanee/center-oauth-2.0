# API Reference

Complete API endpoint reference for Center OAuth 2.0 Authorization Server.

## Base URL

- **Development**: `http://localhost:3001`
- **Production**: `https://api.your-domain.com`

## Authentication

Most endpoints require JWT authentication via Bearer token:

```http
Authorization: Bearer <access_token>
```

---

## 1. Authentication Endpoints

### 1.1 User Registration

Register a new user account.

**Endpoint**: `POST /auth/register`
**Authentication**: None

**Request Body**:
```json
{
  "email": "user@example.com",
  "password": "SecurePassword123",
  "displayName": "John Doe",
  "firstName": "John",
  "lastName": "Doe"
}
```

**Response**: `201 Created`
```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "displayName": "John Doe",
    "emailVerified": false,
    "createdAt": "2025-01-15T10:30:00Z"
  },
  "tokens": {
    "accessToken": "eyJhbGciOiJQUzI1NiIs...",
    "refreshToken": "eyJhbGciOiJQUzI1NiIs...",
    "expiresIn": 900
  }
}
```

---

### 1.2 User Login

Authenticate user and return tokens.

**Endpoint**: `POST /auth/login`
**Authentication**: None

**Request Body**:
```json
{
  "email": "user@example.com",
  "password": "SecurePassword123"
}
```

**Response (No MFA)**: `200 OK`
```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "displayName": "John Doe"
  },
  "tokens": {
    "accessToken": "eyJhbGciOiJQUzI1NiIs...",
    "refreshToken": "eyJhbGciOiJQUzI1NiIs...",
    "expiresIn": 900
  }
}
```

**Response (MFA Required)**: `200 OK`
```json
{
  "mfaRequired": true,
  "mfaToken": "base64url_encoded_token",
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "displayName": "John Doe"
  }
}
```

**Error Responses**:
- `401 Unauthorized` - Invalid credentials
- `401 Unauthorized` - Account is locked (too many failed attempts)
- `401 Unauthorized` - Account is suspended/inactive

---

### 1.3 Refresh Token

Obtain new access and refresh tokens using refresh token.

**Endpoint**: `POST /auth/refresh`
**Authentication**: None

**Request Body**:
```json
{
  "refreshToken": "eyJhbGciOiJQUzI1NiIs..."
}
```

**Response**: `200 OK`
```json
{
  "tokens": {
    "accessToken": "eyJhbGciOiJQUzI1NiIs...",
    "refreshToken": "eyJhbGciOiJQUzI1NiIs...",
    "expiresIn": 900
  }
}
```

**Implementation Details**:
- **Token Rotation**: New refresh token is issued with each refresh (security best practice)
- **Session ID Optimization**: Uses `session_id` from JWT payload for direct database lookup (O(1) query)
- **Proactive Refresh**: Client automatically refreshes tokens 5 minutes before expiration (NextAuth-style)
- **Bcrypt Verification**: Refresh token is verified against bcrypt hash stored in session
- **Race Condition Protection**: Concurrent refresh requests are deduplicated via singleton promise pattern

**Performance**:
- Average response time: < 100ms
- Database queries: 1 (direct session lookup by ID)
- No sequential scanning of sessions

**Error Responses**:
- `401 Unauthorized` - Invalid or expired refresh token
- `401 Unauthorized` - Session not found or inactive
- `401 Unauthorized` - User not found or inactive

**Client Implementation**:
The frontend uses proactive token refresh that automatically refreshes tokens before they expire:

```typescript
// Tokens are refreshed automatically when they have < 5 minutes remaining
const token = await tokenManager.getAccessTokenSafe();

// Race condition protection ensures multiple concurrent requests
// don't trigger multiple refresh operations
```

See [PROACTIVE_REFRESH.md](../apps/web/PROACTIVE_REFRESH.md) for complete implementation details.

---

### 1.4 Logout

Invalidate refresh token and terminate session.

**Endpoint**: `POST /auth/logout`
**Authentication**: None (uses refresh token)

**Request Body**:
```json
{
  "refreshToken": "eyJhbGciOiJQUzI1NiIs..."
}
```

**Response**: `200 OK`
```json
{
  "message": "Logged out successfully"
}
```

**Implementation Details**:
- Uses `session_id` from refresh token JWT payload for direct session lookup
- Verifies refresh token against bcrypt hash before logout
- Sets session `isActive` to `false` (soft delete)
- **Note**: Existing access tokens remain valid until expiry (industry standard for stateless JWT)

---

### 1.5 Get User Profile

Get current authenticated user profile.

**Endpoint**: `GET /auth/profile`
**Authentication**: JWT Required

**Response**: `200 OK`
```json
{
  "id": "uuid",
  "email": "user@example.com",
  "displayName": "John Doe",
  "firstName": "John",
  "lastName": "Doe",
  "avatarUrl": "https://...",
  "emailVerified": true,
  "phoneVerified": false,
  "mfaEnabled": true,
  "createdAt": "2025-01-15T10:30:00Z",
  "lastLoginAt": "2025-01-20T14:22:00Z"
}
```

---

### 1.6 Verify Email

Verify user email address using verification token.

**Endpoint**: `POST /auth/verify-email`
**Authentication**: None

**Request Body**:
```json
{
  "token": "email_verification_token_here"
}
```

**Response**: `200 OK`
```json
{
  "message": "Email verified successfully"
}
```

**Error Responses**:
- `400 Bad Request` - Token is required
- `401 Unauthorized` - Invalid or expired token

---

### 1.7 Forgot Password

Request password reset email.

**Endpoint**: `POST /auth/forgot-password`
**Authentication**: None

**Request Body**:
```json
{
  "email": "user@example.com"
}
```

**Response**: `200 OK`
```json
{
  "message": "If your email exists in our system, you will receive a password reset link"
}
```

**Implementation Details**:
- Always returns success message (prevents email enumeration)
- Email contains time-limited reset token
- Token expires after 1 hour

---

### 1.8 Reset Password

Reset password using reset token.

**Endpoint**: `POST /auth/reset-password`
**Authentication**: None

**Request Body**:
```json
{
  "token": "password_reset_token_here",
  "newPassword": "NewSecurePassword123!"
}
```

**Response**: `200 OK`
```json
{
  "message": "Password reset successfully. Please login with your new password."
}
```

**Error Responses**:
- `400 Bad Request` - Token and new password are required
- `400 Bad Request` - Password must be at least 8 characters long
- `401 Unauthorized` - Invalid or expired token

---

## 2. Multi-Factor Authentication (MFA)


### 2.1 Setup TOTP

Generate TOTP secret and QR code for authenticator app.

**Endpoint**: `POST /auth/mfa/setup-totp`
**Authentication**: JWT Required

**Request Body**:
```json
{
  "label": "My iPhone" // Optional
}
```

**Response**: `200 OK`
```json
{
  "secret": "JBSWY3DPEHPK3PXP",
  "qrCode": "data:image/png;base64,iVBORw0KGgoAAAANS...",
  "uri": "otpauth://totp/Center:user@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Center"
}
```

---

### 2.2 Enable TOTP

Enable TOTP after verifying code from authenticator app.

**Endpoint**: `POST /auth/mfa/enable-totp`
**Authentication**: JWT Required

**Request Body**:
```json
{
  "secret": "JBSWY3DPEHPK3PXP",
  "code": "123456",
  "label": "My iPhone" // Optional
}
```

**Response**: `200 OK`
```json
{
  "message": "TOTP enabled successfully",
  "backupCodes": [
    "ABCD-EFGH",
    "IJKL-MNOP",
    // ... 8 more codes
  ]
}
```

**Error Responses**:
- `401 Unauthorized` - Invalid TOTP code

---

### 2.3 Verify TOTP

Verify TOTP code (used during login with MFA).

**Endpoint**: `POST /auth/mfa/verify`
**Authentication**: None (requires mfaToken from login)

**Request Body**:
```json
{
  "mfaToken": "base64url_encoded_token",
  "code": "123456",
  "type": "totp" // or "backup_code"
}
```

**Response**: `200 OK`
```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "displayName": "John Doe"
  },
  "tokens": {
    "accessToken": "eyJhbGciOiJQUzI1NiIs...",
    "refreshToken": "eyJhbGciOiJQUzI1NiIs...",
    "expiresIn": 900
  }
}
```

**Error Responses**:
- `401 Unauthorized` - Invalid or expired MFA token
- `401 Unauthorized` - Invalid TOTP code
- `429 Too Many Requests` - Rate limit exceeded (5 attempts per 5 minutes)

---

### 2.4 Generate Backup Codes

Generate new set of 10 backup codes.

**Endpoint**: `POST /auth/mfa/generate-backup-codes`
**Authentication**: JWT Required

**Response**: `200 OK`
```json
{
  "backupCodes": [
    "ABCD-EFGH",
    "IJKL-MNOP",
    "QRST-UVWX",
    "YZAB-CDEF",
    "GHIJ-KLMN",
    "OPQR-STUV",
    "WXYZ-0123",
    "4567-89AB",
    "CDEF-GHIJ",
    "KLMN-OPQR"
  ],
  "message": "New backup codes generated. Previous codes are now invalid."
}
```

---

### 2.5 Get Backup Code Statistics

Get usage statistics for backup codes.

**Endpoint**: `GET /auth/mfa/backup-codes/stats`
**Authentication**: JWT Required

**Response**: `200 OK`
```json
{
  "total": 10,
  "remaining": 7,
  "used": 3,
  "lastUsed": "2025-01-18T09:15:00Z",
  "lastGenerated": "2025-01-15T10:35:00Z",
  "isLowCount": false
}
```

---

### 2.6 Get Backup Code Audit Log

Get audit log of backup code usage.

**Endpoint**: `GET /auth/mfa/backup-codes/audit`
**Authentication**: JWT Required

**Response**: `200 OK`
```json
{
  "events": [
    {
      "type": "backup_code_used",
      "timestamp": "2025-01-18T09:15:00Z",
      "ipAddress": "203.0.113.42",
      "userAgent": "Mozilla/5.0...",
      "location": "Bangkok, TH"
    },
    {
      "type": "backup_codes_generated",
      "timestamp": "2025-01-15T10:35:00Z",
      "ipAddress": "203.0.113.42",
      "count": 10
    }
  ]
}
```

---

### 2.7 Disable TOTP

Disable TOTP authentication.

**Endpoint**: `POST /auth/mfa/disable-totp`
**Authentication**: JWT Required

**Request Body**:
```json
{
  "password": "CurrentPassword123"
}
```

**Response**: `200 OK`
```json
{
  "message": "TOTP disabled successfully"
}
```

---

### 2.8 Disable All MFA

Disable all MFA methods (TOTP + backup codes).

**Endpoint**: `POST /auth/mfa/disable-all`
**Authentication**: JWT Required

**Request Body**:
```json
{
  "password": "CurrentPassword123"
}
```

**Response**: `200 OK`
```json
{
  "message": "All MFA methods disabled successfully",
  "removedMethods": ["totp", "backup_codes"]
}
```

---

### 2.9 Preview MFA Disable

Preview what will be removed when disabling all MFA.

**Endpoint**: `GET /auth/mfa/disable-preview`
**Authentication**: JWT Required

**Response**: `200 OK`
```json
{
  "methods": [
    {
      "type": "totp",
      "label": "My iPhone",
      "lastUsed": "2025-01-20T14:22:00Z"
    },
    {
      "type": "backup_codes",
      "remaining": 7,
      "total": 10
    }
  ]
}
```

---

### 2.10 List MFA Methods

List all active MFA methods for current user.

**Endpoint**: `GET /auth/mfa/methods`
**Authentication**: JWT Required

**Response**: `200 OK`
```json
{
  "methods": [
    {
      "id": "uuid",
      "type": "totp",
      "label": "My iPhone",
      "isActive": true,
      "isVerified": true,
      "lastUsedAt": "2025-01-20T14:22:00Z",
      "createdAt": "2025-01-15T10:35:00Z"
    },
    {
      "id": "uuid",
      "type": "backup_codes",
      "remaining": 7,
      "total": 10,
      "isActive": true,
      "lastUsedAt": "2025-01-18T09:15:00Z"
    }
  ]
}
```

---

## 3. Session Management

### 3.1 List Active Sessions

Get all active sessions for current user.

**Endpoint**: `GET /auth/sessions`
**Authentication**: JWT Required

**Response**: `200 OK`
```json
{
  "sessions": [
    {
      "id": "uuid",
      "deviceName": "Chrome Browser",
      "deviceType": "desktop",
      "os": "macOS 14",
      "ipAddress": "203.0.113.42",
      "location": "Bangkok, TH",
      "current": true,
      "createdAt": "2025-01-20T14:22:00Z",
      "lastUsedAt": "2025-01-20T15:30:00Z"
    },
    {
      "id": "uuid",
      "deviceName": "Safari Browser",
      "deviceType": "mobile",
      "os": "iOS 17",
      "ipAddress": "203.0.113.50",
      "location": "Chiang Mai, TH",
      "current": false,
      "createdAt": "2025-01-19T09:15:00Z",
      "lastUsedAt": "2025-01-20T10:00:00Z"
    }
  ],
  "summary": {
    "total": 2,
    "current": 1,
    "others": 1
  }
}
```

---

### 3.2 Terminate Session

Terminate a specific session.

**Endpoint**: `DELETE /auth/sessions/:sessionId`
**Authentication**: JWT Required

**Response**: `200 OK`
```json
{
  "message": "Session terminated successfully"
}
```

---

### 3.3 Terminate Other Sessions

Terminate all sessions except current one.

**Endpoint**: `POST /auth/sessions/terminate-others`
**Authentication**: JWT Required

**Response**: `200 OK`
```json
{
  "message": "All other sessions terminated successfully",
  "count": 3
}
```

---

## 4. Social Authentication

### 4.1 Google OAuth

**Initiate Flow**: `GET /auth/google`
**Callback**: `GET /auth/google/callback`

**Flow**:
1. Redirect user to `/auth/google`
2. User authenticates with Google
3. Google redirects to `/auth/google/callback?code=...`
4. API exchanges code for profile
5. API creates/links account
6. Redirect to frontend with tokens

**Callback Response**: Redirect to frontend
```
https://your-app.com/callback?
  access_token=eyJhbGciOiJQUzI1NiIs...&
  refresh_token=eyJhbGciOiJQUzI1NiIs...&
  expires_in=900
```

---

### 4.2 Facebook OAuth

**Initiate Flow**: `GET /auth/facebook`
**Callback**: `GET /auth/facebook/callback`

Same flow as Google OAuth.

---

### 4.3 Apple OAuth

**Initiate Flow**: `GET /auth/apple`
**Callback**: `GET /auth/apple/callback`

Same flow as Google OAuth.

---

## 5. Linked Accounts

### 5.1 List Linked Accounts

Get all social accounts linked to user.

**Endpoint**: `GET /auth/accounts`
**Authentication**: JWT Required

**Response**: `200 OK`
```json
{
  "accounts": [
    {
      "id": "uuid",
      "provider": "email",
      "email": "user@example.com",
      "displayName": "John Doe",
      "isPrimary": true,
      "isActive": true,
      "createdAt": "2025-01-15T10:30:00Z",
      "lastUsedAt": "2025-01-20T14:22:00Z"
    },
    {
      "id": "uuid",
      "provider": "google",
      "email": "john.doe@gmail.com",
      "displayName": "John Doe",
      "avatarUrl": "https://...",
      "isPrimary": false,
      "isActive": true,
      "createdAt": "2025-01-16T11:00:00Z",
      "lastUsedAt": "2025-01-19T09:00:00Z"
    }
  ]
}
```

---

### 5.2 Unlink Account

Unlink a social account.

**Endpoint**: `DELETE /auth/accounts/:accountId`
**Authentication**: JWT Required

**Response**: `200 OK`
```json
{
  "message": "Account unlinked successfully"
}
```

**Error Responses**:
- `400 Bad Request` - Cannot unlink primary account
- `404 Not Found` - Account not found

---

### 5.3 Set Primary Account

Set an account as primary (used for profile info).

**Endpoint**: `POST /auth/accounts/:accountId/primary`
**Authentication**: JWT Required

**Response**: `200 OK`
```json
{
  "message": "Primary account updated successfully"
}
```

---

## 6. Security Events

### 6.1 Get Security Events

Get security event history for current user.

**Endpoint**: `GET /auth/security-events`
**Authentication**: JWT Required

**Query Parameters**:
- `limit` (optional, default: 50) - Maximum number of events

**Response**: `200 OK`
```json
{
  "events": [
    {
      "id": "uuid",
      "type": "login_success",
      "description": "Successful login",
      "ipAddress": "203.0.113.42",
      "userAgent": "Mozilla/5.0...",
      "location": "Bangkok, TH",
      "createdAt": "2025-01-20T14:22:00Z"
    },
    {
      "id": "uuid",
      "type": "mfa_enabled",
      "description": "TOTP authentication enabled",
      "ipAddress": "203.0.113.42",
      "location": "Bangkok, TH",
      "createdAt": "2025-01-15T10:35:00Z"
    },
    {
      "id": "uuid",
      "type": "session_terminated",
      "description": "Session terminated manually",
      "ipAddress": "203.0.113.42",
      "createdAt": "2025-01-18T16:00:00Z"
    }
  ]
}
```

**Event Types**:
- `login_success`, `login_failed`
- `mfa_enabled`, `mfa_disabled`
- `backup_code_used`, `backup_codes_generated`
- `session_terminated`
- `password_changed`
- `account_locked`, `account_unlocked`
- `rate_limit_exceeded`

---

## 7. Admin Endpoints

### 7.1 Migrate TOTP Secrets  

Encrypt existing plaintext TOTP secrets with AES-256-GCM (admin only).

**Endpoint**: `POST /auth/admin/migrate-totp-secrets`
**Authentication**: JWT Required (Super Admin role only)

**Response**: `200 OK`
```json
{
  "message": "TOTP secrets migration completed",
  "results": {
    "total": 150,
    "migrated": 148,
    "failed": 2,
    "alreadyEncrypted": 0
  },
  "security_note": "All TOTP secrets are now encrypted with AES-256-GCM",
  "timestamp": "2025-01-20T14:22:00Z"
}
```

**Security Notes**:
- Requires `super_admin` role
- All operations are logged in security events
- Migrates plaintext TOTP secrets to AES-256-GCM encrypted format
- Safe to run multiple times (skips already encrypted secrets)

---

## 8. OAuth 2.0 Authorization


### 7.1 Authorization Endpoint

Initiate OAuth 2.0 authorization flow.

**Endpoint**: `GET /oauth/authorize`
**Authentication**: None (redirects to login if needed)

**Query Parameters**:
- `response_type` (required) - Must be `code`
- `client_id` (required) - OAuth client ID
- `redirect_uri` (required) - Callback URL
- `scope` (optional) - Space-separated scopes (default: `openid profile email`)
- `state` (recommended) - CSRF protection token
- `code_challenge` (required for public clients) - PKCE code challenge
- `code_challenge_method` (required if code_challenge) - `plain` or `S256`

**Example**:
```
GET /oauth/authorize?
  response_type=code&
  client_id=my-app&
  redirect_uri=https://myapp.com/callback&
  scope=openid profile email&
  state=random-state-token&
  code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&
  code_challenge_method=S256
```

**Response**: Redirect to consent page or directly to redirect_uri with code

```
https://myapp.com/callback?
  code=authorization_code_here&
  state=random-state-token
```

**Error Response**: Redirect with error

---

### 7.2 Get OAuth Client Information

Get public information about an OAuth client.

**Endpoint**: `GET /oauth/clients/:clientId`
**Authentication**: None

**Response**: `200 OK`
```json
{
  "clientId": "my-app",
  "name": "My Application",
  "description": "My OAuth client application",
  "logoUrl": "https://...",
  "homepageUrl": "https://myapp.com",
  "privacyPolicyUrl": "https://myapp.com/privacy",
  "termsOfServiceUrl": "https://myapp.com/terms"
}
```

**Error Responses**:
- `404 Not Found` - Client not found

---

### 7.3 Create OAuth Client

Create a new OAuth client (requires authentication).

**Endpoint**: `POST /oauth/clients`
**Authentication**: JWT Required

**Request Body**:
```json
{
  "name": "My Application",
  "description": "My OAuth client application",
  "redirectUris": ["https://myapp.com/callback"],
  "allowedScopes": ["openid", "profile", "email"],
  "grantTypes": ["authorization_code", "refresh_token"]
}
```

**Response**: `201 Created`
```json
{
  "clientId": "generated-client-id",
  "clientSecret": "generated-client-secret",
  "name": "My Application",
  "redirectUris": ["https://myapp.com/callback"],
  "allowedScopes": ["openid", "profile", "email"],
  "grantTypes": ["authorization_code", "refresh_token"],
  "createdAt": "2025-01-20T14:22:00Z"
}
```

**Security Notes**:
- Client secret is only shown once during creation
- Store the client secret securely
- Client secret is bcrypt hashed in database

---

## 8. Discovery & Keys


### 8.1 OpenID Configuration

Get OpenID Connect discovery document.

**Endpoint**: `GET /.well-known/openid-configuration`
**Authentication**: None

**Response**: `200 OK`
```json
{
  "issuer": "http://localhost:3001",
  "authorization_endpoint": "http://localhost:3001/oauth/authorize",
  "token_endpoint": "http://localhost:3001/oauth/token",
  "userinfo_endpoint": "http://localhost:3001/oauth/userinfo",
  "jwks_uri": "http://localhost:3001/oauth/.well-known/jwks.json",
  "revocation_endpoint": "http://localhost:3001/oauth/revoke",
  "introspection_endpoint": "http://localhost:3001/oauth/introspect",
  "device_authorization_endpoint": "http://localhost:3001/oauth/device_authorization",
  "scopes_supported": [
    "openid",
    "profile",
    "email",
    "read",
    "write"
  ],
  "response_types_supported": [
    "code"
  ],
  "grant_types_supported": [
    "authorization_code",
    "client_credentials",
    "refresh_token",
    "urn:ietf:params:oauth:grant-type:device_code",
    "urn:ietf:params:oauth:grant-type:jwt-bearer"
  ],
  "token_endpoint_auth_methods_supported": [
    "client_secret_post",
    "client_secret_basic",
    "private_key_jwt"
  ],
  "code_challenge_methods_supported": [
    "plain",
    "S256"
  ],
  "subject_types_supported": [
    "public"
  ],
  "id_token_signing_alg_values_supported": [
    "RS256"
  ],
  "revocation_endpoint_auth_methods_supported": [
    "client_secret_post",
    "client_secret_basic"
  ],
  "introspection_endpoint_auth_methods_supported": [
    "client_secret_post",
    "client_secret_basic"
  ]
}
```

### 8.2 JSON Web Key Set (JWKS)

Get public keys for verifying JWT signatures.

**Endpoint**: `GET /.well-known/jwks.json`
**Authentication**: None

**Response**: `200 OK`
```json
{
  "keys": [
    {
      "kty": "RSA",
      "use": "sig",
      "kid": "key-1",
      "alg": "PS256",
      "n": "base64url_encoded_modulus",
      "e": "AQAB"
    }
  ]
}
```

```
https://myapp.com/callback?
  error=invalid_request&
  error_description=Missing+required+parameter&
  state=random-state-token
```

---

### 7.2 Approve Authorization

User approves authorization request.

**Endpoint**: `POST /oauth/authorize`
**Authentication**: JWT Required

**Request Body**:
```json
{
  "client_id": "my-app",
  "redirect_uri": "https://myapp.com/callback",
  "scope": "openid profile email",
  "state": "random-state-token",
  "code_challenge": "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  "code_challenge_method": "S256",
  "approved": true
}
```

**Response**: `302 Redirect`
```
Location: https://myapp.com/callback?code=authorization_code&state=random-state-token
```

---

### 7.3 Token Endpoint

Exchange authorization code for tokens.

**Endpoint**: `POST /oauth/token`
**Authentication**: Client credentials (for confidential clients)

**Grant Types Supported**:
- `authorization_code`
- `refresh_token`
- `client_credentials`
- `urn:ietf:params:oauth:grant-type:device_code`
- `urn:ietf:params:oauth:grant-type:jwt-bearer`

#### Authorization Code Grant

**Request Body**:
```json
{
  "grant_type": "authorization_code",
  "code": "authorization_code_here",
  "redirect_uri": "https://myapp.com/callback",
  "client_id": "my-app",
  "client_secret": "secret", // confidential clients only
  "code_verifier": "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk" // PKCE
}
```

**Response**: `200 OK`
```json
{
  "access_token": "eyJhbGciOiJQUzI1NiIs...",
  "token_type": "Bearer",
  "expires_in": 900,
  "refresh_token": "eyJhbGciOiJQUzI1NiIs...",
  "scope": "openid profile email"
}
```

#### Refresh Token Grant

**Request Body**:
```json
{
  "grant_type": "refresh_token",
  "refresh_token": "eyJhbGciOiJQUzI1NiIs...",
  "client_id": "my-app",
  "client_secret": "secret" // confidential clients only
}
```

**Response**: Same as authorization code grant

#### Client Credentials Grant

**Request Body**:
```json
{
  "grant_type": "client_credentials",
  "client_id": "my-app",
  "client_secret": "secret",
  "scope": "api:read api:write"
}
```

**Response**: `200 OK`
```json
{
  "access_token": "eyJhbGciOiJQUzI1NiIs...",
  "token_type": "Bearer",
  "expires_in": 900,
  "scope": "api:read api:write"
}
```

---

### 7.4 UserInfo Endpoint (OpenID Connect)

Get user information using access token.

**Endpoint**: `GET /oauth/userinfo`
**Authentication**: Bearer token required

**Response**: `200 OK`
```json
{
  "sub": "uuid",
  "email": "user@example.com",
  "email_verified": true,
  "name": "John Doe",
  "given_name": "John",
  "family_name": "Doe",
  "picture": "https://..."
}
```

---

### 7.5 Token Revocation (RFC 7009)

Revoke access or refresh token.

**Endpoint**: `POST /oauth/revoke`
**Authentication**: Client credentials

**Request Body**:
```json
{
  "token": "eyJhbGciOiJQUzI1NiIs...",
  "token_type_hint": "access_token", // or "refresh_token"
  "client_id": "my-app",
  "client_secret": "secret"
}
```

**Response**: `200 OK` (empty body)

---

### 7.6 Token Introspection (RFC 7662)

Check if token is active and get metadata.

**Endpoint**: `POST /oauth/introspect`
**Authentication**: Client credentials

**Request Body**:
```json
{
  "token": "eyJhbGciOiJQUzI1NiIs...",
  "token_type_hint": "access_token",
  "client_id": "my-app",
  "client_secret": "secret"
}
```

**Response (Active)**: `200 OK`
```json
{
  "active": true,
  "scope": "openid profile email",
  "client_id": "my-app",
  "username": "user@example.com",
  "token_type": "Bearer",
  "exp": 1737384000,
  "iat": 1737380400,
  "sub": "uuid",
  "aud": "center.com",
  "iss": "center.api"
}
```

**Response (Inactive)**: `200 OK`
```json
{
  "active": false
}
```

---

### 7.7 Device Authorization Flow (RFC 8628)

#### Initiate Device Flow

**Endpoint**: `POST /oauth/device_authorization`
**Authentication**: None

**Request Body**:
```json
{
  "client_id": "my-tv-app",
  "scope": "openid profile"
}
```

**Response**: `200 OK`
```json
{
  "device_code": "GmRhmhcxhwAzkoEqiMEg_DnyEysNkuNhszIySk9eS",
  "user_code": "WDJB-MJHT",
  "verification_uri": "https://auth.example.com/device",
  "verification_uri_complete": "https://auth.example.com/device?user_code=WDJB-MJHT",
  "expires_in": 900,
  "interval": 5
}
```

#### Verify Device Code

**Endpoint**: `POST /oauth/device_verification`
**Authentication**: JWT Required

**Request Body**:
```json
{
  "user_code": "WDJB-MJHT"
}
```

**Response**: `200 OK`
```json
{
  "message": "Device verified successfully"
}
```

#### Poll for Token

Client polls token endpoint every 5 seconds:

**Request Body**:
```json
{
  "grant_type": "urn:ietf:params:oauth:grant-type:device_code",
  "device_code": "GmRhmhcxhwAzkoEqiMEg_DnyEysNkuNhszIySk9eS",
  "client_id": "my-tv-app"
}
```

**Response (Pending)**: `400 Bad Request`
```json
{
  "error": "authorization_pending",
  "error_description": "User has not yet authorized"
}
```

**Response (Authorized)**: `200 OK` (same as authorization code grant)

---

### 7.8 Client Management

#### Get Client Information

**Endpoint**: `GET /oauth/clients/:clientId`
**Authentication**: None (public info only)

**Response**: `200 OK`
```json
{
  "clientId": "my-app",
  "name": "My Application",
  "description": "My awesome app",
  "logoUri": "https://...",
  "redirectUris": ["https://myapp.com/callback"]
}
```

#### Create OAuth Client

**Endpoint**: `POST /oauth/clients`
**Authentication**: JWT Required

**Request Body**:
```json
{
  "clientId": "my-app",
  "name": "My Application",
  "description": "My awesome app",
  "clientType": "confidential",
  "redirectUris": ["https://myapp.com/callback"],
  "grantTypes": ["authorization_code", "refresh_token"],
  "allowedScopes": ["openid", "profile", "email"],
  "requirePkce": false
}
```

**Response**: `201 Created`
```json
{
  "clientId": "my-app",
  "clientSecret": "generated_secret_here",
  "name": "My Application",
  "message": "Save your client secret - it cannot be retrieved later"
}
```

---

### 7.9 Discovery Endpoints

#### OpenID Connect Discovery

**Endpoint**: `GET /.well-known/openid-configuration`
**Authentication**: None

**Response**: `200 OK`
```json
{
  "issuer": "https://api.your-domain.com",
  "authorization_endpoint": "https://api.your-domain.com/oauth/authorize",
  "token_endpoint": "https://api.your-domain.com/oauth/token",
  "userinfo_endpoint": "https://api.your-domain.com/oauth/userinfo",
  "jwks_uri": "https://api.your-domain.com/.well-known/jwks.json",
  "revocation_endpoint": "https://api.your-domain.com/oauth/revoke",
  "introspection_endpoint": "https://api.your-domain.com/oauth/introspect",
  "device_authorization_endpoint": "https://api.your-domain.com/oauth/device_authorization",
  "response_types_supported": ["code"],
  "grant_types_supported": [
    "authorization_code",
    "refresh_token",
    "client_credentials",
    "urn:ietf:params:oauth:grant-type:device_code",
    "urn:ietf:params:oauth:grant-type:jwt-bearer"
  ],
  "token_endpoint_auth_methods_supported": [
    "client_secret_post",
    "client_secret_basic"
  ],
  "code_challenge_methods_supported": ["plain", "S256"],
  "scopes_supported": ["openid", "profile", "email", "offline_access"],
  "claims_supported": [
    "sub",
    "email",
    "email_verified",
    "name",
    "given_name",
    "family_name",
    "picture"
  ]
}
```

#### JWKS (JSON Web Key Set)

**Endpoint**: `GET /.well-known/jwks.json`
**Authentication**: None

**Response**: `200 OK`
```json
{
  "keys": [
    {
      "kty": "RSA",
      "kid": "key-1",
      "use": "sig",
      "alg": "PS256",
      "n": "base64url_encoded_modulus",
      "e": "AQAB"
    }
  ]
}
```

---

## 8. Health Check Endpoints

### 8.1 Overall Health

**Endpoint**: `GET /health`
**Authentication**: None

**Response**: `200 OK`
```json
{
  "status": "ok",
  "info": {
    "database": { "status": "up" },
    "redis": { "status": "up", "responseTime": 5 }
  },
  "error": {},
  "details": {
    "database": { "status": "up" },
    "redis": { "status": "up", "responseTime": 5 }
  }
}
```

---

### 8.2 Liveness Probe

**Endpoint**: `GET /health/live`
**Authentication**: None

**Response**: `200 OK` if alive, `503 Service Unavailable` if not

---

### 8.3 Readiness Probe

**Endpoint**: `GET /health/ready`
**Authentication**: None

**Response**: `200 OK` if ready, `503 Service Unavailable` if not

---

### 8.4 Detailed Health

**Endpoint**: `GET /health/detailed`
**Authentication**: None

**Response**: `200 OK`
```json
{
  "status": "ok",
  "uptime": 3600,
  "timestamp": "2025-01-20T15:30:00Z",
  "checks": {
    "database": {
      "status": "healthy",
      "responseTime": 12,
      "details": "PostgreSQL connected"
    },
    "redis": {
      "status": "healthy",
      "responseTime": 5,
      "details": "Redis connected"
    },
    "memory": {
      "status": "healthy",
      "used": "150MB",
      "total": "2GB",
      "percentage": 7.3
    }
  }
}
```

---

## Error Responses

### Standard HTTP Status Codes

- `200 OK` - Request succeeded
- `201 Created` - Resource created
- `400 Bad Request` - Invalid request parameters
- `401 Unauthorized` - Authentication required or failed
- `403 Forbidden` - Insufficient permissions
- `404 Not Found` - Resource not found
- `429 Too Many Requests` - Rate limit exceeded
- `500 Internal Server Error` - Server error

### OAuth 2.0 Error Codes

Returned in JSON format:
```json
{
  "error": "invalid_request",
  "error_description": "Missing required parameter: client_id"
}
```

**Error Codes**:
- `invalid_request` - Missing or invalid parameters
- `invalid_client` - Client authentication failed
- `invalid_grant` - Authorization code/refresh token invalid
- `unauthorized_client` - Client not authorized for grant type
- `unsupported_grant_type` - Grant type not supported
- `invalid_scope` - Requested scope invalid
- `access_denied` - User denied authorization
- `authorization_pending` - User hasn't completed device authorization
- `slow_down` - Client polling too frequently

---

## Rate Limiting

**Headers**:
```http
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 999
X-RateLimit-Reset: 1737380400
```

**Rate Limits**:
- **Default**: 1000 requests per 60 seconds
- **MFA Verification**: 5 attempts per 5 minutes (with 15-minute lockout)

**Error Response**: `429 Too Many Requests`
```json
{
  "statusCode": 429,
  "message": "Too many requests",
  "error": "Too Many Requests"
}
```

---

## Pagination

List endpoints support pagination via query parameters:

**Query Parameters**:
- `limit` (default: 50, max: 100)
- `offset` (default: 0)

**Example**:
```
GET /auth/security-events?limit=20&offset=40
```

---

## API Versioning

Currently at version 1.0. Future versions will use:
- URL path: `/v2/auth/login`
- Header: `API-Version: 2.0`

---

## SDK Examples

### JavaScript/TypeScript

```typescript
import axios from 'axios';

const api = axios.create({
  baseURL: 'https://api.your-domain.com',
  headers: {
    'Content-Type': 'application/json'
  }
});

// Add token to requests
api.interceptors.request.use(config => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Login
const { data } = await api.post('/auth/login', {
  email: 'user@example.com',
  password: 'password'
});

// Get profile
const profile = await api.get('/auth/profile');
```

### cURL

```bash
# Login
curl -X POST https://api.your-domain.com/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"password"}'

# Get profile
curl https://api.your-domain.com/auth/profile \
  -H "Authorization: Bearer <access_token>"
```

---

## Support

- **Documentation**: https://docs.your-domain.com
- **Support Email**: support@your-domain.com
- **Status Page**: https://status.your-domain.com