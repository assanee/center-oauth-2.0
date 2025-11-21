import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SecurityEvent } from '../../auth/entities/security-event.entity';

export enum AuditEventType {
  // Authentication events
  LOGIN_SUCCESS = 'login_success',
  LOGIN_FAILED = 'login_failed',
  LOGOUT = 'logout',
  REGISTER = 'register',
  PASSWORD_CHANGE = 'password_change',
  PASSWORD_RESET_REQUEST = 'password_reset_request',
  PASSWORD_RESET_COMPLETE = 'password_reset_complete',

  // MFA events
  MFA_ENABLED = 'mfa_enabled',
  MFA_DISABLED = 'mfa_disabled',
  MFA_CHALLENGE_SUCCESS = 'mfa_challenge_success',
  MFA_CHALLENGE_FAILED = 'mfa_challenge_failed',
  BACKUP_CODES_GENERATED = 'backup_codes_generated',
  BACKUP_CODE_USED = 'backup_code_used',

  // Session events
  SESSION_CREATED = 'session_created',
  SESSION_REVOKED = 'session_revoked',
  SESSION_EXPIRED = 'session_expired',
  SUSPICIOUS_SESSION = 'suspicious_session',

  // OAuth events
  OAUTH_AUTHORIZATION = 'oauth_authorization',
  OAUTH_TOKEN_ISSUED = 'oauth_token_issued',
  OAUTH_TOKEN_REVOKED = 'oauth_token_revoked',
  OAUTH_CLIENT_CREATED = 'oauth_client_created',

  // Account events
  ACCOUNT_LOCKED = 'account_locked',
  ACCOUNT_UNLOCKED = 'account_unlocked',
  ACCOUNT_DELETED = 'account_deleted',
  EMAIL_VERIFIED = 'email_verified',
  PROFILE_UPDATED = 'profile_updated',

  // Social login events
  SOCIAL_ACCOUNT_LINKED = 'social_account_linked',
  SOCIAL_ACCOUNT_UNLINKED = 'social_account_unlinked',
  SOCIAL_LOGIN = 'social_login',

  // Admin events
  ADMIN_ACTION = 'admin_action',
  SECURITY_SETTING_CHANGED = 'security_setting_changed',

  // Security events
  RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
  INVALID_TOKEN = 'invalid_token',
  CSRF_DETECTED = 'csrf_detected',
  XSS_ATTEMPT = 'xss_attempt',
}

export enum AuditSeverity {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

interface AuditLogParams {
  eventType: AuditEventType;
  userId?: string;
  email?: string;
  ipAddress?: string;
  userAgent?: string;
  details?: Record<string, any>;
  severity?: AuditSeverity;
  success?: boolean;
}

@Injectable()
export class AuditLoggerService {
  private readonly logger = new Logger(AuditLoggerService.name);

  constructor(
    @InjectRepository(SecurityEvent)
    private securityEventRepository: Repository<SecurityEvent>,
  ) {}

  async log(params: AuditLogParams): Promise<void> {
    const {
      eventType,
      userId,
      email,
      ipAddress,
      userAgent,
      details = {},
      severity = AuditSeverity.INFO,
      success = true,
    } = params;

    try {
      // Create security event in database
      const securityEvent = this.securityEventRepository.create({
        userId: userId || 'anonymous',
        type: eventType,
        description: `${eventType} - ${email || 'unknown user'}`,
        ipAddress,
        userAgent,
        metadata: {
          ...details,
          email,
          severity,
          success,
          timestamp: new Date().toISOString(),
        },
      });

      await this.securityEventRepository.save(securityEvent);

      // Log to console for monitoring systems
      const logMessage = `[AUDIT] ${eventType} | User: ${email || userId || 'anonymous'} | IP: ${ipAddress} | Success: ${success}`;

      switch (severity) {
        case AuditSeverity.CRITICAL:
          this.logger.error(logMessage, JSON.stringify(details));
          break;
        case AuditSeverity.ERROR:
          this.logger.error(logMessage, JSON.stringify(details));
          break;
        case AuditSeverity.WARNING:
          this.logger.warn(logMessage, JSON.stringify(details));
          break;
        default:
          this.logger.log(logMessage);
      }
    } catch (error) {
      // Never fail the main operation due to audit logging errors
      this.logger.error(`Failed to create audit log: ${error.message}`);
    }
  }

  // Convenience methods for common events
  async logLogin(userId: string, email: string, ipAddress?: string, userAgent?: string, success?: boolean): Promise<void> {
    await this.log({
      eventType: success ? AuditEventType.LOGIN_SUCCESS : AuditEventType.LOGIN_FAILED,
      userId,
      email,
      ipAddress,
      userAgent,
      severity: success ? AuditSeverity.INFO : AuditSeverity.WARNING,
      success,
    });
  }

  async logMfaEvent(eventType: AuditEventType, userId: string, email: string, ipAddress: string, details?: Record<string, any>): Promise<void> {
    await this.log({
      eventType,
      userId,
      email,
      ipAddress,
      details,
      severity: AuditSeverity.INFO,
    });
  }

  async logAccountLocked(
    userId: string,
    email: string,
    ipAddress: string,
    reason: string,
    userAgent?: string,
    failedAttempts?: number,
    lockoutDurationMinutes?: number
  ): Promise<void> {
    await this.log({
      eventType: AuditEventType.ACCOUNT_LOCKED,
      userId,
      email,
      ipAddress,
      userAgent,
      details: {
        reason,
        failedAttempts,
        lockoutDurationMinutes,
        lockedAt: new Date().toISOString(),
        unlockAt: lockoutDurationMinutes
          ? new Date(Date.now() + lockoutDurationMinutes * 60 * 1000).toISOString()
          : undefined
      },
      severity: AuditSeverity.WARNING,
    });
  }

  async logAccountUnlocked(userId: string, email: string, reason: 'automatic' | 'manual', adminUserId?: string): Promise<void> {
    await this.log({
      eventType: AuditEventType.ACCOUNT_UNLOCKED,
      userId,
      email,
      details: {
        reason,
        adminUserId,
        unlockedAt: new Date().toISOString()
      },
      severity: AuditSeverity.INFO,
    });
  }

  async logSuspiciousActivity(eventType: AuditEventType, userId: string | undefined, ipAddress: string, details: Record<string, any>): Promise<void> {
    await this.log({
      eventType,
      userId,
      ipAddress,
      details,
      severity: AuditSeverity.CRITICAL,
      success: false,
    });
  }

  async logAdminAction(adminUserId: string, adminEmail: string, action: string, targetUserId?: string, details?: Record<string, any>): Promise<void> {
    await this.log({
      eventType: AuditEventType.ADMIN_ACTION,
      userId: adminUserId,
      email: adminEmail,
      details: {
        action,
        targetUserId,
        ...details,
      },
      severity: AuditSeverity.INFO,
    });
  }

  async logOAuthEvent(eventType: AuditEventType, userId: string, clientId: string, scope: string, ipAddress: string): Promise<void> {
    await this.log({
      eventType,
      userId,
      ipAddress,
      details: { clientId, scope },
      severity: AuditSeverity.INFO,
    });
  }
}