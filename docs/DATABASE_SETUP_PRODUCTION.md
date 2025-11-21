# Database Setup for Production

คู่มือการ setup ฐานข้อมูล PostgreSQL บน production environment

## ข้อกำหนดเบื้องต้น

- PostgreSQL 17+
- Redis 7+
- Node.js 20+
- pnpm 8+

## 1. เตรียม PostgreSQL Database

### Option A: Managed Database Service (แนะนำ)

#### AWS RDS PostgreSQL
```bash
# ตั้งค่าใน AWS Console
- Engine: PostgreSQL 15
- Instance class: db.t3.medium (ขึ้นไป)
- Storage: 100 GB SSD
- Multi-AZ: Yes
- Backup retention: 7 days
```

#### Google Cloud SQL
```bash
# ตั้งค่าใน GCP Console
- Database version: PostgreSQL 15
- Machine type: db-n1-standard-2 (ขึ้นไป)
- Storage: 100 GB SSD
- High availability: Regional
- Automated backups: Yes
```

#### DigitalOcean Managed Database
```bash
# ตั้งค่าใน DO Console
- Database engine: PostgreSQL 15
- Plan: Basic (2 vCPU, 4 GB RAM ขึ้นไป)
- Datacenter: ใกล้ที่สุดกับ API server
```

### Option B: Self-Managed PostgreSQL

#### ติดตั้งบน Ubuntu/Debian
```bash
# Update package list
sudo apt update

# Install PostgreSQL 15
sudo sh -c 'echo "deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list'
wget -qO- https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo tee /etc/apt/trusted.gpg.d/pgdg.asc &>/dev/null
sudo apt update
sudo apt install postgresql-15 postgresql-contrib-15 -y

# Start and enable PostgreSQL
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

#### สร้างฐานข้อมูลและผู้ใช้
```bash
# เข้าสู่ PostgreSQL shell
sudo -u postgres psql

# สร้าง database และ user
CREATE DATABASE center_oauth_prod;
CREATE USER center_admin WITH ENCRYPTED PASSWORD 'your-secure-password-here';
GRANT ALL PRIVILEGES ON DATABASE center_oauth_prod TO center_admin;

# เปิดใช้งาน UUID extension
\c center_oauth_prod
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

# ออกจาก psql
\q
```

#### ตั้งค่าความปลอดภัย PostgreSQL
```bash
# แก้ไข /etc/postgresql/15/main/postgresql.conf
sudo nano /etc/postgresql/15/main/postgresql.conf

# เปลี่ยนค่าเหล่านี้:
listen_addresses = 'localhost'  # หรือ IP ของ API server
max_connections = 100
shared_buffers = 256MB
effective_cache_size = 1GB
maintenance_work_mem = 64MB
checkpoint_completion_target = 0.9
wal_buffers = 16MB
default_statistics_target = 100
random_page_cost = 1.1
effective_io_concurrency = 200

# แก้ไข /etc/postgresql/15/main/pg_hba.conf
sudo nano /etc/postgresql/15/main/pg_hba.conf

# เพิ่มบรรทัดนี้ (เปลี่ยน IP ตามจริง)
host    center_oauth_prod    center_admin    10.0.0.0/24    scram-sha-256

# Restart PostgreSQL
sudo systemctl restart postgresql
```

## 2. เตรียม Redis

### Option A: Managed Redis Service

#### AWS ElastiCache
```bash
- Engine: Redis 7.x
- Node type: cache.t3.medium (ขึ้นไป)
- Cluster mode: Disabled
- Encryption: In-transit and at-rest
```

#### Redis Cloud
```bash
- Plan: Fixed (250MB ขึ้นไป)
- Eviction policy: noeviction
- Data persistence: Yes
```

### Option B: Self-Managed Redis

```bash
# Install Redis
sudo apt install redis-server -y

# แก้ไข /etc/redis/redis.conf
sudo nano /etc/redis/redis.conf

# เปลี่ยนค่า:
bind 127.0.0.1
requirepass your-redis-password-here
maxmemory 256mb
maxmemory-policy noeviction

# Restart Redis
sudo systemctl restart redis
sudo systemctl enable redis
```

## 3. ตั้งค่า Environment Variables

สร้างไฟล์ `.env.production` บน API server:

```bash
# Database
POSTGRES_HOST=your-db-host.rds.amazonaws.com
POSTGRES_PORT=5432
POSTGRES_USER=center_admin
POSTGRES_PASSWORD=your-secure-password-here
POSTGRES_DB=center_oauth_prod
DATABASE_SSL=true  # สำหรับ managed database

# Redis
REDIS_HOST=your-redis-host.cache.amazonaws.com
REDIS_PORT=6379
REDIS_PASSWORD=your-redis-password-here
REDIS_TLS=true  # สำหรับ managed Redis

# JWT Keys (สร้างใหม่สำหรับ production)
JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
JWT_PUBLIC_KEY="-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"
JWT_ACCESS_TOKEN_EXPIRES_IN=15m
JWT_REFRESH_TOKEN_EXPIRES_IN=30d

# Application
NODE_ENV=production
PORT=3001
FRONTEND_URL=https://your-app.com

# SMTP (Production)
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_SECURE=true
SMTP_USER=apikey
SMTP_PASS=your-sendgrid-api-key
SMTP_FROM=noreply@your-domain.com

# SMS (Twilio for production)
TWILIO_ACCOUNT_SID=your-account-sid
TWILIO_AUTH_TOKEN=your-auth-token
TWILIO_PHONE_NUMBER=+1234567890

# OAuth Providers (Production credentials)
GOOGLE_CLIENT_ID=your-prod-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-prod-client-secret
FACEBOOK_APP_ID=your-prod-app-id
FACEBOOK_APP_SECRET=your-prod-app-secret

# TOTP Encryption
TOTP_ENCRYPTION_KEY=your-32-character-encryption-key-here-prod
```

## 4. สร้าง JWT Keys สำหรับ Production

```bash
# สร้าง RSA key pair
openssl genpkey -algorithm RSA -out private_key.pem -pkeyopt rsa_keygen_bits:2048
openssl rsa -pubout -in private_key.pem -out public_key.pem

# แปลงเป็น single-line สำหรับ .env
awk 'NF {sub(/\r/, ""); printf "%s\\n",$0;}' private_key.pem
awk 'NF {sub(/\r/, ""); printf "%s\\n",$0;}' public_key.pem

# ลบไฟล์ (เก็บ key ไว้ใน .env เท่านั้น)
rm private_key.pem public_key.pem
```

## 5. Deploy และ Run Migrations

### ขั้นตอนที่ 1: Build Application

```bash
# Clone repository
git clone https://github.com/your-org/center-oauth-2.0.git
cd center-oauth-2.0

# Install dependencies
pnpm install

# Build API
pnpm --filter api build
```

### ขั้นตอนที่ 2: Run Database Migrations

```bash
# Export environment variables
export $(cat .env.production | xargs)

# Run migrations (จากโฟลเดอร์ apps/api)
cd apps/api

# ตรวจสอบ database connection
pnpm db:check

# Run migrations
pnpm db:migrate

# ตรวจสอบว่า migrations สำเร็จ
pnpm db:status
```

**Migrations จะรันตามลำดับ:**
1. `1700000001-CreateUsersTable.ts` - สร้างตาราง users
2. `1700000002-CreateOAuthTables.ts` - สร้าง OAuth tables (clients, codes, device_codes, revoked_tokens)
3. `1700000003-CreateAuthTables.ts` - สร้าง auth tables (sessions, mfa_methods, password_reset_tokens, email_verification_tokens)
4. `1700000004-CreateMfaChallengeTable.ts` - สร้างตาราง mfa_challenges
5. `1700000005-CreateMfaLoginChallengeTable.ts` - สร้างตาราง mfa_login_challenges
6. `1700000006-CreateLinkedAccountsAndSecurityEvents.ts` - สร้างตาราง linked_accounts และ security_events

### ขั้นตอนที่ 3: Seed Initial Data (Optional)

```bash
# Seed OAuth client และ admin user
pnpm db:seed
```

หรือสร้าง OAuth client ด้วยตนเอง:

```sql
-- เชื่อมต่อฐานข้อมูล
psql -h your-db-host -U center_admin -d center_oauth_prod

-- สร้าง OAuth client
INSERT INTO oauth_clients (
  "clientId",
  "clientSecret",
  name,
  description,
  "clientType",
  "redirectUris",
  "allowedScopes",
  "defaultScopes",
  "grantTypes",
  "isActive"
) VALUES (
  'production-web-client',
  '$2a$12$hashedSecretHere',  -- hash ด้วย bcrypt
  'Production Web Client',
  'Main production web application',
  'confidential',
  ARRAY['https://your-app.com/callback'],
  ARRAY['openid', 'profile', 'email', 'offline_access'],
  ARRAY['openid', 'profile', 'email'],
  ARRAY['authorization_code', 'refresh_token'],
  true
);
```

## 6. ตรวจสอบการติดตั้ง

```bash
# 1. ตรวจสอบว่าตารางทั้งหมดถูกสร้างแล้ว (ต้องมี 11 ตาราง)
psql -h your-db-host -U center_admin -d center_oauth_prod -c "\dt"

# 2. ตรวจสอบ migrations history
psql -h your-db-host -U center_admin -d center_oauth_prod -c "SELECT * FROM migrations ORDER BY timestamp;"

# 3. ตรวจสอบ indexes
psql -h your-db-host -U center_admin -d center_oauth_prod -c "\di"

# 4. ตรวจสอบ foreign keys
psql -h your-db-host -U center_admin -d center_oauth_prod -c "
SELECT
  tc.table_name,
  kcu.column_name,
  ccu.table_name AS foreign_table_name,
  ccu.column_name AS foreign_column_name
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
  ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage AS ccu
  ON ccu.constraint_name = tc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
ORDER BY tc.table_name;
"
```

## 7. Start Production API Server

### Option A: PM2 (Process Manager)

```bash
# Install PM2 globally
npm install -g pm2

# สร้าง ecosystem.config.js
cat > ecosystem.config.js << 'EOF'
module.exports = {
  apps: [{
    name: 'center-oauth-api',
    script: 'dist/main.js',
    cwd: './apps/api',
    instances: 2,
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3001
    },
    env_file: '.env.production',
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true,
    autorestart: true,
    max_restarts: 10,
    min_uptime: '10s'
  }]
};
EOF

# Start with PM2
pm2 start ecosystem.config.js
pm2 save
pm2 startup  # ตั้งค่า auto-start on reboot
```

### Option B: Docker

```bash
# Build Docker image
docker build -t center-oauth-api:latest -f apps/api/Dockerfile .

# Run with Docker Compose
docker-compose -f docker-compose.prod.yml up -d
```

### Option C: Kubernetes

```yaml
# k8s/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: center-oauth-api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: center-oauth-api
  template:
    metadata:
      labels:
        app: center-oauth-api
    spec:
      containers:
      - name: api
        image: your-registry/center-oauth-api:latest
        ports:
        - containerPort: 3001
        envFrom:
        - configMapRef:
            name: center-oauth-config
        - secretRef:
            name: center-oauth-secrets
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

## 8. Database Backup Strategy

### Automated Backups

#### AWS RDS
```bash
# Automated backups พร้อมใช้งาน
# Point-in-time recovery: 7-35 days
# Manual snapshots: เก็บไว้ได้ไม่จำกัด
```

#### Self-Managed
```bash
# สร้าง backup script
cat > /opt/scripts/db-backup.sh << 'EOF'
#!/bin/bash
BACKUP_DIR="/var/backups/postgresql"
DATE=$(date +%Y%m%d_%H%M%S)
DB_NAME="center_oauth_prod"

mkdir -p $BACKUP_DIR

# Full backup
pg_dump -h localhost -U center_admin -d $DB_NAME | gzip > $BACKUP_DIR/backup_$DATE.sql.gz

# Upload to S3
aws s3 cp $BACKUP_DIR/backup_$DATE.sql.gz s3://your-backup-bucket/postgresql/

# เก็บ local backups ไว้ 7 วัน
find $BACKUP_DIR -name "backup_*.sql.gz" -mtime +7 -delete
EOF

chmod +x /opt/scripts/db-backup.sh

# ตั้ง cron job (ทุกวันเวลา 2:00 AM)
crontab -e
0 2 * * * /opt/scripts/db-backup.sh
```

## 9. Monitoring และ Alerts

### Database Monitoring

```bash
# Install pg_stat_statements extension
psql -h your-db-host -U center_admin -d center_oauth_prod -c "CREATE EXTENSION IF NOT EXISTS pg_stat_statements;"

# Query performance monitoring
psql -h your-db-host -U center_admin -d center_oauth_prod -c "
SELECT
  query,
  calls,
  total_exec_time,
  mean_exec_time,
  max_exec_time
FROM pg_stat_statements
ORDER BY mean_exec_time DESC
LIMIT 10;
"
```

### Health Check Endpoints

- `GET /health` - Overall health status
- `GET /health/live` - Liveness probe (K8s)
- `GET /health/ready` - Readiness probe (K8s)
- `GET /health/detailed` - Detailed health info (protected)

## 10. Security Checklist

- ✅ Database SSL/TLS encryption enabled
- ✅ Strong passwords (min 32 characters, random)
- ✅ Firewall rules (database accessible only from API server)
- ✅ Regular security updates
- ✅ Automated backups configured
- ✅ Monitoring and alerting setup
- ✅ Secrets stored in environment variables (not in code)
- ✅ Rate limiting enabled
- ✅ JWT keys rotated regularly (every 90 days)
- ✅ Audit logs enabled

## 11. Rollback Plan

หากเกิดปัญหาหลัง deployment:

```bash
# 1. Revert to previous migration
pnpm db:revert

# 2. Restore from backup
pg_restore -h your-db-host -U center_admin -d center_oauth_prod backup.sql

# 3. Deploy previous API version
pm2 reload center-oauth-api --update-env
```

## 12. Performance Tuning

### Database Indexes

```sql
-- ตรวจสอบ slow queries
SELECT * FROM pg_stat_statements
WHERE mean_exec_time > 1000
ORDER BY mean_exec_time DESC;

-- เพิ่ม indexes ตามความจำเป็น
CREATE INDEX CONCURRENTLY idx_sessions_user_active
ON sessions(userId, isActive)
WHERE isActive = true;
```

### Connection Pooling

API ใช้ TypeORM connection pooling:
- `max`: 20 connections (production)
- `min`: 5 connections
- `idleTimeoutMillis`: 30000

## 13. Troubleshooting

### ปัญหา: Migration ล้มเหลว

```bash
# ดู error log
tail -f /var/log/postgresql/postgresql-15-main.log

# Rollback migration
pnpm db:revert

# แก้ไขปัญหาแล้ว run ใหม่
pnpm db:migrate
```

### ปัญหา: Connection timeout

```bash
# ตรวจสอบ network connectivity
telnet your-db-host 5432

# ตรวจสอบ firewall rules
sudo ufw status
```

### ปัญหา: Disk space full

```bash
# ตรวจสอบ disk usage
df -h

# ลบ old logs
find /var/log -name "*.log" -mtime +30 -delete

# Vacuum database
psql -h your-db-host -U center_admin -d center_oauth_prod -c "VACUUM FULL;"
```

## 14. Maintenance Tasks

### Weekly
- ตรวจสอบ database size และ performance
- Review slow query logs
- ตรวจสอบ backup สำเร็จหรือไม่

### Monthly
- Update dependencies
- Review and optimize indexes
- Clean up old sessions และ expired tokens
- Security audit

### Quarterly
- Rotate JWT keys
- Update PostgreSQL minor version
- Disaster recovery drill

---

## เอกสารเพิ่มเติม

- [PostgreSQL Performance Tuning](https://wiki.postgresql.org/wiki/Performance_Optimization)
- [NestJS Production Best Practices](https://docs.nestjs.com/techniques/performance)
- [TypeORM Migrations](https://typeorm.io/migrations)

## Support

หากพบปัญหา:
1. ดู logs: `pm2 logs center-oauth-api`
2. ตรวจสอบ health endpoint: `curl https://api.your-domain.com/health`
3. Contact: support@your-domain.com