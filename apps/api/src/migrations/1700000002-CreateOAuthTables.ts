import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateOAuthTables1700000002 implements MigrationInterface {
  name = 'CreateOAuthTables1700000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // OAuth Clients Table
    await queryRunner.createTable(
      new Table({
        name: 'oauth_clients',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'gen_random_uuid()',
          },
          {
            name: 'clientId',
            type: 'varchar',
            length: '255',
            isUnique: true,
            isNullable: false,
          },
          {
            name: 'clientSecret',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'name',
            type: 'varchar',
            length: '255',
            isNullable: false,
          },
          {
            name: 'description',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'clientType',
            type: 'enum',
            enum: ['public', 'confidential'],
            default: "'confidential'",
          },
          {
            name: 'grantTypes',
            type: 'simple-array',
            isNullable: false,
          },
          {
            name: 'redirectUris',
            type: 'simple-array',
            isNullable: false,
          },
          {
            name: 'allowedScopes',
            type: 'simple-array',
            isNullable: false,
          },
          {
            name: 'defaultScopes',
            type: 'simple-array',
            isNullable: false,
          },
          {
            name: 'accessTokenLifetime',
            type: 'int',
            default: 3600,
          },
          {
            name: 'refreshTokenLifetime',
            type: 'int',
            default: 2592000,
          },
          {
            name: 'requirePkce',
            type: 'boolean',
            default: true,
          },
          {
            name: 'isActive',
            type: 'boolean',
            default: true,
          },
          {
            name: 'isTrusted',
            type: 'boolean',
            default: false,
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'updatedAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
            onUpdate: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'ownerId',
            type: 'uuid',
            isNullable: false,
          },
        ],
      }),
      true,
    );

    // OAuth Authorization Codes Table
    await queryRunner.createTable(
      new Table({
        name: 'oauth_codes',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'gen_random_uuid()',
          },
          {
            name: 'code',
            type: 'varchar',
            length: '255',
            isUnique: true,
            isNullable: false,
          },
          {
            name: 'clientId',
            type: 'varchar',
            length: '255',
            isNullable: false,
          },
          {
            name: 'userId',
            type: 'uuid',
            isNullable: false,
          },
          {
            name: 'redirectUri',
            type: 'text',
            isNullable: false,
          },
          {
            name: 'scope',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'codeChallenge',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'codeChallengeMethod',
            type: 'varchar',
            length: '10',
            isNullable: true,
          },
          {
            name: 'expiresAt',
            type: 'timestamp',
            isNullable: false,
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
        ],
      }),
      true,
    );

    // OAuth Device Codes Table
    await queryRunner.createTable(
      new Table({
        name: 'oauth_device_codes',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'gen_random_uuid()',
          },
          {
            name: 'deviceCode',
            type: 'varchar',
            length: '255',
            isUnique: true,
            isNullable: false,
          },
          {
            name: 'userCode',
            type: 'varchar',
            length: '20',
            isUnique: true,
            isNullable: false,
          },
          {
            name: 'clientId',
            type: 'varchar',
            length: '255',
            isNullable: false,
          },
          {
            name: 'userId',
            type: 'uuid',
            isNullable: true,
          },
          {
            name: 'scope',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'status',
            type: 'enum',
            enum: ['pending', 'approved', 'denied', 'expired'],
            default: "'pending'",
          },
          {
            name: 'interval',
            type: 'int',
            default: 5,
          },
          {
            name: 'expiresAt',
            type: 'timestamp',
            isNullable: false,
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'updatedAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
            onUpdate: 'CURRENT_TIMESTAMP',
          },
        ],
      }),
      true,
    );

    // Revoked Tokens Table
    await queryRunner.createTable(
      new Table({
        name: 'revoked_tokens',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'gen_random_uuid()',
          },
          {
            name: 'tokenId',
            type: 'varchar',
            length: '255',
            isUnique: true,
            isNullable: false,
          },
          {
            name: 'tokenType',
            type: 'enum',
            enum: ['access_token', 'refresh_token'],
            isNullable: false,
          },
          {
            name: 'userId',
            type: 'uuid',
            isNullable: true,
          },
          {
            name: 'clientId',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'reason',
            type: 'varchar',
            length: '100',
            isNullable: true,
          },
          {
            name: 'revokedAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'expiresAt',
            type: 'timestamp',
            isNullable: false,
          },
        ],
      }),
      true,
    );

    // Create Foreign Keys
    await queryRunner.createForeignKey('oauth_clients', new TableForeignKey({
      columnNames: ['ownerId'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('oauth_codes', new TableForeignKey({
      columnNames: ['userId'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('oauth_device_codes', new TableForeignKey({
      columnNames: ['userId'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'SET NULL',
    }));

    await queryRunner.createForeignKey('revoked_tokens', new TableForeignKey({
      columnNames: ['userId'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'SET NULL',
    }));

    // Create Indexes
    await queryRunner.createIndex('oauth_clients', new TableIndex({
      columnNames: ['clientId'],
    }));
    await queryRunner.createIndex('oauth_clients', new TableIndex({
      columnNames: ['ownerId'],
    }));
    await queryRunner.createIndex('oauth_codes', new TableIndex({
      columnNames: ['code'],
    }));
    await queryRunner.createIndex('oauth_codes', new TableIndex({
      columnNames: ['expiresAt'],
    }));
    await queryRunner.createIndex('oauth_device_codes', new TableIndex({
      columnNames: ['deviceCode'],
    }));
    await queryRunner.createIndex('oauth_device_codes', new TableIndex({
      columnNames: ['userCode'],
    }));
    await queryRunner.createIndex('revoked_tokens', new TableIndex({
      columnNames: ['tokenId'],
    }));
    await queryRunner.createIndex('revoked_tokens', new TableIndex({
      columnNames: ['expiresAt'],
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('revoked_tokens');
    await queryRunner.dropTable('oauth_device_codes');
    await queryRunner.dropTable('oauth_codes');
    await queryRunner.dropTable('oauth_clients');
  }
}