/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    appDir: true,
  },
  env: {
    OAUTH_SERVER_URL: process.env.OAUTH_SERVER_URL || 'http://localhost:3000',
    API_BASE_URL: process.env.API_BASE_URL || 'http://localhost:3001',
    CLIENT_ID: process.env.CLIENT_ID || 'demo-server-client',
    CLIENT_SECRET: process.env.CLIENT_SECRET || 'demo-secret-123',
    REDIRECT_URI: process.env.REDIRECT_URI || 'http://localhost:4000/auth/callback',
  }
}

module.exports = nextConfig