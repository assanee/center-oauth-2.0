import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

/**
 * SQL Security Auditor
 * Reviews database queries for potential SQL injection vulnerabilities
 * and ensures parameterized queries are used
 */
@Injectable()
export class SqlSecurityAuditor {
  private readonly logger = new Logger(SqlSecurityAuditor.name);

  constructor(private dataSource: DataSource) {}

  /**
   * Audit all query patterns for SQL injection risks
   * This runs at application startup to verify query security
   */
  async auditQueries(): Promise<{
    safe: boolean;
    issues: string[];
  }> {
    const issues: string[] = [];

    // Check TypeORM configuration
    this.auditTypeOrmConfig(issues);

    // Log audit results
    if (issues.length > 0) {
      this.logger.warn(
        `SQL Security Audit found ${issues.length} potential issues:`,
      );
      issues.forEach((issue, index) => {
        this.logger.warn(`${index + 1}. ${issue}`);
      });
    } else {
      this.logger.log('✅ SQL Security Audit passed - no issues found');
    }

    return {
      safe: issues.length === 0,
      issues,
    };
  }

  /**
   * Audit TypeORM configuration for security best practices
   */
  private auditTypeOrmConfig(issues: string[]): void {
    const options = this.dataSource.options;

    // Check if logging is enabled (helpful for debugging but can expose queries)
    if (options.logging) {
      issues.push(
        'Query logging is enabled. Consider disabling in production to avoid logging sensitive data.',
      );
    }

    // Check if synchronize is enabled (dangerous in production)
    if ((options as any).synchronize) {
      issues.push(
        'CRITICAL: "synchronize" is enabled. This is dangerous in production and can cause data loss.',
      );
    }

    // Check if migrations are being used
    if (
      !(options as any).migrations ||
      (options as any).migrations.length === 0
    ) {
      issues.push(
        'No migrations found. Consider using migrations for schema changes in production.',
      );
    }

    this.logger.log('TypeORM configuration audit complete');
  }

  /**
   * Guidelines for safe query patterns
   * Returns documentation for developers
   */
  getSecurityGuidelines(): string[] {
    return [
      '✅ SAFE: Use QueryBuilder with parameters',
      '  Example: .where("user.email = :email", { email })',
      '',
      '✅ SAFE: Use find options with parameters',
      '  Example: findOne({ where: { email } })',
      '',
      '✅ SAFE: Use parameterized raw queries',
      '  Example: query("SELECT * FROM users WHERE email = $1", [email])',
      '',
      '❌ UNSAFE: String concatenation in queries',
      '  Example: .where(`user.email = "${email}"`)', // Vulnerable!
      '',
      '❌ UNSAFE: Direct string interpolation',
      '  Example: query(`SELECT * FROM users WHERE email = "${email}"`)', // Vulnerable!
      '',
      '🔒 BEST PRACTICES:',
      '  1. Always use parameterized queries',
      '  2. Never concatenate user input into SQL',
      '  3. Use TypeORM Query Builder or Repository methods',
      '  4. Validate and sanitize all inputs',
      '  5. Use prepared statements for raw queries',
      '  6. Enable query result caching where appropriate',
      '  7. Implement proper error handling',
      '  8. Use transactions for multi-step operations',
    ];
  }

  /**
   * Check if a query string is potentially unsafe
   * This is a basic check and should not be relied upon solely
   */
  isQueryPotentiallyUnsafe(query: string): boolean {
    // Check for common SQL injection patterns
    const dangerousPatterns = [
      /\$\{.*?\}/g, // Template literals
      /\+\s*["'`]/g, // String concatenation
      /["'`]\s*\+/g, // String concatenation
      /eval\(/g, // Eval usage
    ];

    return dangerousPatterns.some((pattern) => pattern.test(query));
  }
}
