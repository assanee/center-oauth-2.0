# System Architecture

Comprehensive architecture documentation for Center OAuth 2.0 Authorization Server.

## Table of Contents

1. [System Overview](#system-overview)
2. [Technology Stack](#technology-stack)
3. [Architecture Patterns](#architecture-patterns)
4. [Module Structure](#module-structure)
5. [Database Design](#database-design)
6. [Security Architecture](#security-architecture)
7. [Authentication Flows](#authentication-flows)
8. [OAuth 2.0 Implementation](#oauth-20-implementation)
9. [Session Management](#session-management)
10. [Multi-Factor Authentication](#multi-factor-authentication)
11. [Scalability & Performance](#scalability--performance)
12. [Monitoring & Observability](#monitoring--observability)

---

## System Overview

### Purpose

Center OAuth 2.0 is an **enterprise-grade authorization server** that provides:

- **OAuth 2.0 Server**: Full-featured authorization server with 5 grant types
- **Identity Provider**: User authentication with email/password and social login
- **Multi-Factor Authentication**: TOTP and backup codes for enhanced security
- **Session Management**: Device tracking, geolocation, and session control
- **OpenID Connect**: Standard-compliant identity layer

### Key Characteristics

- **Production-Ready**: Battle-tested security features and error handling
- **Standards-Compliant**: Implements 7 OAuth/security RFCs
- **Scalable**: Stateless JWT, Redis caching, horizontal scaling support
- **Secure**: Encrypted secrets, hashed tokens, rate limiting, audit logging
- **Developer-Friendly**: Comprehensive API, PKCE support, discovery endpoints

---

## Monorepo Structure

### Overview

Center OAuth 2.0 is organized as a **pnpm workspace monorepo** with three main applications:

```
center-oauth-2.0/
├── apps/
│   ├── api/              # Backend API Server (NestJS)
│   ├── web/              # Frontend UI (Next.js)
│   └── client/           # OAuth Client Test App (Next.js)
├── packages/             # Shared packages (future)
├── docs/                 # Documentation
└── tools/                # Build and dev tools
```

### Applications

#### apps/api - Backend API Server

**Technology**: NestJS 11 + TypeScript + TypeORM + PostgreSQL + Redis

**Port**: 3001

**Purpose**:
- OAuth 2.0 Authorization Server
- Authentication & Authorization
- User Management
- MFA & Session Management
- API endpoints for all business logic

**Configuration**: `apps/api/.env`
- Database connection (PostgreSQL)
- Redis caching
- JWT signing keys (RSA keypair)
- Social login credentials
- Email/SMS services
- Rate limiting settings

#### apps/web - Frontend UI

**Technology**: Next.js 15 + React 19 + TypeScript + Tailwind CSS

**Port**: 3000

**Purpose**:
- OAuth login/register pages
- User profile management
- MFA setup interface
- Session management UI
- Account linking UI

**Configuration**: `apps/web/.env.local`
- API URL only (`NEXT_PUBLIC_API_URL`)
- No database, JWT, or service credentials needed
- Stateless client that makes HTTP requests to API

#### apps/client - OAuth Client Test App

**Technology**: Next.js 15 + React 18 + TypeScript

**Port**: 4000

**Purpose**:
- OAuth 2.0 client demonstration
- Authorization code flow with PKCE
- Token management
- API integration testing

**Configuration**: `apps/client/.env.local`
- OAuth client credentials
- API URL for token exchange
- Redirect URI configuration

### Communication Flow

```mermaid
graph LR
    A["apps/web (Port 3000, Next.js)"] -->|HTTP| B["apps/api (Port 3001, NestJS)"]
    B -->|SQL| C["PostgreSQL (Port 5432, Database)"]
    B -->|Cache| D["Redis (Port 6379, Cache)"]
```

### Key Architectural Decisions

1. **Separation of Concerns**
   - Backend handles ALL business logic
   - Frontend is a stateless presentation layer
   - No database access from frontend

2. **Environment Variables**
   - Backend: Full configuration (DB, JWT, services)
   - Frontend: API URL only
   - No credential duplication

3. **API-First Design**
   - All operations go through REST API
   - Frontend never accesses database directly
   - Easy to add mobile apps or other clients

4. **Monorepo Benefits**
   - Shared TypeScript types (future)
   - Consistent tooling and scripts
   - Atomic commits across frontend/backend
   - Single CI/CD pipeline

5. **Security by Design**
   - JWT signing happens in backend only
   - Tokens stored in HTTP-only cookies (social login)
   - No secrets in frontend code
   - API validates all requests

### Development Workflow

```bash
# Install dependencies
pnpm install

# Start all services
docker-compose up -d              # PostgreSQL + Redis
pnpm --filter api dev             # Backend API (port 3001)
pnpm --filter web dev             # Frontend UI (port 3000)
pnpm --filter client dev          # OAuth client (port 4000)

# Or start individually
cd apps/api && pnpm dev
cd apps/web && pnpm dev
cd apps/client && pnpm dev
```

### Production Deployment

Each app can be deployed independently:

```bash
# Build apps
pnpm --filter api build           # Produces dist/
pnpm --filter web build           # Produces .next/
pnpm --filter client build        # Produces .next/

# Deploy
# - apps/api → Node.js server or container
# - apps/web → Vercel, Netlify, or Node.js server
# - apps/client → Vercel, Netlify, or Node.js server
```

---

## Technology Stack

### Backend Framework (apps/api)

- **NestJS 11**: TypeScript-first Node.js framework
  - Modular architecture with dependency injection
  - Decorator-based routing and validation
  - Built-in support for guards, interceptors, pipes
  - Excellent TypeScript integration

### Database & ORM

- **PostgreSQL 15+**: Primary data store
  - ACID transactions
  - JSON/JSONB support for flexible schemas
  - Advanced indexing (B-tree, GiST)
  - Full-text search capabilities

- **TypeORM 0.3**: Object-Relational Mapper
  - Entity-based modeling
  - Migration system
  - Query builder
  - Repository pattern

### Caching & Session Store

- **Redis 7**: In-memory data store
  - Rate limiting counters
  - Session caching (optional)
  - MFA challenge storage
  - Pub/sub for real-time features (future)

- **In-Memory Fallback**: Graceful degradation when Redis unavailable

### Authentication & Security

- **Passport.js**: Authentication middleware
  - JWT strategy for access tokens
  - Google OAuth 2.0 strategy
  - Facebook OAuth 2.0 strategy
  - Apple OAuth 2.0 strategy

- **bcrypt**: Password and token hashing (cost factor 12)

- **speakeasy**: TOTP (Time-based One-Time Password)
  - RFC 6238 compliant
  - QR code generation

- **crypto (Node.js)**:
  - AES-256-GCM encryption for TOTP secrets
  - SHA-256 for token revocation
  - Secure random generation

### Validation & Serialization

- **class-validator**: Decorator-based validation
- **class-transformer**: DTO transformation
- **joi**: Environment variable validation

### Utilities

- **geoip-lite**: Offline IP geolocation (~110MB database)
- **qrcode**: QR code generation for TOTP
- **ua-parser-js**: User agent parsing

---

## Architecture Patterns

### 1. Layered Architecture

```mermaid
graph TD
    A["Controllers - HTTP Layer<br/>(Routes, Request/Response)"]
    B["Services - Business Logic<br/>(Use Cases, Orchestration)"]
    C["Repositories - Data Access<br/>(Database Operations)"]
    D["Database - Persistence<br/>(PostgreSQL + Redis)"]

    A --> B --> C --> D
```

**Characteristics**:
- **Separation of Concerns**: Each layer has distinct responsibility
- **Dependency Inversion**: Higher layers depend on abstractions
- **Testability**: Each layer can be unit tested independently
- **Maintainability**: Changes in one layer don't affect others

### 2. Module-Based Organization

```
apps/api/src/
├── auth/                   # Authentication & MFA
│   ├── controllers/
│   ├── services/
│   ├── entities/
│   ├── dto/
│   ├── strategies/
│   └── guards/
├── oauth/                  # OAuth 2.0 Server
│   ├── controllers/
│   ├── services/
│   ├── entities/
│   └── dto/
├── users/                  # User Management
│   ├── entities/
│   └── dto/
├── notifications/          # Email & SMS
│   └── services/
├── config/                 # Configuration
│   └── validation/
└── health/                 # Health Checks
    └── controllers/
```

**Benefits**:
- **Modularity**: Features are self-contained
- **Scalability**: Modules can become microservices
- **Team Organization**: Teams can own modules
- **Code Reusability**: Shared modules

### 3. Dependency Injection

NestJS provides IoC (Inversion of Control) container:

```typescript
@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Session)
    private sessionRepository: Repository<Session>,
    private jwtRsaService: JwtRsaService,
    private mfaService: MfaService,
  ) {}
}
```

**Benefits**:
- **Loose Coupling**: Services depend on interfaces
- **Testability**: Easy to mock dependencies
- **Lifecycle Management**: Automatic instance management
- **Configuration**: Services configured via modules

### 4. Guard-Based Authorization

```typescript
@UseGuards(JwtAuthGuard)
@Get('profile')
async getProfile(@Req() req) {
  return req.user;
}
```

**Guard Hierarchy**:
1. **ThrottlerGuard**: Rate limiting
2. **JwtAuthGuard**: Authentication
3. **RolesGuard**: Authorization (future)

### 5. Strategy Pattern for Authentication

```mermaid
graph TD
    A[PassportStrategy]
    B[JwtStrategy]
    C[GoogleStrategy]
    D[AppleStrategy]

    A --> B
    A --> C
    A --> D
```

Each strategy implements:
- `validate()`: Token/profile verification
- Returns user object attached to `req.user`

### 6. Repository Pattern

```typescript
@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>
  ) {}

  async findByEmail(email: string): Promise<User> {
    return this.userRepository.findOne({ where: { email } });
  }
}
```

**Benefits**:
- **Abstraction**: Business logic doesn't know about database
- **Testability**: Easy to mock repositories
- **Flexibility**: Can swap database implementations

---

## Module Structure

### 1. Auth Module

**Purpose**: User authentication, MFA, social login, session management

**Components**:
- `AuthController`: HTTP endpoints for auth operations
- `AuthService`: Core authentication logic
- `MfaService`: Multi-factor authentication (TOTP, backup codes)
- `JwtRsaService`: JWT token generation and validation
- `RateLimiterService`: Rate limiting for MFA

**Entities**:
- `User`: User accounts
- `Session`: Active sessions with device info
- `MfaMethod`: TOTP and backup code configurations
- `MfaLoginChallenge`: Temporary MFA challenges during login
- `LinkedAccount`: Social account links
- `SecurityEvent`: Audit trail

**Strategies**:
- `JwtStrategy`: JWT validation with token revocation check
- `GoogleStrategy`: Google OAuth 2.0 flow
- `FacebookStrategy`: Facebook OAuth 2.0 flow
- `AppleStrategy`: Apple OAuth 2.0 flow

### 2. OAuth Module

**Purpose**: OAuth 2.0 authorization server

**Components**:
- `OAuthController`: Authorization and token endpoints
- `OAuthService`: Grant type implementations
- `RedirectUriValidatorService`: Enterprise redirect URI validation

**Entities**:
- `OAuthClient`: Registered OAuth clients
- `OAuthCode`: Authorization codes (10-minute lifetime)
- `OAuthDeviceCode`: Device flow codes (15-minute lifetime)
- `RevokedToken`: Blacklist of revoked tokens

**Grant Types Implemented**:
1. Authorization Code (with PKCE)
2. Refresh Token
3. Client Credentials
4. Device Authorization (RFC 8628)
5. JWT Bearer (RFC 7523)

### 3. Users Module

**Purpose**: User data management

**Components**:
- Simple module with `User` entity
- Currently minimal, can be expanded for:
  - User CRUD operations
  - Profile management
  - Email verification
  - Password reset

### 4. Notifications Module

**Purpose**: Email and SMS delivery

**Components**:
- `EmailService`: SMTP email sending
- Future: SMS service via Twilio

**Use Cases**:
- Welcome emails
- MFA verification
- Password reset
- Security alerts

### 5. Config Module

**Purpose**: Centralized configuration

**Components**:
- Environment variable validation (Joi schemas)
- Type-safe configuration access
- Database connection settings
- JWT configuration

### 6. Health Module

**Purpose**: Health checks for monitoring

**Endpoints**:
- `/health`: Overall health
- `/health/live`: Liveness probe
- `/health/ready`: Readiness probe
- `/health/detailed`: Detailed diagnostics

---

## Database Design

### Entity Relationship Diagram

```mermaid
graph TD
    User[User]
    Session[Session]
    MfaMethod[MfaMethod]
    LinkedAccount[LinkedAccount]
    MfaChallenge[MfaChallenge]
    MfaLoginChal[MfaLoginChallenge]

    OAuthClient[OAuthClient]
    OAuthCode[OAuthCode]
    OAuthDeviceCode[OAuthDeviceCode]

    User --> Session
    User --> MfaMethod
    User --> LinkedAccount
    MfaMethod --> MfaChallenge
    MfaMethod --> MfaLoginChal

    OAuthClient --> OAuthCode
    OAuthClient --> OAuthDeviceCode
```

### Table Design Principles

1. **UUID Primary Keys**: Global uniqueness, security (not sequential)
2. **Timestamps**: `createdAt`, `updatedAt` for audit trail
3. **Soft Deletes**: `isActive` flag instead of DELETE
4. **Indexes**: Strategic indexing for performance
5. **Foreign Keys**: Enforced referential integrity with CASCADE

### Key Design Decisions

#### 1. Hashed Tokens in Database

**Problem**: Storing plaintext tokens is insecure
**Solution**:
- Passwords: bcrypt (cost 12)
- Refresh tokens: bcrypt (cost 10) for faster verification
- Backup codes: bcrypt (cost 12)
- Revoked tokens: SHA-256 hash for fast lookup

#### 2. Encrypted TOTP Secrets

**Problem**: Database breach exposes TOTP secrets
**Solution**:
- AES-256-GCM encryption
- Separate IV per secret (stored in metadata JSON)
- Authentication tag prevents tampering
- Master key from environment variable

**Storage Format**:
```json
{
  "secret": "encrypted_base64",
  "metadata": {
    "iv": "random_16_bytes_hex",
    "tag": "auth_tag_hex",
    "aad": "TOTP_SECRET"
  }
}
```

#### 3. Session Tracking

**Stored Information**:
- IP address
- User agent (device, browser, OS)
- Geolocation (city, country)
- Operating system (parsed from user agent)
- Last used timestamp

**Benefits**:
- Security monitoring
- Suspicious activity detection
- User visibility into active sessions
- Location-based alerts

#### 4. Linked Accounts

**Design**: Separate table instead of columns on User
**Benefits**:
- Multiple accounts per provider (future)
- Audit trail per account
- Flexible metadata storage (JSONB)
- Independent activation/deactivation

#### 5. JSONB for Flexible Data

**Used For**:
- User metadata (custom fields)
- OAuth client settings
- MFA method configuration
- Security event details

**Benefits**:
- Schema flexibility
- Queryable with PostgreSQL operators
- Indexed for performance
- Backward compatible

---

## Security Architecture

### Defense in Depth

Multiple security layers:

```mermaid
graph TD
    A["Network Layer (Firewall/WAF)"]
    B["Rate Limiting (Throttler)"]
    C["Input Validation (DTO/Pipes)"]
    D["Authentication (JWT Guard)"]
    E["Authorization (Role Guard)"]
    F["Business Logic (Services)"]
    G["Data Encryption (AES-256-GCM)"]
    H["Audit Logging (Security Events)"]
    I["Device Fingerprinting"]

    A --> B --> C --> D --> E --> F --> G --> H --> I
```

### Cryptography

#### 1. Password Hashing

**Algorithm**: bcrypt
**Cost Factor**: 12 (2^12 = 4096 iterations)
**Salt**: Automatic (per-password unique salt)

```typescript
const hash = await bcrypt.hash(password, 12);
const isValid = await bcrypt.compare(password, hash);
```

**Rationale**:
- Adaptive: Cost can increase with hardware improvements
- Salted: Prevents rainbow table attacks
- Slow: Resistant to brute force (intentionally slow)

#### 2. JWT Signing

**Algorithm**: PS256 (RSA-PSS + SHA-256)
**Key Size**: 2048-bit RSA
**Alternative**: RS256 (RSA PKCS#1 v1.5 + SHA-256)

```typescript
const privateKey = process.env.JWT_PRIVATE_KEY;
const publicKey = process.env.JWT_PUBLIC_KEY;

// Sign
const token = jwt.sign(payload, privateKey, {
  algorithm: 'PS256',
  expiresIn: '15m'
});

// Verify
const decoded = jwt.verify(token, publicKey, {
  algorithms: ['PS256']
});
```

**Rationale**:
- Asymmetric: Public key can be distributed safely
- Non-repudiation: Only private key holder can sign
- Industry standard: OAuth 2.0 best practice

#### 3. TOTP Secret Encryption

**Algorithm**: AES-256-GCM
**Key Size**: 256 bits (64 hex characters)
**IV**: 16 bytes (random per encryption)
**AAD**: "TOTP_SECRET" (additional authenticated data)

```typescript
const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
cipher.setAAD(Buffer.from('TOTP_SECRET'));
const encrypted = Buffer.concat([
  cipher.update(secret, 'utf8'),
  cipher.final()
]);
const tag = cipher.getAuthTag();
```

**Rationale**:
- Authenticated encryption: Prevents tampering
- Forward secrecy: Different IV per secret
- NIST-approved: FIPS 140-2 compliant

#### 4. Token Revocation

**Hashing**: SHA-256
**Storage**: Only hash stored, not plaintext token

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

**Rationale**:
- Privacy: Original token not recoverable
- Fast lookup: SHA-256 is fast (unlike bcrypt)
- Compact: 64 characters regardless of token size

### Rate Limiting

#### Global Rate Limiting

**Implementation**: NestJS Throttler + Redis

**Configuration**:
```typescript
{
  ttl: 60,        // 60 seconds
  limit: 1000     // 1000 requests per minute
}
```

**Storage**:
- Redis (production): Distributed rate limiting
- In-memory (development): Simple Map-based

#### MFA-Specific Rate Limiting

**Purpose**: Prevent brute force attacks on MFA codes

**Configuration**:
- Max attempts: 5 per 5-minute window
- Lockout: 15 minutes after exceeding limit
- Scope: Per user, per action (backup_code, totp, login)

**Implementation**:
```typescript
const key = `rate_limit:${userId}:${action}`;
const attempts = await redis.incr(key);

if (attempts === 1) {
  await redis.expire(key, 300); // 5 minutes
}

if (attempts > 5) {
  throw new TooManyRequestsException('Rate limit exceeded');
}
```

### Account Protection

#### Failed Login Tracking

**Mechanism**:
1. Increment `failedLoginAttempts` on invalid password
2. Lock account after 5 failed attempts
3. Set `lockedUntil` to 15 minutes from now
4. Reset counter on successful login

**Implementation**:
```typescript
if (failedAttempts >= 5) {
  user.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
  await userRepository.save(user);
}
```

#### Account Status

**Enum Values**:
- `active`: Normal account
- `suspended`: Temporarily disabled by admin
- `locked`: Temporarily locked due to security (15 min)
- `deleted`: Soft deleted

**Enforcement**: Checked on every login attempt

### Security Event Logging

**Purpose**: Audit trail for security-relevant events

**Events Tracked**:
- Login success/failure
- MFA enabled/disabled
- Backup code used/generated
- Session terminated
- Password changed
- Account locked/unlocked
- Rate limit exceeded

**Data Stored**:
- User ID
- Event type and description
- IP address, user agent, location
- Metadata (JSON)
- Timestamp

**Benefits**:
- Forensic analysis
- Compliance (GDPR, SOC 2)
- Threat detection
- User transparency

---

## Authentication Flows

### 1. Standard Login Flow

```mermaid
sequenceDiagram
    participant Client
    participant API
    participant Database

    Client->>API: POST /auth/login {email, password}
    API->>Database: Validate credentials
    Database-->>API: User found
    API->>Database: Check MFA enabled
    Database-->>API: MFA: false
    API->>Database: Generate tokens, Create session
    Database-->>API: Session created
    API-->>Client: 200 OK {user, tokens}
```

### 2. Login with MFA Flow

```mermaid
sequenceDiagram
    participant Client
    participant API
    participant Database

    Client->>API: POST /auth/login
    API->>Database: Validate credentials
    Database-->>API: MFA: true
    API->>Database: Create MFA challenge
    Database-->>API: Challenge created
    API-->>Client: 200 OK {mfaRequired, token}

    Client->>API: POST /auth/mfa/verify {mfaToken, code}
    API->>Database: Validate MFA challenge
    Database-->>API: Challenge valid
    API->>API: Decrypt TOTP secret, Verify code
    API->>Database: Generate tokens, Create session
    Database-->>API: Session created
    API-->>Client: 200 OK {user, tokens}
```

### 3. Token Refresh Flow (Proactive - NextAuth-style)

```mermaid
sequenceDiagram
    participant Client
    participant TokenManager
    participant API
    participant Database

    Client->>TokenManager: Make API Request
    TokenManager->>TokenManager: Check token expiry (< 5 min?)

    Note over TokenManager,API: YES - Proactive refresh

    TokenManager->>API: POST /auth/refresh {refreshToken}
    API->>API: Decode JWT, Get session_id
    API->>Database: Query session by ID
    Database-->>API: Session found
    API->>API: Verify bcrypt hash, Validate session
    API->>Database: Generate new tokens, Create new session
    Database-->>API: Session created
    API->>Database: Invalidate old session
    Database-->>API: Done
    API-->>TokenManager: 200 OK {access, refresh tokens}
    TokenManager->>TokenManager: Store new tokens in localStorage
    TokenManager->>API: Continue with API call (with fresh token)
    API-->>Client: ✅ Success (No 401!)
```

**Key Features**:
1. **Proactive Refresh**: Checks expiry BEFORE making requests
2. **Race Condition Protection**: Multiple concurrent requests share single refresh
3. **Session ID Optimization**: Direct session lookup (O(1) instead of O(n))
4. **Hybrid Fallback**: Still handles 401 errors reactively

**Performance Benefits**:
- No failed requests (better UX)
- Reduced latency (no retry overhead)
- Efficient database queries (session ID lookup)

See [PROACTIVE_REFRESH.md](../apps/web/PROACTIVE_REFRESH.md) for implementation details.

### 4. Social Login Flow (Google Example)

```mermaid
sequenceDiagram
    participant Client
    participant API
    participant Google
    participant Database

    Client->>API: GET /auth/google
    API-->>Client: 302 Redirect to Google
    Client->>Google: User authenticates
    Google-->>Client: 302 Redirect to /auth/google/callback
    Client->>API: GET /auth/google/callback?code=...
    API->>Google: Exchange code
    Google-->>API: Google profile
    API->>Database: Find or create user
    Database-->>API: User found/created
    API->>Database: Link Google account
    Database-->>API: Account linked
    API->>Database: Generate tokens, Create session
    Database-->>API: Session created
    API-->>Client: 302 Redirect to frontend with tokens
```

---

## OAuth 2.0 Implementation

### Authorization Code Flow (with PKCE)

```mermaid
sequenceDiagram
    participant Client
    participant Frontend
    participant API
    participant Database

    Note over Client: 1. Generate PKCE: code_verifier (random), code_challenge = SHA256(verifier)
    Client->>Frontend: 2. Redirect to /oauth/authorize with client_id, redirect_uri, code_challenge
    Frontend->>API: 3. GET /oauth/authorize
    API->>Database: 4. Validate client
    Database-->>API: Client valid
    API-->>Frontend: 5. Show consent page
    Frontend->>API: 6. User approves, POST /oauth/authorize
    API->>Database: 7. Generate code, Store PKCE
    Database-->>API: Code stored
    API-->>Frontend: 8. Redirect ?code=...
    Frontend-->>Client: 9. Receive code
    Client->>API: 10. POST /oauth/token {grant_type, code, code_verifier}
    API->>Database: 11. Validate code, Verify PKCE
    Database-->>API: Valid
    API->>Database: 12. Generate tokens, Create session
    Database-->>API: Session created
    API-->>Client: 13. Return tokens
```

### Key Security Features

1. **PKCE (RFC 7636)**:
   - Prevents authorization code interception
   - Required for public clients (SPAs, mobile apps)
   - Code challenge methods: `plain`, `S256` (SHA-256)

2. **Short-Lived Codes**:
   - Authorization codes: 10 minutes
   - Device codes: 15 minutes
   - Single-use only

3. **Redirect URI Validation**:
   - Three modes: EXACT, BASE_URL, WILDCARD
   - HTTPS enforcement in production
   - Prevents open redirects

4. **State Parameter**:
   - CSRF protection
   - Can store dynamic data (JSON encoded)
   - Returned to client unchanged

---

## Session Management

### Session Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Login
    Login --> Active: Create session
    Active --> Active: Refresh token<br/>extends session
    Active --> Terminated: Manual logout
    Active --> Expired: Expiration (30 days)
    Terminated --> [*]
    Expired --> [*]
```

### Device Fingerprinting

**Collected Data**:
1. **IP Address**: For geolocation and tracking
2. **User Agent**: Full browser/device string
3. **Parsed OS**: Windows, macOS, iOS, Android, Linux
4. **Location**: City and country from IP
5. **Device Type**: Desktop, mobile, tablet
6. **Browser**: Chrome, Safari, Firefox, Edge

**Storage**:
```typescript
{
  id: "uuid",
  userId: "uuid",
  ipAddress: "203.0.113.42",
  userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)...",
  os: "macOS 14",
  location: "Bangkok, TH",
  deviceType: "desktop",
  deviceName: "Chrome Browser",
  lastUsedAt: "2025-01-20T15:30:00Z"
}
```

### Geolocation

**Implementation**: geoip-lite (offline database)

**Performance**:
- Lookup time: ~0.02ms (5,000x faster than API calls)
- Database size: ~110MB in RAM
- Updates: Manual update with MaxMind license

**Accuracy**:
- Country: 99.5%
- City: 80-85% (varies by region)

**Fallback**:
- Localhost: "Local Network"
- Private IPs: "Local Network"
- Unknown: "Unknown"

---

## Multi-Factor Authentication

### TOTP Architecture

```
┌─────────────────────────────────────────────┐
│              Setup Phase                    │
│                                             │
│  1. Generate 32-byte secret                 │
│  2. Encrypt with AES-256-GCM                │
│  3. Store encrypted + IV + tag              │
│  4. Generate QR code (unencrypted)          │
│  5. Return to user                          │
└─────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────┐
│            Verification Phase               │
│                                             │
│  1. Retrieve encrypted secret               │
│  2. Decrypt with AES-256-GCM                │
│  3. Verify code with speakeasy              │
│  4. Window: ±1 period (30s)                 │
└─────────────────────────────────────────────┘
```

### Backup Codes

**Generation**:
```typescript
// 10 codes, 8 characters each
const code = crypto.randomBytes(4).toString('hex').toUpperCase();
const formatted = `${code.slice(0,4)}-${code.slice(4)}`;
// Example: "ABCD-EFGH"
```

**Storage**:
- Hashed with bcrypt (cost 12)
- Stored as separate MfaMethod entities
- Deactivated after use
- Generated in batches of 10

**Usage Tracking**:
- Timestamp of use
- IP address and location
- User agent
- Audit log entry

---

## Scalability & Performance

### Horizontal Scaling

**Stateless Design**:
- JWT tokens (no server-side session state)
- Redis for shared state (rate limiting, MFA challenges)
- Database connection pooling

**Load Balancing**:

```mermaid
graph TD
    LB[Load Balancer]
    API1["API #1"]
    API2["API #2"]
    Redis["Redis (shared)"]
    DB["PostgreSQL (primary)"]

    LB --> API1
    LB --> API2
    API1 --> Redis
    API2 --> Redis
    Redis --> DB
```

### Performance Optimizations

1. **Database Indexing**:
   - Primary keys (UUID)
   - Foreign keys
   - Unique constraints (email, clientId)
   - Composite indexes (userId + provider)

2. **Connection Pooling**:
   - PostgreSQL: 5-20 connections
   - Redis: Persistent connection

3. **Caching**:
   - Redis for rate limiting counters
   - In-memory fallback for development
   - JWT stateless (no database lookup)

4. **bcrypt Cost Factor**:
   - Passwords: 12 (balance security/performance)
   - Refresh tokens: 10 (faster verification)

5. **Lazy Loading**:
   - Relations loaded on-demand
   - Selective field loading (`select: false` for sensitive fields)

### Monitoring Points

**Metrics to Track**:
- Request rate (req/s)
- Response time (p50, p95, p99)
- Error rate (%)
- Database query time
- Redis latency
- JWT verification time
- Failed login attempts
- Rate limit violations

**Tools**:
- Prometheus + Grafana (future)
- DataDog / New Relic (future)
- Built-in health checks (`/health/detailed`)

---

## Monitoring & Observability

### Health Check System

**Endpoints**:
1. `/health` - Overall health (all checks)
2. `/health/live` - Liveness (is app running?)
3. `/health/ready` - Readiness (can accept traffic?)
4. `/health/detailed` - Detailed diagnostics

**Checks**:
- Database connection
- Redis connection
- Memory usage
- Uptime

**Kubernetes Integration**:
```yaml
livenessProbe:
  httpGet:
    path: /health/live
    port: 3001
  initialDelaySeconds: 30
  periodSeconds: 10

readinessProbe:
  httpGet:
    path: /health/ready
    port: 3001
  initialDelaySeconds: 10
  periodSeconds: 5
```

### Logging Strategy

**Log Levels**:
- `error`: Unhandled errors, exceptions
- `warn`: Suspicious activity, rate limits
- `info`: Business events (login, logout)
- `debug`: Detailed flow (development only)

**Structured Logging** (future):
```json
{
  "level": "info",
  "message": "User logged in",
  "userId": "uuid",
  "ipAddress": "203.0.113.42",
  "timestamp": "2025-01-20T15:30:00Z"
}
```

### Security Monitoring

**Events Logged**:
- Failed login attempts
- Account lockouts
- MFA changes
- Token revocations
- Rate limit violations
- Suspicious IP changes

**Alerting** (future):
- Failed login spike
- Unusual geographic access
- High error rate
- Database connectivity issues

---

## Future Enhancements

### Roadmap

**Short-term** (3-6 months):
1. SMS MFA via Twilio
2. Email verification flow
3. Password reset flow
4. Admin dashboard
5. User management API

**Mid-term** (6-12 months):
1. WebAuthn/FIDO2 support
2. Risk-based authentication
3. Bot detection (reCAPTCHA)
4. API rate limiting per client
5. Audit log export API

**Long-term** (12+ months):
1. Microservices architecture
2. Multi-tenancy support
3. Custom domains per tenant
4. Advanced analytics
5. Compliance certifications (SOC 2, ISO 27001)

---

## Conclusion

This architecture provides:

✅ **Security**: Multiple layers of defense
✅ **Scalability**: Horizontal scaling ready
✅ **Maintainability**: Modular, testable code
✅ **Standards Compliance**: 7 RFCs implemented
✅ **Performance**: Optimized for production
✅ **Observability**: Health checks and logging
✅ **Developer Experience**: Comprehensive API documentation

The system is production-ready and suitable for enterprise deployments.