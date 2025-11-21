import { MigrationInterface, QueryRunner, Table, Index } from 'typeorm';

export class CreateMfaChallengeTable1700000004 implements MigrationInterface {
  name = 'CreateMfaChallengeTable1700000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'mfa_challenges',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'gen_random_uuid()',
          },
          {
            name: 'userId',
            type: 'uuid',
            isNullable: false,
          },
          {
            name: 'token',
            type: 'varchar',
            length: '255',
            isUnique: true,
            isNullable: false,
          },
          {
            name: 'context',
            type: 'jsonb',
            default: '{}',
          },
          {
            name: 'completed',
            type: 'boolean',
            default: false,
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

    // Create indexes using SQL
    await queryRunner.query(`CREATE INDEX "IDX_mfa_challenges_userId" ON "mfa_challenges" ("userId")`);
    await queryRunner.query(`CREATE INDEX "IDX_mfa_challenges_token" ON "mfa_challenges" ("token")`);
    await queryRunner.query(`CREATE INDEX "IDX_mfa_challenges_expiresAt" ON "mfa_challenges" ("expiresAt")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('mfa_challenges');
  }
}