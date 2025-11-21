import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateLinkedAccountsAndSecurityEvents1700000006 implements MigrationInterface {
  name = 'CreateLinkedAccountsAndSecurityEvents1700000006';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Linked Accounts Table
    await queryRunner.createTable(
      new Table({
        name: 'linked_accounts',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'userId',
            type: 'uuid',
            isNullable: false,
          },
          {
            name: 'provider',
            type: 'enum',
            enum: ['email', 'google', 'facebook', 'apple', 'github'],
            default: "'email'",
            isNullable: false,
          },
          {
            name: 'providerId',
            type: 'varchar',
            isNullable: false,
          },
          {
            name: 'email',
            type: 'varchar',
            isNullable: false,
          },
          {
            name: 'displayName',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'avatarUrl',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'isActive',
            type: 'boolean',
            default: true,
            isNullable: false,
          },
          {
            name: 'isPrimary',
            type: 'boolean',
            default: false,
            isNullable: false,
          },
          {
            name: 'metadata',
            type: 'jsonb',
            default: "'{}'",
            isNullable: false,
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'now()',
            isNullable: false,
          },
          {
            name: 'updatedAt',
            type: 'timestamp',
            default: 'now()',
            isNullable: false,
          },
          {
            name: 'lastUsedAt',
            type: 'timestamp',
            isNullable: true,
          },
        ],
      }),
      true,
    );

    // Security Events Table
    await queryRunner.createTable(
      new Table({
        name: 'security_events',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'userId',
            type: 'uuid',
            isNullable: false,
          },
          {
            name: 'type',
            type: 'varchar',
            isNullable: false,
          },
          {
            name: 'description',
            type: 'varchar',
            isNullable: false,
          },
          {
            name: 'ipAddress',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'userAgent',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'location',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'metadata',
            type: 'json',
            isNullable: true,
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'now()',
            isNullable: false,
          },
        ],
      }),
      true,
    );

    // Create Foreign Keys
    await queryRunner.createForeignKey(
      'linked_accounts',
      new TableForeignKey({
        columnNames: ['userId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'users',
        onDelete: 'CASCADE',
      })
    );

    await queryRunner.createForeignKey(
      'security_events',
      new TableForeignKey({
        columnNames: ['userId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'users',
      })
    );

    // Create Indexes
    await queryRunner.createIndex(
      'linked_accounts',
      new TableIndex({
        name: 'IDX_0ba6eb6c390ea493cd072735ed',
        columnNames: ['userId', 'provider'],
        isUnique: true,
      })
    );

    await queryRunner.createIndex(
      'linked_accounts',
      new TableIndex({
        name: 'IDX_7669afff92740c9852c49ae7c6',
        columnNames: ['provider', 'providerId'],
        isUnique: true,
      })
    );

    await queryRunner.createIndex(
      'security_events',
      new TableIndex({
        name: 'idx_security_events_user_id',
        columnNames: ['userId'],
      })
    );

    await queryRunner.createIndex(
      'security_events',
      new TableIndex({
        name: 'idx_security_events_type',
        columnNames: ['type'],
      })
    );

    await queryRunner.createIndex(
      'security_events',
      new TableIndex({
        name: 'idx_security_events_created_at',
        columnNames: ['createdAt'],
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('security_events');
    await queryRunner.dropTable('linked_accounts');
  }
}