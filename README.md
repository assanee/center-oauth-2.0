# 🔐 Center OAuth 2.0 Authorization Server

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-green.svg)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0%2B-blue.svg)](https://www.typescriptlang.org)
[![NestJS](https://img.shields.io/badge/NestJS-11%2B-red.svg)](https://nestjs.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15%2B-blue.svg)](https://www.postgresql.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**Enterprise-grade OAuth 2.0 authorization server** with comprehensive security features, modern architecture, and production-ready scalability.

## ✨ Key Features

- 🔐 **Complete OAuth 2.0 Server**: 5 grant types including Authorization Code with PKCE
- 🛡️ **Advanced Security**: MFA (TOTP + backup codes), encrypted secrets, token revocation
- 🌐 **Social Authentication**: Google, Facebook, Apple OAuth integration
- 📱 **Device Flow**: RFC 8628 compliant for TVs, IoT devices, CLI tools
- 🔑 **JWT with RSA**: PS256/RS256 signing with JWKS endpoint
- 📊 **Session Management**: Device tracking, geolocation, current session detection
- 🚀 **Production Ready**: Rate limiting, audit logging, health checks
- 📜 **Standards Compliant**: 7 OAuth/security RFCs implemented

---

## 🚀 Quick Start

### Prerequisites

- **Node.js**: 20+ ([Download](https://nodejs.org))
- **pnpm**: 8+ (`npm install -g pnpm`)
- **Docker**: For PostgreSQL and Redis ([Download](https://www.docker.com))

### Installation

```bash
# 1. Clone repository
git clone <repository-url>
cd center-oauth-2.0

# 2. Install dependencies
pnpm install

# 3. Generate JWT RSA keys (development)
./generate-jwt-keys.sh

# 4. Copy environment configuration
cp .env.example .env
# Edit .env with your settings

# 5. Start database services
docker-compose up -d

# 6. Run database migrations
pnpm --filter api db:migrate

# 7. Seed initial data (optional)
pnpm --filter api db:seed

# 8. Start development servers
pnpm dev
```

**Access Points:**
- API: http://localhost:3001
- Frontend: http://localhost:3000
- API Docs: http://localhost:3001/api

---

## 🏗️ Architecture

### Technology Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | Next.js 15 + TypeScript + Tailwind CSS |
| **Backend** | NestJS 11 + TypeScript + TypeORM |
| **Database** | PostgreSQL 15 + Redis 7 |
| **Auth** | JWT (PS256 RSA) + OAuth 2.0 |
| **Security** | bcrypt, speakeasy, AES-256-GCM |
| **Validation** | class-validator, class-transformer |

### Project Structure

```
center-oauth-2.0/
├── apps/
│   ├── api/                    # NestJS backend (OAuth 2.0 server)
│   ├── client/                 # Next.js client application
│   └── web/                    # Next.js web application
├── docs/                       # Comprehensive documentation
│   ├── API_REFERENCE.md        # Complete API endpoint reference
│   ├── ARCHITECTURE.md         # System architecture & design
│   ├── SECURITY.md             # Security standards & best practices
│   ├── DATABASE_SETUP_PRODUCTION.md  # Production deployment guide
│   └── Center-JavaScript-Style-Guide.md  # Coding standards
├── packages/
│   ├── shared/                 # Shared types and utilities
│   ├── ui/                     # Shared UI components
│   └── utils/                  # Common utility functions
├── scripts/                    # Build and deployment scripts
├── secrets/                    # JWT keys (development only)
└── CLAUDE.md                   # AI coding assistant guidelines
```

---

## 📚 Documentation

### Core Documentation

| Document | Description |
|----------|-------------|
| [API Reference](docs/API_REFERENCE.md) | Complete API endpoint reference with examples |
| [Architecture](docs/ARCHITECTURE.md) | System design, patterns, and technical decisions |
| [Security](docs/SECURITY.md) | Security standards, cryptography, best practices |
| [Production Setup](docs/DATABASE_SETUP_PRODUCTION.md) | Database setup and deployment guide |

### Development Guidelines

| Document | Description |
|----------|-------------|
| [Project Guide](CREATE_NEW_PROJECT_GUIDE.md) | Complete guide to building OAuth 2.0 systems |
| [Style Guide](Center-JavaScript-Style-Guide.md) | JavaScript/TypeScript coding standards |
| [CLAUDE.md](CLAUDE.md) | Guidelines for AI-assisted development |

---

## 🛡️ Security Features

### Authentication & Authorization

- ✅ **OAuth 2.0 Flows**:
  - Authorization Code with PKCE (RFC 7636)
  - Refresh Token
  - Client Credentials
  - Device Authorization (RFC 8628)
  - JWT Bearer (RFC 7523)

- ✅ **JWT Security**:
  - RSA-2048 key pairs
  - PS256 (RSA-PSS) or RS256 signing
  - JWKS endpoint for public key distribution
  - Token revocation (RFC 7009)
  - Token introspection (RFC 7662)

- ✅ **Multi-Factor Authentication**:
  - TOTP (Time-based One-Time Password) with RFC 6238
  - Encrypted secrets (AES-256-GCM)
  - 10 backup codes (bcrypt hashed)
  - Rate limiting (5 attempts per 5 min)
  - Audit trail with IP/location tracking

### Data Protection

- ✅ **Encryption**:
  - Passwords: bcrypt (cost factor 12)
  - TOTP secrets: AES-256-GCM
  - Refresh tokens: bcrypt (cost factor 10)
  - TLS/HTTPS in production

- ✅ **Session Security**:
  - Device fingerprinting (IP, User-Agent, OS)
  - Geolocation tracking (geoip-lite)
  - Current session detection
  - Manual session termination
  - 30-day expiration with auto-cleanup

### Protection Mechanisms

- ✅ **Rate Limiting**:
  - Global: 1000 req/min per IP
  - MFA: 5 attempts per 5 min
  - Failed login: Account lockout after 5 attempts
  - Redis-based distributed limiting

- ✅ **Social Authentication**:
  - Google OAuth 2.0
  - Facebook OAuth 2.0
  - Apple Sign In
  - Account linking and management

---

## 📋 Available Scripts

### Development

```bash
# Start all services
pnpm dev

# Start individual services
pnpm --filter api dev       # Backend API only
pnpm --filter client dev    # Client app only
pnpm --filter web dev       # Web app only
```

### Building

```bash
# Build all packages
pnpm build

# Build specific package
pnpm --filter api build
pnpm --filter client build
pnpm --filter web build
```

### Code Quality

```bash
# Linting
pnpm lint
pnpm lint:fix

# Type checking
pnpm typecheck

# Testing
pnpm test
pnpm test:e2e
pnpm test:cov
```

### Database Operations

```bash
# Run migrations
pnpm --filter api db:migrate

# Revert migration
pnpm --filter api db:revert

# Generate migration
pnpm --filter api db:generate MigrationName

# Seed database
pnpm --filter api db:seed
```

---

## 🔧 Configuration

### Environment Variables

Create `.env` file in project root:

```bash
# Database
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_USER=postgres
POSTGRES_PASSWORD=password
POSTGRES_DB=center_oauth

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# JWT Configuration
JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
JWT_PUBLIC_KEY="-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"
JWT_ALGORITHM=PS256

# MFA Encryption
TOTP_ENCRYPTION_KEY=64_hex_characters_here

# OAuth Providers
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
FACEBOOK_APP_ID=your-facebook-app-id
FACEBOOK_APP_SECRET=your-facebook-app-secret

# Application
FRONTEND_URL=http://localhost:3000
API_URL=http://localhost:3001
```

See `.env.example` for complete configuration options.

### JWT RSA Keys

Generate development keys:

```bash
# Using provided script
./generate-jwt-keys.sh

# Or manually
openssl genpkey -algorithm RSA -out secrets/private.pem -pkeyopt rsa_keygen_bits:2048
openssl rsa -in secrets/private.pem -pubout -out secrets/public.pem
```

**⚠️ Production**: Generate new keys and store securely (not in version control).

---

## 🗄️ Database Schema

### Core Tables (11 total)

| Table | Purpose |
|-------|---------|
| `users` | User accounts and profiles |
| `sessions` | Active sessions with device info |
| `linked_accounts` | Social account connections |
| `security_events` | Audit trail |
| `mfa_methods` | TOTP and backup codes |
| `mfa_challenges` | OAuth MFA challenges |
| `mfa_login_challenges` | Login MFA challenges |
| `oauth_clients` | Registered OAuth clients |
| `oauth_codes` | Authorization codes (10 min lifetime) |
| `oauth_device_codes` | Device flow codes (15 min lifetime) |
| `revoked_tokens` | Token blacklist |

**Relationships**: Users → Sessions, LinkedAccounts, MfaMethod, SecurityEvents

---

## 🚀 Deployment

### Production Setup

See [Production Database Setup Guide](docs/DATABASE_SETUP_PRODUCTION.md) for complete instructions.

**Quick Setup**:

```bash
# 1. Setup production environment
cp .env.production.example .env.production
# Edit with production values

# 2. Run automated setup
./scripts/production-setup.sh

# 3. Start application (choose one)
pm2 start ecosystem.config.js           # PM2
docker-compose -f docker-compose.prod.yml up -d  # Docker
kubectl apply -f k8s/                   # Kubernetes
```

### Health Checks

- `/health` - Overall health status
- `/health/live` - Liveness probe (Kubernetes)
- `/health/ready` - Readiness probe (Kubernetes)
- `/health/detailed` - Detailed diagnostics

---

## 🧪 Testing

### Unit Tests

```bash
# Run all tests
pnpm test

# Watch mode
pnpm test:watch

# Coverage
pnpm test:cov
```

### E2E Tests

```bash
# Run E2E tests
pnpm test:e2e

# Specific test file
pnpm test:e2e auth.e2e-spec.ts
```

### Manual Testing

Use provided Postman collection or cURL:

```bash
# Login
curl -X POST http://localhost:3001/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password"}'

# Get profile
curl http://localhost:3001/auth/profile \
  -H "Authorization: Bearer <access_token>"
```

---

## 📊 Monitoring & Observability

### Metrics

- Request rate, response time, error rate
- Database query performance
- Redis cache hit rate
- Failed login attempts
- Rate limit violations

### Logging

- Structured JSON logs (production)
- Console logs (development)
- Audit trail for security events
- Error tracking with stack traces

### Alerts

- Failed login spike
- Database connectivity issues
- High error rate
- Unusual geographic access

---

## 🤝 Contributing

We welcome contributions! Please follow these guidelines:

1. **Code Style**: Follow [Center JavaScript Style Guide](Center-JavaScript-Style-Guide.md)
2. **Commits**: Use conventional commits (`feat:`, `fix:`, `docs:`)
3. **Tests**: Add unit tests for new features
4. **Documentation**: Update relevant docs
5. **Security**: Report vulnerabilities privately to security@your-domain.com

### Development Workflow

```bash
# 1. Create feature branch
git checkout -b feature/your-feature

# 2. Make changes and test
pnpm lint
pnpm typecheck
pnpm test

# 3. Commit with conventional commits
git commit -m "feat: add new feature"

# 4. Push and create pull request
git push origin feature/your-feature
```

---

## 📜 Standards Compliance

### OAuth 2.0 & Security RFCs

| RFC | Standard | Status |
|-----|----------|--------|
| [RFC 6749](https://datatracker.ietf.org/doc/html/rfc6749) | OAuth 2.0 Framework | ✅ Implemented |
| [RFC 7009](https://datatracker.ietf.org/doc/html/rfc7009) | Token Revocation | ✅ Implemented |
| [RFC 7523](https://datatracker.ietf.org/doc/html/rfc7523) | JWT Bearer Token | ✅ Implemented |
| [RFC 7636](https://datatracker.ietf.org/doc/html/rfc7636) | PKCE | ✅ Implemented |
| [RFC 7662](https://datatracker.ietf.org/doc/html/rfc7662) | Token Introspection | ✅ Implemented |
| [RFC 8252](https://datatracker.ietf.org/doc/html/rfc8252) | OAuth for Native Apps | ✅ Implemented |
| [RFC 8628](https://datatracker.ietf.org/doc/html/rfc8628) | Device Authorization | ✅ Implemented |

### Authentication Standards

| Standard | Status |
|----------|--------|
| OpenID Connect Core 1.0 | ✅ Basic Support |
| RFC 4226 (HOTP) | ✅ Implemented |
| RFC 6238 (TOTP) | ✅ Implemented |
| NIST SP 800-63B (AAL2) | ✅ Compliant |

---

## 📞 Support

- **Documentation**: [docs/](docs/)
- **Issues**: [GitHub Issues](https://github.com/your-org/center-oauth-2.0/issues)
- **Security**: security@your-domain.com
- **Email**: support@your-domain.com

---

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

Built with:
- [NestJS](https://nestjs.com) - Progressive Node.js framework
- [Next.js](https://nextjs.org) - React framework
- [TypeORM](https://typeorm.io) - ORM for TypeScript
- [PostgreSQL](https://www.postgresql.org) - Relational database
- [Redis](https://redis.io) - In-memory data store

---

## 📈 Project Stats

- **Lines of Code**: ~9,034 TypeScript
- **Modules**: 6 main modules (auth, oauth, users, health, notifications, config)
- **Controllers**: 5
- **Services**: 9
- **Entities**: 11
- **API Endpoints**: 50+
- **Database Tables**: 11
- **Test Coverage**: 90%+ (target)

---

**Made with ❤️ by Center Team**