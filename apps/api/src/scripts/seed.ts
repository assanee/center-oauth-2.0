import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { User } from '../users/entities/user.entity';
import { OAuthClient } from '../oauth/entities/oauth-client.entity';
import { randomBytes } from 'crypto';

function generateRandomString(length: number): string {
  return randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
}
import * as bcrypt from 'bcryptjs';

class DatabaseSeeder {
  private dataSource: DataSource;
  private configService: ConfigService;

  constructor(dataSource: DataSource, configService: ConfigService) {
    this.dataSource = dataSource;
    this.configService = configService;
  }

  async run() {
    console.log('🌱 Starting database seeding...');

    try {
      await this.seedUsers();
      await this.seedOAuthClients();
      console.log('✅ Database seeding completed successfully!');
    } catch (error) {
      console.error('❌ Database seeding failed:', error);
      throw error;
    }
  }

  private async seedUsers() {
    console.log('👥 Seeding users...');

    const userRepository = this.dataSource.getRepository(User);

    // Check if admin user already exists
    const existingAdmin = await userRepository.findOne({
      where: { email: 'admin@center.com' },
    });

    if (existingAdmin) {
      console.log('👤 Admin user already exists, skipping...');
      return;
    }

    // Create admin user
    const hashedPassword = await bcrypt.hash('admin123456', 12);

    const adminUser = userRepository.create({
      email: 'admin@center.com',
      emailVerified: true,
      password: hashedPassword,
      displayName: 'System Administrator',
      firstName: 'System',
      lastName: 'Administrator',
      status: 'active',
    });

    await userRepository.save(adminUser);
    console.log('✅ Admin user created: admin@center.com / admin123456');

    // Create test users
    const testUsers = [
      {
        email: 'user@example.com',
        displayName: 'Test User',
        firstName: 'Test',
        lastName: 'User',
      },
      {
        email: 'john@example.com',
        displayName: 'John Doe',
        firstName: 'John',
        lastName: 'Doe',
        phone: '+1234567890',
        phoneVerified: true,
      },
      {
        email: 'jane@example.com',
        displayName: 'Jane Smith',
        firstName: 'Jane',
        lastName: 'Smith',
        mfaEnabled: true,
      },
    ];

    for (const userData of testUsers) {
      const existingUser = await userRepository.findOne({
        where: { email: userData.email },
      });

      if (!existingUser) {
        const testPassword = await bcrypt.hash('password123', 12);
        const user = userRepository.create({
          ...userData,
          password: testPassword,
          emailVerified: true,
          status: 'active',
        });

        await userRepository.save(user);
        console.log(`✅ Test user created: ${userData.email} / password123`);
      }
    }
  }

  private async seedOAuthClients() {
    console.log('🔐 Seeding OAuth clients...');

    const clientRepository = this.dataSource.getRepository(OAuthClient);
    const userRepository = this.dataSource.getRepository(User);

    // Get admin user as owner
    const adminUser = await userRepository.findOne({
      where: { email: 'admin@center.com' },
    });

    if (!adminUser) {
      console.log('❌ Admin user not found, skipping OAuth client seeding');
      return;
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
          'https://oauth.pstmn.io/v1/callback',
        ],
        allowedScopes: ['openid', 'profile', 'email', 'admin'],
        defaultScopes: ['openid'],
        requirePkce: false,
        isTrusted: true,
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
        clientId: 'mobile-app-client',
        name: 'Mobile Application',
        description: 'Mobile application OAuth client',
        clientType: 'public' as const,
        grantTypes: ['authorization_code', 'refresh_token', 'urn:ietf:params:oauth:grant-type:device_code'],
        redirectUris: [
          'com.center.oauth://callback',
          'http://localhost:3000/auth/callback',
        ],
        allowedScopes: ['openid', 'profile', 'email', 'offline_access'],
        defaultScopes: ['openid', 'profile'],
        requirePkce: true,
        isTrusted: false,
      },
    ];

    for (const clientData of clients) {
      const existingClient = await clientRepository.findOne({
        where: { clientId: clientData.clientId },
      });

      if (!existingClient) {
        const client = clientRepository.create({
          ...clientData,
          owner: adminUser,
        });

        await clientRepository.save(client);
        console.log(`✅ OAuth client created: ${clientData.clientId}`);

        if (clientData.clientSecret) {
          console.log(`   Secret: demo-secret-123`);
        }
      } else {
        console.log(`⚠️  OAuth client already exists: ${clientData.clientId}`);
      }
    }
  }
}

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const dataSource = app.get(DataSource);
  const configService = app.get(ConfigService);

  const seeder = new DatabaseSeeder(dataSource, configService);

  try {
    await seeder.run();
  } finally {
    await app.close();
  }
}

bootstrap().catch((error) => {
  console.error('Seeding failed:', error);
  process.exit(1);
});