#!/bin/bash

###############################################################################
# Production Database Setup Script
# สคริปต์นี้ช่วยในการ setup ฐานข้อมูลบน production environment
###############################################################################

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Functions
log_info() {
    echo -e "${BLUE}ℹ ${NC}$1"
}

log_success() {
    echo -e "${GREEN}✓ ${NC}$1"
}

log_warning() {
    echo -e "${YELLOW}⚠ ${NC}$1"
}

log_error() {
    echo -e "${RED}✗ ${NC}$1"
}

# Check if .env.production exists
check_env_file() {
    log_info "Checking environment file..."

    if [ ! -f ".env.production" ]; then
        log_error ".env.production file not found!"
        log_info "Please copy .env.production.example to .env.production and configure it"
        exit 1
    fi

    log_success "Environment file found"
}

# Load environment variables
load_env() {
    log_info "Loading environment variables..."
    export $(cat .env.production | grep -v '^#' | xargs)
    log_success "Environment variables loaded"
}

# Check PostgreSQL connection
check_db_connection() {
    log_info "Testing database connection..."

    export PGPASSWORD=$POSTGRES_PASSWORD

    if psql -h $POSTGRES_HOST -p $POSTGRES_PORT -U $POSTGRES_USER -d postgres -c '\q' 2>/dev/null; then
        log_success "Database connection successful"
    else
        log_error "Cannot connect to database"
        log_info "Please check your database credentials"
        exit 1
    fi
}

# Create database if not exists
create_database() {
    log_info "Checking if database exists..."

    export PGPASSWORD=$POSTGRES_PASSWORD

    DB_EXISTS=$(psql -h $POSTGRES_HOST -p $POSTGRES_PORT -U $POSTGRES_USER -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$POSTGRES_DB'")

    if [ "$DB_EXISTS" = "1" ]; then
        log_warning "Database $POSTGRES_DB already exists"
        read -p "Do you want to continue? (y/n) " -n 1 -r
        echo
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            exit 1
        fi
    else
        log_info "Creating database $POSTGRES_DB..."
        psql -h $POSTGRES_HOST -p $POSTGRES_PORT -U $POSTGRES_USER -d postgres -c "CREATE DATABASE $POSTGRES_DB"
        log_success "Database created"
    fi
}

# Enable UUID extension
enable_extensions() {
    log_info "Enabling required PostgreSQL extensions..."

    export PGPASSWORD=$POSTGRES_PASSWORD

    psql -h $POSTGRES_HOST -p $POSTGRES_PORT -U $POSTGRES_USER -d $POSTGRES_DB -c "CREATE EXTENSION IF NOT EXISTS \"uuid-ossp\";"

    log_success "Extensions enabled"
}

# Check Redis connection
check_redis_connection() {
    log_info "Testing Redis connection..."

    if command -v redis-cli &> /dev/null; then
        if [ -z "$REDIS_PASSWORD" ]; then
            REDIS_CMD="redis-cli -h $REDIS_HOST -p $REDIS_PORT ping"
        else
            REDIS_CMD="redis-cli -h $REDIS_HOST -p $REDIS_PORT -a $REDIS_PASSWORD ping"
        fi

        if $REDIS_CMD &> /dev/null; then
            log_success "Redis connection successful"
        else
            log_warning "Cannot connect to Redis"
            log_info "Continuing without Redis check..."
        fi
    else
        log_warning "redis-cli not installed, skipping Redis check"
    fi
}

# Build application
build_app() {
    log_info "Building application..."

    if [ ! -d "node_modules" ]; then
        log_info "Installing dependencies..."
        pnpm install --frozen-lockfile
    fi

    log_info "Building API..."
    pnpm --filter api build

    log_success "Application built successfully"
}

# Run migrations
run_migrations() {
    log_info "Running database migrations..."

    cd apps/api

    # Show current migration status
    log_info "Current migration status:"
    pnpm typeorm migration:show -d dist/config/database.config.js || true

    # Run migrations
    log_info "Executing migrations..."
    pnpm typeorm migration:run -d dist/config/database.config.js

    cd ../..

    log_success "Migrations completed"
}

# Verify database schema
verify_schema() {
    log_info "Verifying database schema..."

    export PGPASSWORD=$POSTGRES_PASSWORD

    TABLE_COUNT=$(psql -h $POSTGRES_HOST -p $POSTGRES_PORT -U $POSTGRES_USER -d $POSTGRES_DB -tAc "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public'")

    log_info "Found $TABLE_COUNT tables in database"

    if [ "$TABLE_COUNT" -eq "11" ]; then
        log_success "All 11 tables created successfully"

        # List tables
        log_info "Tables:"
        psql -h $POSTGRES_HOST -p $POSTGRES_PORT -U $POSTGRES_USER -d $POSTGRES_DB -c "\dt"
    else
        log_warning "Expected 11 tables but found $TABLE_COUNT"
    fi
}

# Create admin user (optional)
create_admin_user() {
    log_info "Do you want to create an admin user? (y/n)"
    read -p "> " -n 1 -r
    echo

    if [[ $REPLY =~ ^[Yy]$ ]]; then
        read -p "Email: " ADMIN_EMAIL
        read -sp "Password: " ADMIN_PASSWORD
        echo

        # Hash password with bcrypt (requires Node.js)
        HASHED_PASSWORD=$(node -e "
            const bcrypt = require('bcryptjs');
            const hash = bcrypt.hashSync('$ADMIN_PASSWORD', 12);
            console.log(hash);
        ")

        export PGPASSWORD=$POSTGRES_PASSWORD

        psql -h $POSTGRES_HOST -p $POSTGRES_PORT -U $POSTGRES_USER -d $POSTGRES_DB -c "
        INSERT INTO users (email, password, \"displayName\", status, \"emailVerified\", \"createdAt\")
        VALUES ('$ADMIN_EMAIL', '$HASHED_PASSWORD', 'Admin', 'active', true, NOW())
        ON CONFLICT (email) DO NOTHING;
        "

        log_success "Admin user created (if email didn't exist)"
    fi
}

# Create OAuth client
create_oauth_client() {
    log_info "Do you want to create an OAuth client? (y/n)"
    read -p "> " -n 1 -r
    echo

    if [[ $REPLY =~ ^[Yy]$ ]]; then
        read -p "Client ID: " CLIENT_ID
        read -p "Client Name: " CLIENT_NAME
        read -sp "Client Secret: " CLIENT_SECRET
        echo
        read -p "Redirect URI: " REDIRECT_URI

        # Hash client secret
        HASHED_SECRET=$(node -e "
            const bcrypt = require('bcryptjs');
            const hash = bcrypt.hashSync('$CLIENT_SECRET', 12);
            console.log(hash);
        ")

        export PGPASSWORD=$POSTGRES_PASSWORD

        psql -h $POSTGRES_HOST -p $POSTGRES_PORT -U $POSTGRES_USER -d $POSTGRES_DB -c "
        INSERT INTO oauth_clients (
            \"clientId\",
            \"clientSecret\",
            name,
            description,
            \"clientType\",
            \"redirectUris\",
            \"allowedScopes\",
            \"defaultScopes\",
            \"grantTypes\",
            \"isActive\",
            \"createdAt\"
        ) VALUES (
            '$CLIENT_ID',
            '$HASHED_SECRET',
            '$CLIENT_NAME',
            'Production OAuth client',
            'confidential',
            ARRAY['$REDIRECT_URI'],
            ARRAY['openid', 'profile', 'email', 'offline_access'],
            ARRAY['openid', 'profile', 'email'],
            ARRAY['authorization_code', 'refresh_token'],
            true,
            NOW()
        ) ON CONFLICT (\"clientId\") DO NOTHING;
        "

        log_success "OAuth client created (if client ID didn't exist)"
        log_info "Client ID: $CLIENT_ID"
        log_warning "Save your client secret securely - it cannot be retrieved later"
    fi
}

# Generate backup script
generate_backup_script() {
    log_info "Generating backup script..."

    cat > backup-database.sh << 'BACKUP_EOF'
#!/bin/bash

# Load environment variables
export $(cat .env.production | grep -v '^#' | xargs)

# Backup directory
BACKUP_DIR="./backups"
mkdir -p $BACKUP_DIR

# Backup filename with timestamp
BACKUP_FILE="$BACKUP_DIR/backup_$(date +%Y%m%d_%H%M%S).sql"

# Create backup
export PGPASSWORD=$POSTGRES_PASSWORD
pg_dump -h $POSTGRES_HOST -p $POSTGRES_PORT -U $POSTGRES_USER -d $POSTGRES_DB > $BACKUP_FILE

# Compress backup
gzip $BACKUP_FILE

echo "Backup created: ${BACKUP_FILE}.gz"

# Clean up old backups (keep last 7 days)
find $BACKUP_DIR -name "backup_*.sql.gz" -mtime +7 -delete
BACKUP_EOF

    chmod +x backup-database.sh

    log_success "Backup script created: backup-database.sh"
}

# Summary
show_summary() {
    echo
    echo "=========================================="
    echo "  Production Setup Complete! 🎉"
    echo "=========================================="
    echo
    log_success "Database: $POSTGRES_DB"
    log_success "Host: $POSTGRES_HOST"
    log_success "Tables: 11"
    echo
    log_info "Next steps:"
    echo "  1. Start your API server: pm2 start ecosystem.config.js"
    echo "  2. Check health: curl https://api.your-domain.com/health"
    echo "  3. Setup monitoring and alerts"
    echo "  4. Schedule regular backups: ./backup-database.sh"
    echo
    log_warning "Remember to:"
    echo "  - Keep your .env.production file secure"
    echo "  - Rotate JWT keys every 90 days"
    echo "  - Monitor database performance"
    echo "  - Test disaster recovery procedures"
    echo
}

# Main execution
main() {
    echo "=========================================="
    echo "  Production Database Setup"
    echo "=========================================="
    echo

    check_env_file
    load_env
    check_db_connection
    create_database
    enable_extensions
    check_redis_connection
    build_app
    run_migrations
    verify_schema
    create_admin_user
    create_oauth_client
    generate_backup_script
    show_summary
}

# Run main function
main