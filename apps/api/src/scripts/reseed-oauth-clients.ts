import { DataSource } from 'typeorm';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { OAuthClient } from '../oauth/entities/oauth-client.entity';
import { User } from '../users/entities/user.entity';
import * as bcrypt from 'bcryptjs';

/**
 * Re-seed OAuth Clients with proper redirect URIs
 * This script can be run safely multiple times (idempotent)
 */

async function reseedOAuthClients() {
  console.log('🔄 Re-seeding OAuth clients with enterprise configuration...\n');

  const app = await NestFactory.createApplicationContext(AppModule);
  const dataSource = app.get(DataSource);

  const clientRepository = dataSource.getRepository(OAuthClient);
  const userRepository = dataSource.getRepository(User);

  try {
    // Get admin user as owner
    const adminUser = await userRepository.findOne({
      where: { email: 'admin@center.com' },
    });

    if (!adminUser) {
      console.log('❌ Admin user not found. Please run main seed first.');
      process.exit(1);
    }

    const clients = [
      {
        clientId: 'demo-spa-client',
        name: 'Demo SPA Application',
        description: 'Demo Single Page Application for testing OAuth flows',
        clientType: 'public' as const,
        grantTypes: ['authorization_code', 'refresh_token'],
        redirectUris: [
          'http://localhost:3000/auth/callback',
          'http://localhost:3000/callback',
          'https://oauth.pstmn.io/v1/callback',
        ],
        allowedScopes: ['openid', 'profile', 'email'],
        defaultScopes: ['openid', 'profile'],
        requirePkce: true,
        isTrusted: false,
      },
      {
        clientId: 'demo-server-client',
        clientSecret: await bcrypt.hash('demo-secret-123', 12),
        name: 'Demo Server Application',
        description: 'Demo server-side application for testing client credentials',
        clientType: 'confidential' as const,
        grantTypes: ['client_credentials', 'authorization_code', 'refresh_token'],
        redirectUris: [
          'http://localhost:3000/auth/callback',
          'http://localhost:4000/auth/callback',
          'http://localhost:4000/callback',
          'https://oauth.pstmn.io/v1/callback',
        ],
        allowedScopes: ['openid', 'profile', 'email', 'admin'],
        defaultScopes: ['openid'],
        requirePkce: false,
        isTrusted: true,
      },
      {
        clientId: 'test-client',
        name: 'Test OAuth Client',
        description: 'Test client for development',
        clientType: 'public' as const,
        grantTypes: ['authorization_code', 'refresh_token'],
        redirectUris: [
          'http://localhost:4000/auth/callback',
          'http://localhost:4000/callback',
        ],
        allowedScopes: ['openid', 'profile', 'email'],
        defaultScopes: ['openid', 'profile'],
        requirePkce: true,
        isTrusted: false,
      },
      {
        clientId: 'postman-client',
        name: 'Postman Testing Client',
        description: 'OAuth client for API testing with Postman',
        clientType: 'public' as const,
        grantTypes: ['authorization_code', 'refresh_token'],
        redirectUris: [
          'https://oauth.pstmn.io/v1/callback',
          'https://www.postman.com/oauth2/callback',
        ],
        allowedScopes: ['openid', 'profile', 'email'],
        defaultScopes: ['openid', 'profile'],
        requirePkce: true,
        isTrusted: false,
      },
      {
        clientId: 'device-flow-client',
        name: 'Device Flow Test Client',
        description: 'Client for testing device authorization flow',
        clientType: 'public' as const,
        grantTypes: ['urn:ietf:params:oauth:grant-type:device_code', 'refresh_token'],
        redirectUris: ['http://localhost:4000/device'],
        allowedScopes: ['openid', 'profile', 'email'],
        defaultScopes: ['openid'],
        requirePkce: false,
        isTrusted: false,
      },
    ];

    for (const clientData of clients) {
      // Check if client exists
      const existingClient = await clientRepository.findOne({
        where: { clientId: clientData.clientId },
      });

      if (existingClient) {
        // Update existing client
        await clientRepository.update(
          { clientId: clientData.clientId },
          {
            ...clientData,
            owner: adminUser,
            updatedAt: new Date(),
          }
        );
        console.log(`✅ Updated OAuth client: ${clientData.clientId}`);
        console.log(`   Redirect URIs: ${clientData.redirectUris.join(', ')}`);
      } else {
        // Create new client
        const client = clientRepository.create({
          ...clientData,
          owner: adminUser,
        });
        await clientRepository.save(client);
        console.log(`✅ Created OAuth client: ${clientData.clientId}`);
        console.log(`   Redirect URIs: ${clientData.redirectUris.join(', ')}`);
      }
    }

    console.log('\n✅ OAuth clients re-seeded successfully!');
    console.log('\n📋 Available clients:');
    console.log('   - demo-spa-client (Public, PKCE required)');
    console.log('   - demo-server-client (Confidential, Trusted)');
    console.log('   - test-client (Public, PKCE required)');
    console.log('   - postman-client (Public, PKCE required)');
    console.log('   - device-flow-client (Public, Device Flow)');

    console.log('\n🔧 Test with:');
    console.log('   Client ID: demo-server-client');
    console.log('   Client Secret: demo-secret-123');
    console.log('   Redirect URI: http://localhost:4000/auth/callback');

    await app.close();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error re-seeding OAuth clients:', error);
    await app.close();
    process.exit(1);
  }
}

// Run if executed directly
if (require.main === module) {
  reseedOAuthClients();
}

export { reseedOAuthClients };