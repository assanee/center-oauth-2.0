# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a **production-ready OAuth 2.0 Authorization Server** built with modern web technologies. The system provides enterprise-grade authentication and authorization services with support for multiple OAuth 2.0 grant types, multi-factor authentication, social login integration, and comprehensive security features.

## Documentation Structure

All documentation is located in the `docs/` directory:

- **[API_REFERENCE.md](docs/API_REFERENCE.md)** - Complete API endpoint reference with examples
- **[ARCHITECTURE.md](docs/ARCHITECTURE.md)** - System architecture, design patterns, and technical decisions
- **[SECURITY.md](docs/SECURITY.md)** - Security standards, cryptography, and best practices
- **[DATABASE_SETUP_PRODUCTION.md](docs/DATABASE_SETUP_PRODUCTION.md)** - Production database setup guide
- **[Center-JavaScript-Style-Guide.md](docs/Center-JavaScript-Style-Guide.md)** - Coding standards and ESLint configuration

## Target Architecture

The project is designed as a **monorepo** using **pnpm workspaces** with the following stack:

- **Frontend**: Next.js 15 + TypeScript + Tailwind CSS
- **Backend**: Nest.js + TypeScript + TypeORM  
- **Database**: PostgreSQL + Redis
- **Authentication**: JWT + OAuth 2.0
- **Testing**: Jest + Supertest + Playwright
- **Build System**: Turbo for monorepo management
- **Package Manager**: pnpm (required >= 8.0.0)
- **Node Version**: >= 20.0.0

## Project Structure

The intended workspace structure follows this pattern:
```
apps/
  web/          # Next.js frontend application
  api/          # Nest.js backend API
packages/
  shared/       # Shared utilities and types
  ui/           # Shared UI components
  utils/        # Common utility functions
docs/           # Documentation
tools/          # Build and development tools
```

## Common Commands

### Development
```bash
# Install dependencies
pnpm install

# Start development environment (requires Docker for DB)
docker-compose up -d
pnpm dev

# Start individual services
pnpm --filter web dev    # Frontend only
pnpm --filter api dev    # Backend only
```

### Database Operations
```bash
# Run database migrations
pnpm --filter api db:migrate

# Seed database with initial data
pnpm --filter api db:seed
```

### Code Quality
```bash
# Run linting
pnpm lint

# Run type checking
pnpm typecheck

# Run all tests
pnpm test

# Run E2E tests
pnpm test:e2e
```

### Build & Deployment
```bash
# Build for production
pnpm build

# Build specific workspace
pnpm --filter api build
pnpm --filter web build
```

## Code Standards

This project uses **Center JavaScript Style Guide** with ESLint configurations:

- Use `@center/eslint-config` for React projects
- Use `@center/eslint-config-base` for non-React JavaScript
- ESLint configuration should extend: `"@center/eslint-config"`

### Key Style Guidelines
- Use `const` and `let` instead of `var`
- Prefer arrow functions for inline callbacks
- Use destructuring for objects and arrays
- Follow consistent naming conventions (camelCase for variables/functions, PascalCase for classes/components)
- Use template literals for string interpolation

## Architecture Patterns

### Authentication Flow
The system implements **OAuth 2.0** with these flows:
- Authorization Code Flow with PKCE
- Client Credentials Flow  
- Refresh Token Flow
- Device Authorization Flow

### Security Features
- Multi-Factor Authentication (TOTP, SMS, backup codes)
- Social login integration (Google, Facebook, Apple)
- Session management with device tracking
- Rate limiting and risk assessment
- Account lockout protection

### Database Design
- **PostgreSQL** for primary data storage
- **Redis** for caching and session storage
- **TypeORM** for database operations
- Migration-based schema management

## Development Environment

### Required Services
- PostgreSQL database (port 5432)
- Redis server (port 6379)  
- SMTP server for emails
- SMS service for MFA (Twilio recommended)

### Environment Variables
Key environment variables to configure:
```env
# Database
POSTGRES_HOST, POSTGRES_PORT, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB

# Redis
REDIS_HOST, REDIS_PORT

# JWT (RSA keypair - PS256)
JWT_PRIVATE_KEY_PEM, JWT_PUBLIC_KEY_PEM
JWT_ACCESS_EXPIRES_IN, JWT_REFRESH_EXPIRES_IN

# Email
SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS

# OAuth Providers
GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET

# Application
FRONTEND_URL
```

## Testing Strategy

- **Unit Tests**: Jest for services and utilities
- **Integration Tests**: Supertest for API endpoints  
- **E2E Tests**: Playwright for full user flows
- **Coverage Target**: > 90%
- **Security Testing**: Regular security audits planned

## Deployment Considerations

- Docker containerization for both frontend and backend
- CI/CD pipeline configured for automated testing and deployment
- Supports both development and production environments
- PostgreSQL and Redis required as external services
- SSL/TLS termination handled by reverse proxy or load balancer

## Performance Requirements

- API response time: < 200ms (95th percentile)
- Uptime target: > 99.9%
- OAuth token validation: < 50ms
- Database connection pooling enabled
- Redis caching for frequently accessed data