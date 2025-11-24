import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Add performance indexes to frequently queried columns
 *
 * This migration adds indexes to improve query performance across all tables.
 * Indexes are carefully selected based on:
 * - Common query patterns in authentication and OAuth flows
 * - Foreign key lookups
 * - Filtering by status fields (isActive, isVerified)
 * - Time-based queries (expiresAt, createdAt)
 */
export class AddPerformanceIndexes1700000000000 implements MigrationInterface {
  name = 'AddPerformanceIndexes1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Users table indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_users_email" ON "users" ("email");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_users_created_at" ON "users" ("createdAt");
    `);

    // Sessions table indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_sessions_user_id" ON "sessions" ("userId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_sessions_expires_at" ON "sessions" ("expiresAt");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_sessions_refresh_token" ON "sessions" ("refreshToken");
    `);

    // Linked accounts table indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_linked_accounts_user_id" ON "linked_accounts" ("userId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_linked_accounts_provider" ON "linked_accounts" ("provider");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_linked_accounts_provider_id" ON "linked_accounts" ("providerId");
    `);

    // MFA methods table indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_mfa_methods_user_id" ON "mfa_methods" ("userId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_mfa_methods_type" ON "mfa_methods" ("type");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_mfa_methods_is_active" ON "mfa_methods" ("isActive");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_mfa_methods_user_type_active" ON "mfa_methods" ("userId", "type", "isActive");
    `);

    // OAuth clients table indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_oauth_clients_client_id" ON "oauth_clients" ("clientId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_oauth_clients_owner_id" ON "oauth_clients" ("ownerId");
    `);

    // OAuth codes table indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_oauth_codes_code" ON "oauth_codes" ("code");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_oauth_codes_user_id" ON "oauth_codes" ("userId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_oauth_codes_expires_at" ON "oauth_codes" ("expiresAt");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_oauth_codes_used" ON "oauth_codes" ("used");
    `);

    // OAuth device codes table indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_oauth_device_codes_device_code" ON "oauth_device_codes" ("deviceCode");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_oauth_device_codes_user_code" ON "oauth_device_codes" ("userCode");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_oauth_device_codes_expires_at" ON "oauth_device_codes" ("expiresAt");
    `);

    // Revoked tokens table indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_revoked_tokens_token_hash" ON "revoked_tokens" ("tokenHash");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_revoked_tokens_expires_at" ON "revoked_tokens" ("expiresAt");
    `);

    // Security events table indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_security_events_user_id" ON "security_events" ("userId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_security_events_type" ON "security_events" ("type");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_security_events_created_at" ON "security_events" ("createdAt");
    `);

    // MFA challenges table indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_mfa_challenges_challenge_id" ON "mfa_challenges" ("challengeId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_mfa_challenges_expires_at" ON "mfa_challenges" ("expiresAt");
    `);

    // MFA login challenges table indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_mfa_login_challenges_token" ON "mfa_login_challenges" ("token");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_mfa_login_challenges_user_id" ON "mfa_login_challenges" ("userId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_mfa_login_challenges_expires_at" ON "mfa_login_challenges" ("expiresAt");
    `);

    console.log('✅ Performance indexes created successfully');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop all indexes in reverse order
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_mfa_login_challenges_expires_at"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_mfa_login_challenges_user_id"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_mfa_login_challenges_token"`,
    );

    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_mfa_challenges_expires_at"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_mfa_challenges_challenge_id"`,
    );

    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_security_events_created_at"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_security_events_type"`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_security_events_user_id"`,
    );

    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_revoked_tokens_expires_at"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_revoked_tokens_token_hash"`,
    );

    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_oauth_device_codes_expires_at"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_oauth_device_codes_user_code"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_oauth_device_codes_device_code"`,
    );

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_oauth_codes_used"`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_oauth_codes_expires_at"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_oauth_codes_user_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_oauth_codes_code"`);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_oauth_clients_owner_id"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_oauth_clients_client_id"`,
    );

    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_mfa_methods_user_type_active"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_mfa_methods_is_active"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_mfa_methods_type"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_mfa_methods_user_id"`);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_linked_accounts_provider_id"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_linked_accounts_provider"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_linked_accounts_user_id"`,
    );

    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_sessions_refresh_token"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_sessions_expires_at"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_sessions_user_id"`);

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_users_created_at"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_users_email"`);

    console.log('✅ Performance indexes dropped successfully');
  }
}
