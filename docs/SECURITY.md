# Security Standards & Best Practices

Comprehensive security documentation for Center OAuth 2.0 Authorization Server.

## Table of Contents

1. [Security Overview](#security-overview)
2. [Standards Compliance](#standards-compliance)
3. [Cryptography](#cryptography)
4. [Authentication Security](#authentication-security)
5. [OAuth 2.0 Security](#oauth-20-security)
6. [Multi-Factor Authentication](#multi-factor-authentication)
7. [Rate Limiting & DDoS Protection](#rate-limiting--ddos-protection)
8. [Session Security](#session-security)
9. [Data Protection](#data-protection)
10. [Secure Development Practices](#secure-development-practices)
11. [Incident Response](#incident-response)
12. [Security Checklist](#security-checklist)

---

## Security Overview

### Defense in Depth Strategy

Multiple overlapping security layers:

```mermaid
flowchart TD
    A[1 Network Layer] --> B[2 Rate Limiting]
    B --> C[3 Input Validation]
    C --> D[4 Authentication]
    D --> E[5 Authorization]
    E --> F[6 Business Logic]
    F --> G[7 Data Encryption]
    G --> H[8 Audit Logging]
    H --> I[9 Device Fingerprinting]

    style A fill:#e1f5ff
    style B fill:#e1f5ff
    style C fill:#e1f5ff
    style D fill:#e1f5ff
    style E fill:#e1f5ff
    style F fill:#e1f5ff
    style G fill:#e1f5ff
    style H fill:#e1f5ff
    style I fill:#e1f5ff
```

### Security Principles

1. **Least Privilege**: Users/clients have minimum necessary permissions
2. **Defense in Depth**: Multiple security layers
3. **Fail Secure**: Errors default to denying access
4. **Separation of Duties**: Critical operations require multiple steps
5. **Zero Trust**: Never trust, always verify
6. **Audit Everything**: Comprehensive logging of security events

---

## Standards Compliance

### OAuth 2.0 & Related RFCs

| RFC | Title | Compliance |
|-----|-------|-----------|
| RFC 6749 | OAuth 2.0 Authorization Framework | ✅ Full |
| RFC 7009 | Token Revocation | ✅ Full (with Redis caching) |
| RFC 7523 | JWT Bearer Token Grant | ✅ Full |
| RFC 7636 | PKCE (Proof Key for Code Exchange) | ✅ Full (Required) |
| RFC 7662 | Token Introspection | ✅ Full |
| RFC 8252 | OAuth 2.0 for Native Apps | ✅ Full (PKCE) |
| RFC 8628 | Device Authorization Grant | ✅ Full |
| RFC 9101 | OAuth 2.0 Security Best Practices | ✅ Implemented |

### Authentication & Cryptography Standards

| Standard | Title | Compliance |
|----------|-------|-----------|
| RFC 4226 | HOTP Algorithm | ✅ Full |
| RFC 6238 | TOTP Algorithm | ✅ Full |
| FIPS 140-2 | Cryptographic Module | ✅ AES-256-GCM |
| NIST SP 800-63B | Digital Identity Guidelines | ✅ Level 2 (AAL2) |
| OWASP Top 10 | Web Application Security | ✅ Mitigated |

### OpenID Connect

| Specification | Compliance |
|---------------|-----------|
| OpenID Connect Core 1.0 | ✅ Basic support |
| OpenID Connect Discovery | ✅ Full |

---

## Cryptography

### 1. Password Hashing

**Algorithm**: bcrypt
**Implementation**: bcryptjs library

**Configuration**:
```typescript
const BCRYPT_ROUNDS = 12; // 2^12 = 4,096 iterations
const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
```

**Security Properties**:
- **Adaptive**: Cost factor can increase with hardware improvements
- **Salted**: 16-byte random salt per password (automatic)
- **Slow**: Intentionally CPU-intensive to prevent brute force
- **Memory-hard**: Resistant to ASIC/GPU attacks

**Best Practices**:
- ✅ Use cost factor 12 (minimum 10)
- ✅ Never store plaintext passwords
- ✅ Use async methods to prevent blocking
- ✅ Validate password complexity before hashing
- ❌ Don't use lower cost factors for "performance"

### 2. JWT Signing

**Algorithm**: PS256 (RSA-PSS with SHA-256)
**Alternative**: RS256 (RSA PKCS#1 v1.5 with SHA-256)

> **Note**: System uses RSA asymmetric keypair for JWT signing, NOT symmetric secrets (HS256).

**Key Configuration**:
```typescript
{
  algorithm: 'PS256',
  keySize: 2048, // bits
  accessTokenExpires: '15m',
  refreshTokenExpires: '2h', // Security-hardened from 7 days
  issuer: 'center.api',
  audience: 'center.com'
}
```

**Security Properties**:
- **Asymmetric**: Public/private key pair
- **Non-repudiation**: Only private key holder can sign
- **Public distribution**: Public key can be shared via JWKS
- **Industry standard**: Recommended by OAuth 2.0 Security BCP

**Key Management**:
- ✅ Store private key in environment variables (not in code)
- ✅ Use strong key generation: `openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048`
- ✅ Rotate keys every 90 days
- ✅ Support multiple keys via `kid` (key ID) for rotation
- ❌ Never commit keys to version control

**Token Validation**:
```typescript
{
  algorithms: ['PS256'], // Whitelist allowed algorithms
  issuer: 'center.api',
  audience: 'center.com',
  clockTolerance: 30 // seconds
}
```

### 3. TOTP Secret Encryption

**Algorithm**: AES-256-GCM (Galois/Counter Mode)

**Configuration**:
```typescript
{
  algorithm: 'aes-256-gcm',
  keyLength: 256, // bits
  ivLength: 16,   // bytes (128 bits)
  tagLength: 16,  // bytes (128 bits)
  aad: 'TOTP_SECRET' // Additional Authenticated Data
}
```

**Encryption Process**:
```typescript
const key = Buffer.from(process.env.TOTP_ENCRYPTION_KEY, 'hex'); // 64 hex chars
const iv = crypto.randomBytes(16); // Random IV per encryption

const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
cipher.setAAD(Buffer.from('TOTP_SECRET'));

const encrypted = Buffer.concat([
  cipher.update(secret, 'utf8'),
  cipher.final()
]);

const tag = cipher.getAuthTag();

// Store: encrypted (base64), iv (hex), tag (hex)
```

**Security Properties**:
- **Authenticated encryption**: Prevents tampering (integrity + confidentiality)
- **Forward secrecy**: Different IV for each secret
- **NIST-approved**: FIPS 140-2 compliant
- **Performance**: Fast hardware acceleration (AES-NI)

**Best Practices**:
- ✅ Generate strong 256-bit key: `openssl rand -hex 32`
- ✅ Use random IV for every encryption (never reuse)
- ✅ Verify authentication tag before decrypting
- ✅ Store IV and tag alongside encrypted data
- ❌ Don't use ECB mode (insecure)
- ❌ Don't use same IV for multiple encryptions

### 4. Refresh Token Hashing

**Algorithm**: bcrypt (cost factor 10)

**Why bcrypt for tokens?**
- Slower verification is acceptable (not in critical path)
- Irreversible hashing prevents token recovery
- Protection against database breaches

**Storage**:
```typescript
const hashedToken = await bcrypt.hash(refreshToken, 10);
// Store hashedToken in database
// Never store plaintext refresh token
```

**Verification (Optimized)**:
```typescript
// ✅ Query specific session by ID (from JWT payload)
const session = await sessionRepository
  .createQueryBuilder('session')
  .addSelect('session.refreshToken') // Explicitly select (has select: false)
  .where('session.id = :id', { id: sessionId })
  .andWhere('session.isActive = :isActive', { isActive: true })
  .getOne();

const isValid = await bcrypt.compare(refreshToken, session.refreshToken);
```

**Performance Note**:
- Original implementation looped through all active sessions (O(n) bcrypt comparisons)
- Optimized to query specific session by ID (O(1) database query + single bcrypt)
- Session ID embedded in JWT refresh token payload for direct lookup

### 5. Token Revocation Hashing

**Algorithm**: SHA-256

**Why SHA-256 (not bcrypt)?**
- Fast lookup required (every API request)
- No need for slow hashing (tokens are high-entropy)
- Compact storage (64 hex characters)

**Implementation**:
```typescript
const tokenHash = crypto
  .createHash('sha256')
  .update(token)
  .digest('hex');

await revokedTokenRepository.save({
  tokenHash,
  expiresAt: tokenExpiry
});
```

### 6. Random Generation

**Use Cases**:
- Authorization codes
- Device codes
- User codes (device flow)
- MFA challenges
- Backup codes
- State parameters

**Implementation**:
```typescript
// High-entropy (cryptographically secure)
const code = crypto.randomBytes(32).toString('base64url');

// User-friendly codes (device flow)
const userCode = crypto.randomBytes(4)
  .toString('hex')
  .toUpperCase()
  .match(/.{1,4}/g)
  .join('-'); // Example: "ABCD-EFGH"
```

**Best Practices**:
- ✅ Always use `crypto.randomBytes()` (not `Math.random()`)
- ✅ Use sufficient entropy (minimum 128 bits / 16 bytes)
- ✅ Use base64url encoding for URL safety
- ❌ Never use `Math.random()` for security-sensitive values

---

## Authentication Security

### Password Policy

**Requirements**:
```typescript
{
  minLength: 8,
  maxLength: 128,
  requireLowercase: true,
  requireUppercase: true,
  requireNumbers: true,
  requireSpecialChars: true
}
```

**Implementation**:
```typescript
@IsString()
@MinLength(8)
@MaxLength(128)
@Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
password: string;
```

**Additional Protections**:
- Common password blacklist (10,000 most common)
- Password history (prevent reuse of last 5 passwords)
- Leaked password detection via HaveIBeenPwned API (future)

### Failed Login Protection

**Mechanism**:
1. Track failed attempts per user
2. Increment counter on invalid password
3. Lock account after 5 failed attempts
4. Lockout duration: 15 minutes
5. Reset counter on successful login

**Implementation**:
```typescript
if (user.failedLoginAttempts >= 5) {
  throw new UnauthorizedException('Account temporarily locked');
}

if (user.lockedUntil && user.lockedUntil > new Date()) {
  throw new UnauthorizedException(
    `Account locked until ${user.lockedUntil.toISOString()}`
  );
}
```

**Security Benefits**:
- Prevents brute force attacks
- Protects against credential stuffing
- Automatic unlock (no admin intervention)
- Security event logging

### Session Management

**Session Security**:
```typescript
{
  refreshToken: 'bcrypt_hashed', // Never plaintext
  expiresAt: Date, // 2 hours (security-hardened from 30 days)
  ipAddress: string, // For anomaly detection
  userAgent: string, // Device fingerprinting
  location: string, // Geographic tracking
  os: string, // Operating system
  deviceFingerprint: string, // SHA-256 hash of device characteristics
  browser: string, // Browser name and version
  device: string, // Device type/model
  isActive: boolean // Soft delete
}
```

**Security Features**:
1. **Token Rotation**: New refresh token on every refresh
2. **Device Binding**: IP and user agent tracking
3. **Geographic Anomaly Detection**: Alert on unusual locations
4. **Manual Termination**: User can revoke sessions
5. **Automatic Cleanup**: Expired sessions deleted

**Best Practices**:
- ✅ Short access token lifetime (15 minutes)
- ✅ Short refresh token lifetime (2 hours - security hardened)
- ✅ Rotate refresh token on use
- ✅ Invalidate sessions on password change
- ✅ Allow user to view and manage sessions
- ✅ Device fingerprinting for anomaly detection
- ✅ HTTP-only cookies for social login tokens

### Proactive Token Refresh (NextAuth-style)

**Implementation**: Frontend checks token expiry BEFORE making requests

**Security Benefits**:
```typescript
// Token Manager checks expiry proactively
async getAccessTokenSafe(): Promise<string | null> {
  const token = this.getAccessToken();

  // Refresh if token expires in < 5 minutes
  if (this.willExpireSoon(token, 300)) {
    await this.refreshTokens();
    return this.getAccessToken();
  }

  return token;
}
```

**Advantages**:
1. **No Failed Requests**: Token refreshed before expiry
2. **Better UX**: No 401 errors visible to users
3. **Race Condition Protection**: Single refresh for concurrent requests
4. **Hybrid Approach**: Proactive + reactive (401) fallback

**Security Considerations**:
- ⚠️ Frontend code is visible (tokens still validated server-side)
- ✅ Token refresh still requires valid refresh token
- ✅ Server validates session on every refresh
- ✅ Refresh token rotation prevents replay attacks
- ✅ Session ID binding prevents token theft

**Configuration**:
```typescript
const REFRESH_THRESHOLD_SECONDS = 5 * 60; // Refresh 5 min before expiry
```

**Comparison with Industry Standards**:
| Service | Proactive Refresh | Threshold | Background Timer |
|---------|-------------------|-----------|------------------|
| **Our App** | ✅ | 5 min | ❌ (on access) |
| NextAuth.js | ✅ | 5 min | ❌ (on navigation) |
| Auth0 SDK | ✅ | 60 sec | ❌ (on access) |
| Firebase | ✅ | 5 min | ✅ (scheduled) |

See [PROACTIVE_REFRESH.md](../apps/web/PROACTIVE_REFRESH.md) for implementation details.

### Role-Based Access Control (RBAC)

**User Roles**:
```typescript
enum UserRole {
  USER = 'user',           // Standard user
  ADMIN = 'admin',         // Administrator
  SUPER_ADMIN = 'super_admin' // Super administrator
}
```

**Implementation**:
```typescript
// Role decorator
@Roles(UserRole.SUPER_ADMIN)
@UseGuards(JwtAuthGuard, RolesGuard)
@Post('admin/migrate-totp-secrets')
async migrateTotpSecrets(@Req() req) {
  // Only super_admin can access
}
```

**Security Features**:
- **Decorator-based authorization**: Clean and declarative
- **Guard-based enforcement**: Automatic role checking
- **Hierarchical roles**: Super admin > Admin > User
- **Database-backed**: Role stored in users table
- **Audit logging**: All role-based actions logged

**Default Assignments**:
- New users: `USER` role
- Admin users: Manually promoted to `ADMIN`
- Super admin: Seeded or manually assigned

### Audit Logging

**Comprehensive Event Tracking**:
```typescript
enum AuditEventType {
  // Authentication
  LOGIN_SUCCESS, LOGIN_FAILED, LOGOUT, REGISTER,
  PASSWORD_CHANGE, PASSWORD_RESET_REQUEST,

  // MFA
  MFA_ENABLED, MFA_DISABLED, MFA_CHALLENGE_SUCCESS,
  BACKUP_CODES_GENERATED, BACKUP_CODE_USED,

  // Session
  SESSION_CREATED, SESSION_REVOKED, SUSPICIOUS_SESSION,

  // OAuth
  OAUTH_AUTHORIZATION, OAUTH_TOKEN_ISSUED, OAUTH_TOKEN_REVOKED,

  // Account
  ACCOUNT_LOCKED, ACCOUNT_UNLOCKED, ACCOUNT_DELETED,

  // Admin
  ADMIN_ACTION, SECURITY_SETTING_CHANGED,

  // Security
  RATE_LIMIT_EXCEEDED, INVALID_TOKEN, CSRF_DETECTED, XSS_ATTEMPT
}
```

**Audit Log Structure**:
```typescript
{
  eventType: string,
  userId: string,
  email: string,
  ipAddress: string,
  userAgent: string,
  details: Record<string, any>,
  severity: 'info' | 'warning' | 'error' | 'critical',
  success: boolean,
  timestamp: Date
}
```

**Storage**:
- Database: security_events table
- Console logs: For monitoring systems (ELK, Datadog)

**Security Benefits**:
- **Forensic analysis**: Track security incidents
- **Compliance**: GDPR, SOC 2 requirements
- **Anomaly detection**: Identify suspicious patterns
- **User transparency**: Users can view their security events

---

## OAuth 2.0 Security

### PKCE (Proof Key for Code Exchange)

**Purpose**: Prevent authorization code interception

**Flow**:
```typescript
// 1. Client generates random verifier
const codeVerifier = crypto.randomBytes(32).toString('base64url');

// 2. Client computes challenge
const codeChallenge = crypto
  .createHash('sha256')
  .update(codeVerifier)
  .digest('base64url');

// 3. Authorization request includes challenge
GET /oauth/authorize?
  code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&
  code_challenge_method=S256

// 4. Token request includes verifier
POST /oauth/token
{
  "code": "...",
  "code_verifier": "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
}

// 5. Server verifies: SHA256(verifier) === challenge
```

**Security Benefits**:
- Protects authorization code in transit
- No client secret needed (public clients)
- Recommended by OAuth 2.0 Security BCP (RFC 8252)

**Configuration**:
```typescript
{
  requirePkce: true, // ALWAYS REQUIRED for all public clients (OAuth 2.1)
  codeChallengeMethod: ['S256'], // Only S256 allowed (plain deprecated)
  codeLifetime: 60 // 60 seconds (RFC 9101 - security hardened from 10 minutes)
}
```

### Redirect URI Validation

**Three Validation Modes**:

#### 1. EXACT Mode (Most Secure)
```typescript
// Registered: https://app.example.com/callback
// Valid: https://app.example.com/callback
// Invalid: https://app.example.com/callback?foo=bar
```

#### 2. BASE_URL Mode (Recommended)
```typescript
// Registered: https://app.example.com/callback
// Valid: https://app.example.com/callback?state=123
// Invalid: https://app.example.com/other
```

#### 3. WILDCARD Mode (Multi-tenant)
```typescript
// Registered: https://*.example.com/callback
// Valid: https://tenant1.example.com/callback
// Valid: https://tenant2.example.com/callback
// Invalid: https://evil.com/callback
```

**Security Features**:
- HTTPS enforcement in production
- Port validation (flexible for development)
- Path validation
- Query parameter handling
- Subdomain wildcard support

**Implementation**:
```typescript
export enum RedirectUriValidationMode {
  EXACT = 'exact',
  BASE_URL = 'base_url',
  WILDCARD = 'wildcard'
}

async validateRedirectUri(
  redirectUri: string,
  registeredUris: string[],
  mode: RedirectUriValidationMode = RedirectUriValidationMode.BASE_URL
): Promise<boolean>
```

### State Parameter

**Purpose**: CSRF protection

**Recommended Usage**:
```typescript
// 1. Generate random state
const state = crypto.randomBytes(16).toString('base64url');

// 2. Store in session/localStorage
localStorage.setItem('oauth_state', state);

// 3. Include in authorization request
GET /oauth/authorize?state=random_state_value

// 4. Verify state in callback
const returnedState = new URLSearchParams(window.location.search).get('state');
if (returnedState !== localStorage.getItem('oauth_state')) {
  throw new Error('State mismatch - possible CSRF attack');
}
```

**Enhanced Usage (JSON Data)**:
```typescript
// Encode metadata in state
const state = generateOAuthState({
  returnUrl: '/dashboard',
  metadata: { campaign: 'summer2024' }
});

// Decode in callback
const { returnUrl, metadata } = parseOAuthState(state);
```

### Client Authentication

**Confidential Clients**:
```typescript
// Method 1: client_secret_post
POST /oauth/token
{
  "client_id": "...",
  "client_secret": "...",
  "grant_type": "..."
}

// Method 2: client_secret_basic
POST /oauth/token
Authorization: Basic base64(client_id:client_secret)
{
  "grant_type": "..."
}
```

**Client Secret Security**:
- Hashed with bcrypt (cost 12)
- Never logged or exposed in responses
- Rotatable via client management API
- Length requirement: 32+ characters

**Public Clients**:
- No client secret
- PKCE required
- Redirect URI validation critical

### Token Security

**Access Token**:
```typescript
{
  type: 'JWT',
  algorithm: 'PS256',
  lifetime: '15m',
  claims: {
    sub: 'user_id',
    client_id: 'client_id',
    scope: 'openid profile email',
    iat: timestamp,
    exp: timestamp,
    iss: 'center.api',
    aud: 'center.com',
    session_id: 'session_uuid'
  }
}
```

**Refresh Token**:
```typescript
{
  type: 'JWT' (opaque to client),
  lifetime: '2h', // Security-hardened from 30 days
  storage: 'bcrypt_hashed in database',
  binding: 'session_id',
  rotation: 'one-time-use'
}
```

**Token Revocation** (with Redis Caching):
- Immediate invalidation via revocation endpoint
- SHA-256 hash stored (not plaintext)
- **Redis cache for fast lookup** (avoids database query on every request)
- Checked on every JWT validation
- Automatic cleanup of expired entries
- TTL-based cache expiration

### Scope Management

**Principle of Least Privilege**:
```typescript
{
  defaultScopes: ['openid', 'profile'], // Granted by default
  allowedScopes: ['openid', 'profile', 'email', 'offline_access'],
  requestedScopes: ['openid', 'profile', 'email'], // User request
  grantedScopes: ['openid', 'profile'] // After user consent
}
```

**Scope Validation**:
1. Requested scopes must be subset of allowed scopes
2. Granted scopes stored with authorization code
3. Token endpoint returns only granted scopes
4. Resource servers validate scopes

---

## Multi-Factor Authentication

### TOTP Security

**Algorithm**: HOTP (RFC 4226) + Time (RFC 6238)

**Configuration**:
```typescript
{
  algorithm: 'sha1', // Standard (sha256/sha512 not widely supported)
  digits: 6,
  period: 30, // seconds
  window: 1 // ±1 period (30s tolerance)
}
```

**Security Measures**:

1. **Secret Encryption**:
   - AES-256-GCM encryption at rest
   - Separate IV per secret
   - Authentication tag stored
   - Decryption only during verification

2. **Rate Limiting**:
   - Max 5 attempts per 5 minutes
   - 15-minute lockout after exceeding limit
   - Per-user tracking

3. **Time Synchronization**:
   - ±1 period window (60s total)
   - NTP synchronization recommended
   - Clock skew handling

4. **QR Code Security**:
   - Generated on-demand (not stored)
   - HTTPS only for transmission
   - Short-lived display

### Backup Codes

**Generation**:
```typescript
// 10 codes, 64-bit entropy each
for (let i = 0; i < 10; i++) {
  const code = crypto.randomBytes(4)
    .toString('hex')
    .toUpperCase();

  const formatted = `${code.slice(0,4)}-${code.slice(4)}`;
  const hashed = await bcrypt.hash(formatted, 12);

  // Store hashed code
  await mfaMethodRepository.save({
    type: 'backup_code',
    secret: hashed,
    isActive: true
  });
}
```

**Security Features**:
- **High Entropy**: 64 bits per code
- **One-Time Use**: Deactivated after use
- **Hashed Storage**: bcrypt (cost 12)
- **Audit Trail**: Usage logged with IP/location
- **Low Count Warning**: Alert when ≤3 remaining
- **Batch Generation**: Old codes invalidated

**Best Practices**:
- ✅ Display once during generation
- ✅ Encourage user to store securely (password manager)
- ✅ Allow regeneration (invalidates old codes)
- ✅ Audit log all usage
- ❌ Don't email or SMS codes (insecure)

### MFA Enrollment Security

**Verification Required**:
```typescript
// Setup TOTP
POST /auth/mfa/setup-totp
  → Returns secret + QR code

// Enable TOTP (requires verification)
POST /auth/mfa/enable-totp
{
  "secret": "...",
  "code": "123456" // Must verify before enabling
}
```

**Security Benefits**:
- Prevents misconfiguration
- Ensures user has working TOTP app
- Generates backup codes automatically
- One TOTP method per user (replaces old)

### MFA Bypass Protection

**Password Required for Disable**:
```typescript
POST /auth/mfa/disable-all
{
  "password": "CurrentPassword123" // Password verification required
}
```

**Security Measures**:
- Password verification required
- Security event logged
- User notified via email
- Cannot be bypassed with MFA itself

---

## Rate Limiting & DDoS Protection

### Application-Level Rate Limiting

**Security-Hardened Configuration**:

**Global Limits**:
```typescript
{
  ttl: 60000,        // 1 minute (ms)
  limit: 100         // 100 requests per minute per IP (hardened from 1000)
}
```

**Endpoint-Specific Limits** (Security-Hardened):
```typescript
{
  '/auth/login':          { ttl: 60000,  limit: 5 },   // 5 attempts/min (brute force protection)
  '/auth/register':       { ttl: 300000, limit: 3 },   // 3 per 5 min
  '/auth/mfa/verify':     { ttl: 60000,  limit: 5 },   // 5 attempts/min (TOTP brute force)
  '/oauth/token':         { ttl: 60000,  limit: 10 },  // 10 req/min
  '/oauth/authorize':     { ttl: 60000,  limit: 10 },  // 10 req/min
  '/auth/password-reset': { ttl: 900000, limit: 3 }    // 3 per 15 min
}
```

**Storage**:
- Redis (distributed, persistent across instances)
- In-memory fallback (development)

**Response Headers**:
```http
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 999
X-RateLimit-Reset: 1737380400
Retry-After: 60
```

### MFA-Specific Rate Limiting

**Purpose**: Prevent brute force of TOTP/backup codes

**Configuration**:
```typescript
{
  maxAttempts: 5,
  windowSeconds: 300, // 5 minutes
  lockoutSeconds: 900 // 15 minutes
}
```

**Key Format**:
```typescript
const key = `rate_limit:${userId}:${action}:${timestamp}`;
// Example: rate_limit:uuid:totp:1737380400
```

**Implementation**:
```typescript
// Increment counter
const attempts = await redis.incr(key);

// Set expiration on first attempt
if (attempts === 1) {
  await redis.expire(key, windowSeconds);
}

// Check limit
if (attempts > maxAttempts) {
  throw new TooManyRequestsException({
    message: 'Too many attempts',
    retryAfter: lockoutSeconds
  });
}
```

### DDoS Mitigation

**Application Layer** (L7):
- Rate limiting per IP
- Rate limiting per user (authenticated)
- Rate limiting per client (OAuth)
- Slow down on rate limit (exponential backoff)

**Network Layer** (L3/L4) - External:
- Cloudflare / AWS WAF
- Rate limiting by IP
- Geographic blocking
- Challenge (CAPTCHA) for suspicious traffic

### Recommendations

**Production Setup**:
1. **Redis Cluster**: For distributed rate limiting
2. **CDN/WAF**: Cloudflare, AWS Shield
3. **Load Balancer**: IP-based rate limiting
4. **Monitoring**: Alert on rate limit spikes

---

## Session Security

### Session Token Management

**Access Token Binding**:
```typescript
{
  payload: {
    sub: 'user_id',
    session_id: 'session_uuid' // Binds token to session
  }
}
```

**Benefits**:
- Session tracking across token refreshes
- Detect current session in UI
- Terminate specific session
- Audit trail per session

### Device Fingerprinting

**Enhanced Device Tracking**:

**Collected Data**:
```typescript
{
  ipAddress: '203.0.113.42',
  userAgent: 'Mozilla/5.0...',
  os: 'macOS 14',
  browser: 'Chrome 120',
  device: 'Desktop',
  location: 'Bangkok, TH',
  deviceFingerprint: 'SHA-256 hash of device characteristics'
}
```

**Fingerprint Generation**:
```typescript
// Server-side fingerprint using ua-parser-js
const fingerprint = {
  userAgent,
  browser: `${result.browser.name} ${result.browser.version}`,
  os: `${result.os.name} ${result.os.version}`,
  device: result.device.model || result.device.type,
  platform: result.cpu.architecture,
  ipPartial: ipAddress.split('.').slice(0, 3).join('.'), // First 3 octets
};

const hash = crypto.createHash('sha256')
  .update(JSON.stringify(fingerprint))
  .digest('hex');
```

**Security Use Cases**:

1. **Anomaly Detection**:
   - Alert on login from new device
   - Alert on geographic impossibility
   - Block suspicious locations
   - Detect device fingerprint changes

2. **User Visibility**:
   - List active sessions with device info
   - Show "Current device" badge
   - Manual session termination
   - Device comparison (similarity score)

3. **Forensics**:
   - Track stolen credentials
   - Investigate security incidents
   - Compliance reporting
   - Session hijacking detection

**Similarity Detection**:
- Compare fingerprints across sessions
- Alert if similarity < 50% (suspicious change)
- Track OS and browser changes (high risk indicators)

### Session Termination

**Manual Termination**:
```typescript
// Terminate specific session
DELETE /auth/sessions/:sessionId

// Terminate all other sessions (keep current)
POST /auth/sessions/terminate-others
```

**Automatic Termination**:
- Logout (user action)
- Password change (all sessions)
- Account deletion (all sessions)
- Token expiration (30 days)
- MFA disable (security measure)

### Security Best Practices

✅ **Do**:
- Short access token lifetime (15 min)
- Rotate refresh tokens on use
- Track device fingerprints
- Alert on suspicious activity
- Allow manual session termination
- Audit all session events

❌ **Don't**:
- Store tokens in localStorage (XSS risk)
- Use long-lived access tokens
- Ignore geographic anomalies
- Allow unlimited concurrent sessions
- Log full tokens (privacy risk)

---

## Data Protection

### Encryption at Rest

**Database**:
- PostgreSQL transparent data encryption (TDE)
- Encrypted backups
- Encrypted volumes (AWS EBS, Azure Disk)

**Application-Level Encryption**:
- TOTP secrets: AES-256-GCM
- Backup codes: bcrypt hashed
- Passwords: bcrypt hashed
- Refresh tokens: bcrypt hashed

### Encryption in Transit

**TLS Configuration**:
```nginx
ssl_protocols TLSv1.2 TLSv1.3;
ssl_ciphers 'ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384';
ssl_prefer_server_ciphers on;
ssl_session_cache shared:SSL:10m;
ssl_session_timeout 10m;
ssl_stapling on;
ssl_stapling_verify on;
```

**Certificate Management**:
- Let's Encrypt for automatic renewal
- Certificate transparency logging
- HSTS header: `Strict-Transport-Security: max-age=31536000; includeSubDomains`

### Sensitive Data Handling

**PII (Personally Identifiable Information)**:
- Email: Stored plaintext (needed for login)
- Name: Stored plaintext (user profile)
- IP Address: Stored for security (rotated after 90 days)
- Location: Derived from IP (not precise address)

**Sensitive Fields**:
```typescript
@Column({ select: false }) // Never selected by default
password: string;

@Column({ select: false })
refreshToken: string;

@Column({ select: false })
secret: string; // TOTP secret (encrypted)
```

**Data Minimization**:
- Collect only necessary data
- Delete expired sessions (90 days)
- Delete expired codes (1 hour)
- Anonymize logs after 30 days

### GDPR Compliance

**User Rights**:
1. **Right to Access**: Export user data
2. **Right to Erasure**: Delete account (soft delete)
3. **Right to Portability**: Export in JSON format
4. **Right to be Informed**: Privacy policy, data usage

**Implementation**:
```typescript
// Export user data
GET /auth/profile/export
  → Returns JSON with all user data

// Delete account
DELETE /auth/profile
  → Soft delete (anonymize PII, keep audit trail)
```

---

## Secure Development Practices

### Input Validation

**DTO Validation**:
```typescript
export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
}
```

**Sanitization**:
- Trim whitespace
- Lowercase email
- Remove control characters
- Escape HTML (if rendered)

### SQL Injection Prevention

**TypeORM Parameterized Queries**:
```typescript
// ✅ Safe (parameterized)
await userRepository.findOne({ where: { email } });

// ✅ Safe (query builder)
await userRepository
  .createQueryBuilder('user')
  .where('user.email = :email', { email })
  .getOne();

// ❌ Dangerous (raw query without parameters)
await userRepository.query(`SELECT * FROM users WHERE email = '${email}'`);
```

### XSS Prevention

**Content Security Policy**:
```http
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'
```

**Output Encoding**:
- Escape HTML entities
- Use `textContent` instead of `innerHTML`
- Validate JSON responses

### CSRF Protection

**OAuth State Parameter**:
- Random per request
- Verified in callback
- Stored in session/localStorage

**CORS Configuration**:
```typescript
{
  origin: process.env.FRONTEND_URL,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}
```

### Dependency Security

**Automated Scanning**:
```bash
# Audit dependencies
pnpm audit

# Fix vulnerabilities
pnpm audit --fix

# Check for outdated packages
pnpm outdated
```

**Best Practices**:
- ✅ Use lock files (pnpm-lock.yaml)
- ✅ Regularly update dependencies
- ✅ Review security advisories
- ✅ Pin versions in production
- ❌ Don't use wildcards (* or ^) in production

### Secrets Management

**Environment Variables**:
```bash
# .env (never commit)
JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n..."
TOTP_ENCRYPTION_KEY="64_hex_characters_here"
DATABASE_PASSWORD="strong_random_password"
```

**Best Practices**:
- ✅ Use `.env.example` template
- ✅ Different secrets per environment
- ✅ Rotate secrets regularly (90 days)
- ✅ Use secret management service (AWS Secrets Manager, Vault)
- ❌ Never commit `.env` to git
- ❌ Never log secrets
- ❌ Never expose secrets in error messages

---

## Incident Response

### Detection

**Monitoring Alerts**:
1. Failed login spike (>100/min)
2. Rate limit violations (>1000/min)
3. Geographic anomaly (impossible travel)
4. Multiple account lockouts
5. High error rate (>5%)
6. Database connectivity issues
7. Unusual API usage patterns

### Response Procedures

**Severity Levels**:

#### 1. Critical (P0) - Active Attack
- **Examples**: Mass data breach, DDoS attack
- **Response Time**: Immediate (< 5 minutes)
- **Actions**:
  1. Enable maintenance mode
  2. Block malicious IPs
  3. Rotate compromised credentials
  4. Notify security team
  5. Document incident

#### 2. High (P1) - Security Vulnerability
- **Examples**: XSS vulnerability, SQL injection
- **Response Time**: < 1 hour
- **Actions**:
  1. Assess impact
  2. Deploy hotfix
  3. Monitor for exploitation
  4. Notify affected users

#### 3. Medium (P2) - Suspicious Activity
- **Examples**: Unusual login patterns, failed MFA attempts
- **Response Time**: < 4 hours
- **Actions**:
  1. Investigate logs
  2. Contact user if needed
  3. Increase monitoring

#### 4. Low (P3) - Minor Issue
- **Examples**: Single failed login, rate limit hit
- **Response Time**: < 24 hours
- **Actions**:
  1. Log for analysis
  2. Review in weekly security meeting

### Post-Incident

**Incident Report Template**:
```markdown
# Security Incident Report

## Summary
- Date/Time:
- Severity:
- Impact:
- Resolution Status:

## Timeline
- [Timestamp] Event occurred
- [Timestamp] Detected
- [Timestamp] Response initiated
- [Timestamp] Resolved

## Root Cause
- What happened:
- Why it happened:
- How it was detected:

## Impact Assessment
- Users affected:
- Data exposed:
- Service downtime:

## Response Actions
- Immediate actions:
- Preventive measures:
- Lessons learned:

## Follow-up
- [ ] Update security documentation
- [ ] Improve monitoring/alerts
- [ ] Train team on new procedures
- [ ] Review similar systems
```

---

## Security Checklist

### Development

- ✅ Input validation on all endpoints
- ✅ Output encoding/escaping
- ✅ Parameterized database queries
- ✅ Secrets in environment variables
- ✅ Error messages don't leak info
- ✅ Dependency vulnerability scanning
- ✅ Code review for security issues
- ✅ Unit tests for security features

### Authentication & Authorization

- ✅ Password complexity requirements (8+ chars, uppercase, lowercase, number, special char)
- ✅ Password hashing (bcrypt cost 12)
- ✅ Failed login rate limiting (5 attempts/min)
- ✅ Account lockout after 5 attempts (15 min)
- ✅ JWT with RSA signing (PS256, not symmetric secrets)
- ✅ Token expiration enforced (15m access, 2h refresh)
- ✅ Token revocation supported (Redis cached)
- ✅ MFA for sensitive operations
- ✅ Session binding with device fingerprints
- ✅ RBAC with roles and guards
- ✅ Comprehensive audit logging
- ✅ HTTP-only cookies for social login

### OAuth 2.0

- ✅ PKCE required for ALL public clients (OAuth 2.1)
- ✅ Redirect URI validation (strict)
- ✅ State parameter for CSRF protection (XSS sanitization)
- ✅ Short-lived authorization codes (60 seconds - RFC 9101)
- ✅ Client secret hashing (bcrypt cost 12)
- ✅ Scope validation
- ✅ Token introspection
- ✅ Token revocation endpoint (Redis cached)
- ✅ Cryptographically secure random generation (crypto.randomBytes)

### Data Protection

- ✅ TLS/HTTPS enforced
- ✅ HSTS header configured
- ✅ Sensitive data encrypted at rest
- ✅ Database backups encrypted
- ✅ PII handling compliant (GDPR)
- ✅ Audit logging enabled
- ✅ Log rotation configured
- ✅ Secure session management

### Infrastructure

- ✅ Firewall rules configured
- ✅ Rate limiting enabled
- ✅ DDoS protection (WAF)
- ✅ Monitoring and alerting
- ✅ Intrusion detection
- ✅ Regular security updates
- ✅ Backup and recovery tested
- ✅ Incident response plan

### Compliance

- ✅ OAuth 2.0 RFC compliance
- ✅ OpenID Connect support
- ✅ GDPR compliance
- ✅ Security event logging
- ✅ Privacy policy published
- ✅ Terms of service
- ✅ Data retention policy
- ✅ Security documentation

---

## Security Contact

For security vulnerabilities or incidents:

- **Email**: security@your-domain.com
- **Response Time**: < 24 hours
- **PGP Key**: https://your-domain.com/.well-known/pgp-key.txt

**Responsible Disclosure**:
1. Report vulnerability privately
2. Allow 90 days for fix
3. Coordinate public disclosure
4. Recognition in security hall of fame

---

## References

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [OWASP API Security Top 10](https://owasp.org/www-project-api-security/)
- [OAuth 2.0 Security Best Current Practice](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-security-topics)
- [NIST Digital Identity Guidelines](https://pages.nist.gov/800-63-3/)
- [CWE Top 25](https://cwe.mitre.org/top25/)
- [SANS Top 25](https://www.sans.org/top25-software-errors/)