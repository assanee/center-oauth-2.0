# Secrets Directory

This directory contains sensitive configuration files for production deployment. 

**IMPORTANT: Never commit actual secret files to version control.**

## Required Secret Files for Production

Create these files with actual values before deploying:

### `postgres_password.txt`
```
your-secure-postgres-password
```

### `database_password.txt`
```
your-secure-database-password
```

### `jwt_secret.txt`
```
your-super-secure-jwt-secret-minimum-32-characters-long
```

### `nextauth_secret.txt`
```
your-super-secure-nextauth-secret-minimum-32-characters-long
```

### `smtp_password.txt`
```
your-smtp-password
```

## Example Commands to Generate Secrets

```bash
# Generate secure random passwords
openssl rand -base64 32 > secrets/postgres_password.txt
openssl rand -base64 32 > secrets/database_password.txt
openssl rand -base64 64 > secrets/jwt_secret.txt
openssl rand -base64 64 > secrets/nextauth_secret.txt

# Set your SMTP password
echo "your-actual-smtp-password" > secrets/smtp_password.txt

# Set proper permissions
chmod 600 secrets/*.txt
```

## Kubernetes Secrets (Alternative)

If deploying to Kubernetes, you can create secrets using:

```bash
kubectl create secret generic center-secrets \
  --from-file=postgres-password=secrets/postgres_password.txt \
  --from-file=database-password=secrets/database_password.txt \
  --from-file=jwt-secret=secrets/jwt_secret.txt \
  --from-file=nextauth-secret=secrets/nextauth_secret.txt \
  --from-file=smtp-password=secrets/smtp_password.txt
```

## Environment Variables

For cloud deployments, you can also use environment variables instead of files:
- `POSTGRES_PASSWORD`
- `DATABASE_PASSWORD`
- `JWT_PRIVATE_KEY_PEM` (RSA private key for JWT signing)
- `JWT_PUBLIC_KEY_PEM` (RSA public key for JWT verification)
- `NEXTAUTH_SECRET`
- `SMTP_PASSWORD`