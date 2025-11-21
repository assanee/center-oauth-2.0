#!/bin/bash

# JWT RSA Key Generation Script
# This script generates RSA key pair for JWT signing

set -e

echo "🔐 JWT RSA Key Generation Script"
echo "=================================="

# Check if OpenSSL is available
if ! command -v openssl &> /dev/null; then
    echo "❌ OpenSSL is not installed. Please install OpenSSL first."
    exit 1
fi

# Create keys directory if it doesn't exist
mkdir -p keys

# Generate RSA private key (2048 bits)
echo "🔑 Generating RSA private key (2048 bits)..."
openssl genpkey -algorithm RSA -out keys/private.pem -pkeyopt rsa_keygen_bits:2048

# Extract public key
echo "🔓 Extracting public key..."
openssl rsa -in keys/private.pem -pubout -out keys/public.pem

# Set proper permissions
chmod 600 keys/private.pem
chmod 644 keys/public.pem

echo "✅ RSA key pair generated successfully!"
echo ""
echo "Files created:"
echo "  - keys/private.pem (Private key - keep this secure!)"
echo "  - keys/public.pem  (Public key)"
echo ""

# Convert keys to environment variable format
echo "📋 Converting to environment variable format..."

PRIVATE_KEY_ENV=$(awk 'NF {sub(/\r/, ""); printf "%s\\n",$0;}' keys/private.pem)
PUBLIC_KEY_ENV=$(awk 'NF {sub(/\r/, ""); printf "%s\\n",$0;}' keys/public.pem)

echo "🔧 Environment variables for your .env file:"
echo "============================================="
echo ""
echo "JWT_PRIVATE_KEY_PEM=\"$PRIVATE_KEY_ENV\""
echo ""
echo "JWT_PUBLIC_KEY_PEM=\"$PUBLIC_KEY_ENV\""
echo ""

# Optionally update .env file
if [ -f ".env" ]; then
    read -p "❓ Do you want to update the .env file automatically? (y/N): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        # Create backup
        cp .env .env.backup
        echo "💾 Created backup: .env.backup"
        
        # Update .env file
        sed -i.tmp "s|JWT_PRIVATE_KEY_PEM=\".*\"|JWT_PRIVATE_KEY_PEM=\"$PRIVATE_KEY_ENV\"|g" .env
        sed -i.tmp "s|JWT_PUBLIC_KEY_PEM=\".*\"|JWT_PUBLIC_KEY_PEM=\"$PUBLIC_KEY_ENV\"|g" .env
        rm .env.tmp
        
        echo "✅ .env file updated successfully!"
    fi
fi

echo ""
echo "🛡️  Security Notes:"
echo "- Keep the private key (keys/private.pem) secure and never commit it to version control"
echo "- The public key can be safely shared"
echo "- For production, store keys in secure key management systems"
echo "- Consider key rotation policies"
echo ""
echo "🚀 Your JWT RSA setup is ready!"