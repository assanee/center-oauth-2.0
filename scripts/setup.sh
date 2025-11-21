#!/bin/bash

# Center OAuth 2.0 Setup Script
# This script helps you set up the development environment

set -e

echo "🚀 Center OAuth 2.0 Setup Script"
echo "=================================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Helper functions
log_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

log_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

log_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

log_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Check prerequisites
echo ""
log_info "Checking prerequisites..."

# Check Node.js
if command_exists node; then
    NODE_VERSION=$(node --version)
    log_success "Node.js found: $NODE_VERSION"

    # Check if version >= 20
    if [[ $(echo $NODE_VERSION | cut -d'v' -f2 | cut -d'.' -f1) -lt 20 ]]; then
        log_error "Node.js version 20 or higher required. Found: $NODE_VERSION"
        exit 1
    fi
else
    log_error "Node.js not found. Please install Node.js 20 or higher."
    exit 1
fi

# Check pnpm
if command_exists pnpm; then
    PNPM_VERSION=$(pnpm --version)
    log_success "pnpm found: $PNPM_VERSION"
else
    log_warning "pnpm not found. Installing pnpm..."
    npm install -g pnpm
    log_success "pnpm installed"
fi

# Check Docker
if command_exists docker; then
    log_success "Docker found"

    # Check if Docker is running
    if docker info >/dev/null 2>&1; then
        log_success "Docker is running"
    else
        log_warning "Docker is not running. Please start Docker."
    fi
else
    log_warning "Docker not found. You'll need to set up PostgreSQL and Redis manually."
fi

# Check Docker Compose
if command_exists docker-compose; then
    log_success "Docker Compose found"
elif docker compose version >/dev/null 2>&1; then
    log_success "Docker Compose (plugin) found"
    alias docker-compose='docker compose'
else
    log_warning "Docker Compose not found. You'll need to set up services manually."
fi

echo ""
log_info "Installing dependencies..."

# Install dependencies
if pnpm install; then
    log_success "Dependencies installed successfully"
else
    log_error "Failed to install dependencies"
    exit 1
fi

echo ""
log_info "Setting up environment configuration..."

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    log_info "Creating .env file from template..."
    cp .env.example .env

    # Generate RSA keypair for JWT signing (PS256)
    log_info "Generating RSA keypair for JWT signing..."
    openssl genpkey -algorithm RSA -out apps/api/private.pem -pkeyopt rsa_keygen_bits:2048 2>/dev/null
    openssl rsa -in apps/api/private.pem -pubout -out apps/api/public.pem 2>/dev/null

    log_success ".env file created - RSA keypair generated"
    log_warning "Please review and update .env file with your specific configuration"
else
    log_success ".env file already exists"
fi

# Generate JWT RSA keys if they don't exist
if [ ! -f secrets/jwt-private.pem ]; then
    log_info "Generating RSA key pair for JWT signing..."
    mkdir -p secrets

    # Generate private key
    openssl genpkey -algorithm RSA -out secrets/jwt-private.pem -pkeyopt rsa_keygen_bits:2048

    # Generate public key
    openssl rsa -in secrets/jwt-private.pem -pubout -out secrets/jwt-public.pem

    # Set proper permissions
    chmod 600 secrets/jwt-private.pem
    chmod 644 secrets/jwt-public.pem

    log_success "RSA key pair generated in secrets/ directory"
else
    log_success "RSA keys already exist"
fi

echo ""
log_info "Setting up database services..."

# Start database services with Docker Compose
if command_exists docker-compose && docker info >/dev/null 2>&1; then
    log_info "Starting PostgreSQL and Redis with Docker Compose..."

    # Create docker-compose.dev.yml for just the databases
    cat > docker-compose.dev.yml << EOF
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    container_name: center-postgres-dev
    restart: unless-stopped
    environment:
      POSTGRES_DB: center_oauth
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d center_oauth"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: center-redis-dev
    restart: unless-stopped
    ports:
      - "6379:6379"
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
  redis_data:
EOF

    if docker-compose -f docker-compose.dev.yml up -d; then
        log_success "Database services started successfully"

        # Wait for services to be ready
        log_info "Waiting for database services to be ready..."
        sleep 10

        # Check if services are running
        if docker-compose -f docker-compose.dev.yml ps | grep -q "Up"; then
            log_success "Database services are running and ready"
        else
            log_warning "Database services may not be fully ready yet"
        fi
    else
        log_error "Failed to start database services"
        exit 1
    fi
else
    log_warning "Docker not available. Please set up PostgreSQL and Redis manually:"
    echo "  - PostgreSQL on port 5432 with database 'center_oauth'"
    echo "  - Redis on port 6379"
fi

echo ""
log_info "Building shared packages..."

# Build shared packages
if pnpm build; then
    log_success "Packages built successfully"
else
    log_error "Failed to build packages"
    exit 1
fi

echo ""
log_info "Running database migrations..."

# Run database migrations
if pnpm --filter api db:migrate; then
    log_success "Database migrations completed"
else
    log_warning "Database migrations failed. Make sure PostgreSQL is running."
fi

echo ""
log_info "Seeding database with initial data..."

# Seed database
if pnpm --filter api db:seed; then
    log_success "Database seeded successfully"
    echo ""
    log_info "Default accounts created:"
    echo "  👤 Admin: admin@center.com / admin123456"
    echo "  👤 Test User: user@example.com / password123"
else
    log_warning "Database seeding failed. You can run it manually later with: pnpm --filter api db:seed"
fi

echo ""
log_success "Setup completed successfully! 🎉"
echo ""
echo "Next steps:"
echo "1. Review your .env file and update any configuration as needed"
echo "2. Start the development servers:"
echo "   pnpm dev"
echo ""
echo "Useful commands:"
echo "  pnpm dev                    # Start all services in development mode"
echo "  pnpm --filter api dev       # Start only the API server"
echo "  pnpm --filter web dev       # Start only the web app"
echo "  pnpm test                   # Run tests"
echo "  pnpm lint                   # Run linting"
echo "  pnpm build                  # Build for production"
echo ""
echo "Development URLs:"
echo "  🌐 Web App: http://localhost:3000"
echo "  🔌 API Server: http://localhost:3001"
echo "  📚 API Docs: http://localhost:3001/api"
echo "  🏥 Health Check: http://localhost:3001/health"
echo ""
log_info "Happy coding! 🚀"