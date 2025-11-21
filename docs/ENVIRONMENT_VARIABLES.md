# Environment Variables Configuration

Complete guide to environment variables configuration for Center OAuth 2.0 monorepo.

## Table of Contents

1. [Monorepo Structure](#monorepo-structure)
2. [apps/api - Backend API Server](#appsapi---backend-api-server)
3. [apps/web - Frontend UI](#appsweb---frontend-ui)
4. [apps/client - OAuth Client Test App](#appsclient---oauth-client-test-app)
5. [Best Practices](#best-practices)
6. [Production Deployment](#production-deployment)

---

## Monorepo Structure

```
center-oauth-2.0/
├── apps/
│   ├── api/              # NestJS Backend (Port 3001)
│   │   └── .env          # Backend configuration
│   ├── web/              # Next.js Frontend (Port 3000)
│   │   └── .env.local    # Frontend configuration
│   └── client/           # OAuth Client Demo (Port 4000)
│       └── .env.local    # Client configuration
```

### Port Assignment

| Port | Application | Purpose |
|------|-------------|---------|
| **3000** | apps/web | Frontend UI for OAuth login/profile pages |
| **3001** | apps/api | Backend API (OAuth server, authentication) |
| **4000** | apps/client | OAuth client test application |
| **5432** | PostgreSQL | Database server |
| **6379** | Redis | Cache and session store |

---

## apps/api - Backend API Server

**File Location**: `apps/api/.env`

### Required Variables

```env
# ======================
# Environment Configuration
# ======================
NODE_ENV=development
PORT=3001

# ======================
# Database Configuration
# ======================
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=center_oauth

# ======================
# Redis Configuration
# ======================
REDIS_ENABLED=true
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_DB=0
# REDIS_PASSWORD=

# ======================
# JWT Configuration
# ======================
# Note: System uses RSA keypair (PS256) for JWT signing, NOT symmetric secret
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=2h
JWT_ALG=PS256
JWT_ISS=center.api
JWT_AUD=center.com

# Generate keypair with:
# openssl genpkey -algorithm RSA -out private.pem -pkeyopt rsa_keygen_bits:2048
# openssl rsa -in private.pem -pubout -out public.pem
JWT_PRIVATE_KEY_PEM="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
JWT_PUBLIC_KEY_PEM="-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"

# Optional JWKS exposure
JWKS_ROUTE_ENABLED=true
JWKS_KID_CURRENT=key-1

# ======================
# OAuth Configuration
# ======================
OAUTH_ISSUER=http://localhost:3001

# ======================
# Email Configuration
# ======================
EMAIL_FROM=noreply@center.com
EMAIL_SERVICE=smtp
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_USERNAME=testuser
SMTP_PASSWORD=testpass

# ======================
# Social Login Configuration
# ======================
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

FACEBOOK_APP_ID=your-facebook-app-id
FACEBOOK_APP_SECRET=your-facebook-app-secret

APPLE_CLIENT_ID=com.example.app
APPLE_TEAM_ID=your-team-id
APPLE_KEY_ID=your-key-id
APPLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"

# ======================
# Security Configuration
# ======================
BCRYPT_ROUNDS=12
MAX_LOGIN_ATTEMPTS=5
LOCKOUT_TIME=900000

# ======================
# Rate Limiting (Security-hardened)
# ======================
THROTTLE_TTL=60000                              # Default TTL: 1 minute
THROTTLE_DEFAULT_LIMIT=100                      # General endpoints: 100 req/min
THROTTLE_LOGIN_LIMIT=5                          # Login: 5 attempts/min
THROTTLE_REGISTER_LIMIT=3                       # Register: 3 attempts per 5 min
THROTTLE_MFA_LIMIT=5                            # MFA: 5 attempts/min

# ======================
# CORS Configuration
# ======================
CORS_ORIGIN=http://localhost:3000,http://localhost:4000
FRONTEND_URL=http://localhost:3000

# ======================
# Session Configuration
# ======================
SESSION_MAX_AGE=7200000                         # 2 hours (security-hardened)

# ======================
# MFA Configuration
# ======================
MFA_ISSUER_NAME=Center OAuth
MFA_BACKUP_CODES_COUNT=10

# 🔐 TOTP Secret Encryption (AES-256-GCM)
# Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
TOTP_ENCRYPTION_KEY=your-64-character-hex-key

# ======================
# SMS Configuration (Twilio)
# ======================
TWILIO_ACCOUNT_SID=your-twilio-account-sid
TWILIO_AUTH_TOKEN=your-twilio-auth-token
TWILIO_PHONE_NUMBER=+1234567890
```

### Security Notes

1. **System uses RSA asymmetric keypair (PS256)** - JWT signing with JWT_PRIVATE_KEY_PEM and JWT_PUBLIC_KEY_PEM
2. **Never commit real credentials** - Use `.env` file (gitignored)
3. **Rotate keys regularly** - Especially in production
4. **Use strong TOTP_ENCRYPTION_KEY** - 64 hex characters (32 bytes)

---

## apps/web - Frontend UI

**File Location**: `apps/web/.env.local`

### Required Variables

```env
# ======================
# Application URLs
# ======================
NEXT_PUBLIC_API_URL=http://localhost:3001
FRONTEND_URL=http://localhost:3000

# ======================
# Development Settings
# ======================
NODE_ENV=development
```

### What's NOT Needed (Handled by API Server)

❌ **Database Configuration** - API server handles all database connections
❌ **JWT Configuration** - API server handles JWT signing/verification
❌ **Social Login Credentials** - API server handles OAuth providers
❌ **Email/SMS Configuration** - API server handles notifications
❌ **Redis Configuration** - API server handles caching
❌ **Security Settings** - API server handles rate limiting, encryption

### Why So Simple?

The frontend is a **stateless client** that only makes HTTP requests to the API server. All business logic, authentication, and data management happens in the backend.

```typescript
// Frontend only needs to know where the API is
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

// All requests go through the API
fetch(`${API_BASE_URL}/auth/login`, { ... });
```

---

## apps/client - OAuth Client Test App

**File Location**: `apps/client/.env.local`

### Required Variables

```env
# OAuth Server URL (API server, not frontend)
API_BASE_URL=http://localhost:3001

# OAuth Client Configuration
CLIENT_ID=demo-server-client
CLIENT_SECRET=demo-secret-123
REDIRECT_URI=http://localhost:4000/auth/callback

# Application Settings
NEXT_PUBLIC_APP_NAME=OAuth Client Test
NEXT_PUBLIC_APP_URL=http://localhost:4000

# Development Settings
NODE_ENV=development
```

### Important Notes

1. **API_BASE_URL should be 3001** (NestJS API), not 3000 (Frontend UI)
2. **CLIENT_ID/SECRET** must match OAuth client registered in database
3. **REDIRECT_URI** must be whitelisted in OAuth client configuration

---

## Best Practices

### 1. Environment-Specific Configurations

```bash
# Development
apps/api/.env
apps/web/.env.local
apps/client/.env.local

# Production
apps/api/.env.production
apps/web/.env.production.local
apps/client/.env.production.local
```

### 2. Never Commit Secrets

```gitignore
# .gitignore
.env
.env.local
.env.production
.env.production.local
*.pem
*.p8
```

### 3. Use Environment Variable Validation

```typescript
// apps/api/src/config/env.validation.ts
export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test'),
  PORT: Joi.number().default(3001),
  // ... validate all required variables
});
```

### 4. Separate Public vs Private Variables

**Public** (Next.js `NEXT_PUBLIC_*`):
- Can be exposed to browser
- Used in client-side code
- Example: `NEXT_PUBLIC_API_URL`

**Private** (No prefix):
- Server-side only
- Never exposed to browser
- Example: `POSTGRES_PASSWORD`

### 5. Use Default Values

```typescript
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
```

---

## Production Deployment

### 1. Backend (apps/api)

```env
NODE_ENV=production
PORT=3001

# Use production database
POSTGRES_HOST=prod-db.example.com
POSTGRES_PASSWORD=strong-random-password

# Use production Redis
REDIS_HOST=prod-redis.example.com
REDIS_PASSWORD=strong-redis-password

# Use HTTPS URLs
OAUTH_ISSUER=https://auth.example.com
FRONTEND_URL=https://app.example.com
CORS_ORIGIN=https://app.example.com,https://client.example.com

# Rotate JWT keys
JWT_PRIVATE_KEY_PEM="production-private-key"
JWT_PUBLIC_KEY_PEM="production-public-key"

# Real email service
SMTP_HOST=smtp.sendgrid.net
SMTP_USER=apikey
SMTP_PASS=your-sendgrid-api-key

# Real SMS service
TWILIO_ACCOUNT_SID=real-account-sid
TWILIO_AUTH_TOKEN=real-auth-token
```

### 2. Frontend (apps/web)

```env
NODE_ENV=production
NEXT_PUBLIC_API_URL=https://auth.example.com
FRONTEND_URL=https://app.example.com
```

### 3. Security Checklist

- [ ] Rotate all JWT keys
- [ ] Use strong database passwords (32+ characters)
- [ ] Enable SSL/TLS for all connections
- [ ] Set secure CORS origins
- [ ] Use production email/SMS services
- [ ] Enable Redis password authentication
- [ ] Set `NODE_ENV=production`
- [ ] Use HTTPS URLs everywhere
- [ ] Backup TOTP encryption key securely
- [ ] Set up monitoring and alerts

---

## Troubleshooting

### Issue: Frontend can't connect to API

**Check**:
1. `NEXT_PUBLIC_API_URL` is correct in `apps/web/.env.local`
2. API server is running on port 3001
3. CORS is configured to allow frontend URL

```bash
# Test API connection
curl http://localhost:3001/health
```

### Issue: OAuth client authentication fails

**Check**:
1. `CLIENT_ID` and `CLIENT_SECRET` match database
2. `REDIRECT_URI` is whitelisted in OAuth client config
3. API_BASE_URL points to port 3001 (not 3000)

```sql
-- Check OAuth client in database
SELECT client_id, redirect_uris FROM oauth_clients WHERE client_id = 'demo-server-client';
```

### Issue: Social login not working

**Check**:
1. Social login credentials in `apps/api/.env`
2. Redirect URIs configured in provider console
3. Google/Facebook/Apple developer accounts setup

### Issue: Environment variables not loading

**Next.js**:
- Use `NEXT_PUBLIC_*` prefix for client-side variables
- Restart dev server after changing `.env.local`

**NestJS**:
- Check `@nestjs/config` is properly configured
- Verify `ConfigModule.forRoot()` in `AppModule`

---

## Reference

### Environment Variable Naming Conventions

| Prefix | Visibility | Example |
|--------|-----------|---------|
| `NEXT_PUBLIC_*` | Client-side (browser) | `NEXT_PUBLIC_API_URL` |
| No prefix | Server-side only | `DATABASE_PASSWORD` |
| `*_SECRET` | Sensitive credentials | `CLIENT_SECRET`, `GOOGLE_CLIENT_SECRET` |
| `*_KEY` | Encryption keys | `TOTP_ENCRYPTION_KEY`, `JWT_PRIVATE_KEY_PEM` |

### Recommended Tools

- **dotenv-cli**: Load env files in commands
- **cross-env**: Cross-platform env variables
- **env-cmd**: Run commands with env files

```bash
# Example usage
pnpm add -D dotenv-cli
dotenv -e .env.production -- pnpm build
```

---

## Summary

### Key Takeaways

1. **apps/api** - Full configuration (database, JWT, email, etc.)
2. **apps/web** - Minimal configuration (only API URL)
3. **apps/client** - OAuth client configuration only
4. **Never hardcode URLs** - Always use environment variables
5. **Separate dev/prod configs** - Use different env files
6. **Validate on startup** - Fail fast if config is invalid

### Quick Start

```bash
# 1. Copy example files
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.local.example apps/web/.env.local
cp apps/client/.env.local.example apps/client/.env.local

# 2. Update values
# Edit each .env file with your configuration

# 3. Start services
docker-compose up -d              # PostgreSQL + Redis
pnpm --filter api dev             # Backend API
pnpm --filter web dev             # Frontend UI
pnpm --filter client dev          # OAuth client
```

---

**Last Updated**: 2025-09-30
**Version**: 1.0.0