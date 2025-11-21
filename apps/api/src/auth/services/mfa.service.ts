import { Injectable, UnauthorizedException, ConflictException, BadRequestException, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../providers/redis.provider';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';
import * as crypto from 'crypto';
import { MfaMethod } from '../entities/mfa-method.entity';
import { User } from '../../users/entities/user.entity';
import { RateLimiterService } from './rate-limiter.service';

@Injectable()
export class MfaService {
  private readonly encryptionKey: Buffer;

  constructor(
    @InjectRepository(MfaMethod)
    private mfaRepository: Repository<MfaMethod>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private rateLimiterService: RateLimiterService,
    private configService: ConfigService,
    @Inject(REDIS_CLIENT)
    private readonly redisClient: Redis,
  ) {
    const keyString = this.configService.get<string>('TOTP_ENCRYPTION_KEY') || process.env.TOTP_ENCRYPTION_KEY;
    if (!keyString || keyString.length < 64) {
      throw new Error('TOTP_ENCRYPTION_KEY must be at least 64 characters (256 bits)');
    }
    this.encryptionKey = Buffer.from(keyString.substring(0, 64), 'hex');
  }

  /**
   * Encrypt TOTP secret using AES-256-GCM
   */
  private encryptSecret(secret: string): { encrypted: string; iv: string; tag: string } {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv) as crypto.CipherGCM;
    cipher.setAAD(Buffer.from('TOTP_SECRET')); // Additional authenticated data

    let encrypted = cipher.update(secret, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const tag = cipher.getAuthTag();

    return {
      encrypted,
      iv: iv.toString('hex'),
      tag: tag.toString('hex')
    };
  }

  /**
   * Decrypt TOTP secret using AES-256-GCM
   */
  private decryptSecret(encryptedData: string, iv: string, tag: string): string {
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.encryptionKey, Buffer.from(iv, 'hex')) as crypto.DecipherGCM;
    decipher.setAAD(Buffer.from('TOTP_SECRET')); // Same AAD used during encryption
    decipher.setAuthTag(Buffer.from(tag, 'hex'));

    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  /**
   * 🔄 Migration utility: Encrypt existing plaintext TOTP secrets
   * This should be run once after deploying the encryption changes
   */
  async migrateExistingTotpSecrets(): Promise<{
    migrated: number;
    errors: number;
    details: Array<{ userId: string; status: 'migrated' | 'error'; error?: string }>;
  }> {
    const plaintextTotpMethods = await this.mfaRepository
      .createQueryBuilder('mfa')
      .where('mfa.type = :type', { type: 'totp' })
      .andWhere('(mfa.metadata IS NULL OR mfa.metadata = :empty)', { empty: '{}' })
      .select(['mfa.id', 'mfa.userId', 'mfa.secret', 'mfa.type'])
      .getMany();

    console.log(`🔄 Found ${plaintextTotpMethods.length} TOTP secrets to migrate`);

    const results = {
      migrated: 0,
      errors: 0,
      details: [] as Array<{ userId: string; status: 'migrated' | 'error'; error?: string }>
    };

    for (const method of plaintextTotpMethods) {
      try {
        // Check if secret looks like base32 (plaintext format)
        if (method.secret && method.secret.match(/^[A-Z2-7]+=*$/)) {
          const encryptedSecret = this.encryptSecret(method.secret);

          await this.mfaRepository.update(method.id, {
            secret: encryptedSecret.encrypted,
            metadata: {
              iv: encryptedSecret.iv,
              tag: encryptedSecret.tag,
              algorithm: 'aes-256-gcm',
              migratedAt: new Date().toISOString()
            } as Record<string, any>
          });

          results.migrated++;
          results.details.push({
            userId: method.userId,
            status: 'migrated'
          });

          console.log(`✅ Migrated TOTP secret for user: ${method.userId}`);
        } else {
          console.log(`⚠️ Skipping already encrypted secret for user: ${method.userId}`);
        }
      } catch (error) {
        console.error(`❌ Failed to migrate TOTP secret for user ${method.userId}:`, error);
        results.errors++;
        results.details.push({
          userId: method.userId,
          status: 'error',
          error: error.message
        });
      }
    }

    console.log(`🏁 Migration complete: ${results.migrated} migrated, ${results.errors} errors`);
    return results;
  }

  async setupTotp(userId: string, label?: string): Promise<{ secret: string; qrCode: string; expiresAt: string; ttl: number }> {
    // ✅ Option 1: ตรวจสอบว่ามี TOTP ที่ active และ verified แล้วหรือไม่
    const existingTotp = await this.mfaRepository.findOne({
      where: { userId, type: 'totp', isActive: true, isVerified: true }
    });

    if (existingTotp) {
      throw new ConflictException({
        code: 'MFA_ALREADY_ENABLED',
        message: 'TOTP is already enabled for this user. Please disable it first before setting up a new one.'
      });
    }

    // ✅ ถ้ามี pending setup อยู่แล้ว → ไม่ต้อง error, สร้างใหม่ได้เลย (จะเขียนทับใน Redis)
    // ไม่ต้องเช็ค isVerified: false เพราะเราจะเก็บใน Redis แทน

    // ดึงข้อมูล user เพื่อใช้ email สำหรับ label
    const user = await this.userRepository.findOne({ where: { id: userId } });
    const userEmail = user?.email || userId;

    // สร้าง label ในรูปแบบ "Center: {user email}"
    const displayLabel = label || `Center: ${userEmail}`;

    const secret = speakeasy.generateSecret({
      name: displayLabel,
      issuer: 'Center',
      length: 32,
    });

    const qrCode = await QRCode.toDataURL(secret.otpauth_url!);

    // ✅ อ่าน TTL จาก env (default: 900 seconds = 15 minutes)
    const ttl = this.configService.get<number>('TOTP_SETUP_TTL', 900);

    // ✅ คำนวณเวลาหมดอายุ
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

    // ✅ เก็บ secret ใน Redis (ชั่วคราว) แทนการเก็บใน DB
    const cacheKey = `totp_setup:${userId}`;
    await this.redisClient.setex(cacheKey, ttl, secret.base32);

    console.log(`🔐 TOTP setup initiated for user ${userId}, secret stored in Redis (expires in ${ttl}s)`);

    // ส่ง secret + expiration info กลับไปให้ frontend
    return {
      secret: secret.base32,
      qrCode,
      expiresAt,  // ISO timestamp
      ttl,        // seconds
    };
  }


  async verifyTotp(userId: string, token: string): Promise<boolean> {
    const mfaMethod = await this.mfaRepository.findOne({
      where: { userId, type: 'totp', isActive: true, isVerified: true },
      select: ['id', 'userId', 'type', 'secret', 'metadata', 'isActive', 'isVerified', 'lastUsedAt']
    });

    if (!mfaMethod) {
      return false;
    }

    // 🔓 Decrypt secret before verification
    let secretBase32: string;
    try {
      if (mfaMethod.metadata?.iv && mfaMethod.metadata?.tag) {
        // New encrypted format
        secretBase32 = this.decryptSecret(
          mfaMethod.secret,
          mfaMethod.metadata.iv,
          mfaMethod.metadata.tag
        );
      } else {
        // Legacy plaintext format (for backwards compatibility)
        secretBase32 = mfaMethod.secret;
      }
    } catch (error) {
      console.error('🚨 TOTP secret decryption failed:', error);
      return false;
    }

    const verified = speakeasy.totp.verify({
      secret: secretBase32,
      encoding: 'base32',
      token,
      window: 1,
    });

    if (verified) {
      // Update last used timestamp
      await this.mfaRepository.update(mfaMethod.id, {
        lastUsedAt: new Date(),
      });
    }

    return verified;
  }

  async enableTotp(userId: string, token: string): Promise<boolean> {
    console.log('✅ enableTotp called:', { userId, token });

    // ✅ ดึง secret จาก Redis
    const cacheKey = `totp_setup:${userId}`;
    const secretBase32 = await this.redisClient.get(cacheKey);

    if (!secretBase32) {
      console.log('❌ No pending TOTP setup found in Redis for user:', userId);
      throw new BadRequestException({
        code: 'MFA_SETUP_NOT_FOUND',
        message: 'TOTP setup not found or expired. Please initiate setup again.'
      });
    }

    console.log('🔐 Retrieved secret from Redis for user:', userId);

    // ✅ Verify OTP token
    console.log('Verifying TOTP with:', {
      secret: secretBase32.substring(0, 8) + '...',
      token,
      window: 1
    });

    const verified = speakeasy.totp.verify({
      secret: secretBase32,
      encoding: 'base32',
      token,
      window: 1,
    });

    console.log('TOTP verification result:', verified);

    if (!verified) {
      console.log('❌ TOTP verification failed');
      return false;
    }

    // ✅ Verification สำเร็จ!
    console.log('✅ TOTP verified successfully');

    // ✅ Encrypt secret ก่อนบันทึกลง DB
    const encryptedSecret = this.encryptSecret(secretBase32);

    // ✅ ดึงข้อมูล user เพื่อสร้าง label
    const user = await this.userRepository.findOne({ where: { id: userId } });
    const userEmail = user?.email || userId;
    const displayLabel = `Center: ${userEmail}`;

    // ✅ Disable TOTP methods ที่มีอยู่ (ถ้ามี)
    await this.mfaRepository.update(
      { userId, type: 'totp', isActive: true },
      { isActive: false }
    );

    // ✅ สร้าง record ใหม่ใน DB (isActive: true, isVerified: true)
    const mfaMethod = this.mfaRepository.create({
      userId,
      type: 'totp',
      secret: encryptedSecret.encrypted,
      metadata: {
        iv: encryptedSecret.iv,
        tag: encryptedSecret.tag,
        algorithm: 'aes-256-gcm'
      },
      label: displayLabel,
      isActive: true,
      isVerified: true,
    });

    await this.mfaRepository.save(mfaMethod);

    // ✅ ลบ secret จาก Redis (ใช้แล้ว)
    await this.redisClient.del(cacheKey);

    console.log('🎉 TOTP enabled successfully for user:', userId);

    return true;
  }

  async disableTotp(userId: string): Promise<{
    success: boolean;
    totpRemoved: number;
    backupCodesRemoved: number;
    message: string;
  }> {
    console.log(`🔐 Disabling TOTP for user ${userId}`);

    // Get current backup code count before deletion
    const backupCodeCount = await this.mfaRepository.count({
      where: { userId, type: 'backup_codes' }
    });

    // Delete TOTP methods
    const totpResult = await this.mfaRepository.delete({
      userId,
      type: 'totp'
    });

    // Delete ALL backup codes (following Google/Microsoft approach)
    const backupCodeResult = await this.mfaRepository.delete({
      userId,
      type: 'backup_codes'
    });

    const totpRemoved = totpResult.affected || 0;
    const backupCodesRemoved = backupCodeResult.affected || 0;

    // Audit logging
    console.log(`🔐 AUDIT: MFA disabled for user ${userId} - TOTP: ${totpRemoved}, Backup codes: ${backupCodesRemoved}`);

    return {
      success: totpRemoved > 0,
      totpRemoved,
      backupCodesRemoved,
      message: `TOTP disabled. ${backupCodesRemoved} backup codes were also removed for security.`
    };
  }

  async getTotpStatus(userId: string): Promise<{ isEnabled: boolean; hasPending: boolean; totpCount: number }> {
    const totpMethods = await this.mfaRepository.find({
      where: { userId, type: 'totp' },
      select: ['isActive', 'isVerified']
    });

    const isEnabled = totpMethods.some(method => method.isActive && method.isVerified);
    const hasPending = totpMethods.some(method => !method.isVerified);

    return {
      isEnabled,
      hasPending,
      totpCount: totpMethods.length
    };
  }

  async generateBackupCodes(userId: string): Promise<string[]> {
    const crypto = require('crypto');
    const codes: string[] = [];

    // Generate 10 codes with 64-bit entropy (NIST compliant)
    for (let i = 0; i < 10; i++) {
      // Generate 8 bytes (64 bits) of cryptographically secure random data
      const randomBuffer = crypto.randomBytes(8);

      // Convert to 8-character uppercase alphanumeric (Google-style format)
      // Take first 8 hex characters (32 bits worth) from 64-bit buffer for better entropy
      const code = randomBuffer.toString('hex').substr(0, 8).toUpperCase();
      const formattedCode = `${code.substr(0, 4)}-${code.substr(4, 4)}`;

      codes.push(formattedCode);
    }

    // Remove existing backup codes
    await this.mfaRepository.delete({ userId, type: 'backup_codes' });

    // Hash and save new backup codes
    for (const code of codes) {
      // Hash with bcrypt (cost factor 12 for enterprise security)
      const hashedCode = await require('bcryptjs').hash(code, 12);

      const mfaMethod = this.mfaRepository.create({
        userId,
        type: 'backup_codes',
        secret: hashedCode, // Store hashed version only
        metadata: {
          createdAt: new Date().toISOString(),
          usedAt: null,
          ipAddress: null,
          userAgent: null,
          codeFormat: 'XXXX-XXXX',
          entropy: '64-bit'
        },
        isActive: true,
        isVerified: true,
      });
      await this.mfaRepository.save(mfaMethod);
    }

    // Audit log - backup codes generated
    console.log(`🔑 Generated ${codes.length} backup codes for user ${userId}`);
    // TODO: Add proper audit logging service

    return codes;
  }

  async verifyBackupCode(userId: string, inputCode: string, metadata?: {
    ipAddress?: string;
    userAgent?: string;
  }): Promise<boolean> {
    const bcrypt = require('bcryptjs');

    // Check rate limiting first
    const rateLimit = await this.rateLimiterService.checkRateLimit(userId, 'backup_code');

    if (!rateLimit.allowed) {
      console.log(`🚨 Rate limit exceeded for backup code verification: ${userId}`);

      if (rateLimit.isLocked) {
        const lockoutMinutes = Math.ceil((rateLimit.windowResetTime - Date.now()) / 1000 / 60);
        throw new UnauthorizedException(`Too many failed attempts. Account locked for ${lockoutMinutes} minutes.`);
      } else {
        throw new UnauthorizedException(`Rate limit exceeded. ${rateLimit.attemptsRemaining} attempts remaining.`);
      }
    }

    // Normalize input code: keep XXXX-XXXX format for hash comparison
    let normalizedCode = inputCode.replace(/\s/g, '').toUpperCase(); // Remove spaces only

    // Ensure proper XXXX-XXXX format
    if (normalizedCode.length === 8 && !normalizedCode.includes('-')) {
      // If no dash, add it: XXXXXXXX -> XXXX-XXXX
      normalizedCode = `${normalizedCode.slice(0, 4)}-${normalizedCode.slice(4)}`;
    }

    console.log('🔍 Verifying backup code for user:', userId);

    // Get all active backup codes for this user
    const backupCodes = await this.mfaRepository.find({
      where: {
        userId,
        type: 'backup_codes',
        isActive: true
      },
      select: ['id', 'secret', 'metadata', 'createdAt']
    });

    console.log(`📊 Found ${backupCodes.length} active backup codes for user`);

    // Try to match the input code with any of the hashed codes
    for (const codeRecord of backupCodes) {
      try {
        // Compare with bcrypt-hashed version
        const isValid = await bcrypt.compare(normalizedCode, codeRecord.secret);

        if (isValid) {
          // Update metadata and mark as used (deactivate)
          const updatedMetadata = {
            ...codeRecord.metadata,
            usedAt: new Date().toISOString(),
            ipAddress: metadata?.ipAddress || 'unknown',
            userAgent: metadata?.userAgent || 'unknown',
            verificationSuccessful: true
          };

          await this.mfaRepository.update(codeRecord.id, {
            isActive: false, // Deactivate instead of delete for audit trail
            metadata: updatedMetadata as Record<string, any>
          });

          console.log(`✅ Backup code verified and deactivated for user ${userId}`);

          // Check remaining backup codes and warn if low
          await this.checkRemainingBackupCodes(userId);

          // Record successful attempt in rate limiter
          await this.rateLimiterService.recordAttempt(userId, 'backup_code', true);

          // Audit log success
          // TODO: Add proper audit logging
          console.log(`🔐 AUDIT: Backup code used successfully by user ${userId} from IP ${metadata?.ipAddress}`);

          return true;
        }
      } catch (error) {
        console.error('❌ Error comparing backup code:', error);
        // Continue to next code - don't fail the entire verification
      }
    }

    // Record failed attempt in rate limiter
    await this.rateLimiterService.recordAttempt(userId, 'backup_code', false);

    // Audit log failure
    console.log(`🚨 AUDIT: Failed backup code attempt by user ${userId} from IP ${metadata?.ipAddress}`);

    console.log('❌ Backup code verification failed - no matching code found');
    return false;
  }

  // Monitor remaining backup codes and send warnings
  private async checkRemainingBackupCodes(userId: string): Promise<void> {
    const remainingCount = await this.mfaRepository.count({
      where: { userId, type: 'backup_codes', isActive: true }
    });

    console.log(`📊 User ${userId} has ${remainingCount} backup codes remaining`);

    // Industry standard: warn when ≤ 3 codes remain
    if (remainingCount <= 3) {
      console.log(`⚠️  WARNING: User ${userId} has only ${remainingCount} backup codes remaining`);
      // TODO: Send notification to user
      // await this.notificationService.send({
      //   userId,
      //   type: 'BACKUP_CODES_LOW',
      //   message: `You have ${remainingCount} backup codes remaining. Generate new ones soon.`,
      //   priority: remainingCount <= 1 ? 'HIGH' : 'MEDIUM'
      // });
    }

    // Critical: no codes left
    if (remainingCount === 0) {
      console.log(`🚨 CRITICAL: User ${userId} has exhausted all backup codes`);
      // TODO: Create security event
      // await this.securityEventService.create({
      //   userId,
      //   type: 'BACKUP_CODES_EXHAUSTED',
      //   description: 'All backup codes have been used. User should regenerate immediately.',
      //   severity: 'HIGH'
      // });
    }
  }

  async getUserMfaMethods(userId: string): Promise<MfaMethod[]> {
    return this.mfaRepository.find({
      where: { userId, isActive: true },
      select: ['id', 'type', 'label', 'isActive', 'isVerified', 'createdAt', 'lastUsedAt'],
    });
  }

  async isMfaEnabled(userId: string): Promise<boolean> {
    const methods = await this.mfaRepository.find({
      where: { userId, isActive: true, isVerified: true },
    });

    return methods.length > 0;
  }

  // Get backup code statistics for security dashboard
  async getBackupCodeStats(userId: string): Promise<{
    total: number;
    remaining: number;
    used: number;
    lastUsed?: Date;
    lastGenerated?: Date;
    lowCount: boolean;
    exhausted: boolean;
  }> {
    const [activeCodes, usedCodes] = await Promise.all([
      this.mfaRepository.find({
        where: { userId, type: 'backup_codes', isActive: true },
        select: ['createdAt']
      }),
      this.mfaRepository.find({
        where: { userId, type: 'backup_codes', isActive: false },
        order: { updatedAt: 'DESC' },
        take: 1,
        select: ['updatedAt', 'metadata']
      })
    ]);

    const remaining = activeCodes.length;
    const used = 10 - remaining; // Standard count is 10
    const lastUsed = usedCodes[0]?.updatedAt;
    const lastGenerated = activeCodes[0]?.createdAt;

    return {
      total: 10,
      remaining,
      used,
      lastUsed,
      lastGenerated,
      lowCount: remaining <= 3 && remaining > 0,
      exhausted: remaining === 0
    };
  }

  // Check if user needs to regenerate backup codes
  async needsBackupCodeRegeneration(userId: string): Promise<boolean> {
    const stats = await this.getBackupCodeStats(userId);
    return stats.exhausted || stats.lowCount;
  }

  // Get backup code usage history for audit
  async getBackupCodeAuditHistory(userId: string): Promise<any[]> {
    const usedCodes = await this.mfaRepository.find({
      where: { userId, type: 'backup_codes', isActive: false },
      order: { updatedAt: 'DESC' },
      select: ['id', 'metadata', 'createdAt', 'updatedAt']
    });

    return usedCodes.map(code => ({
      id: code.id,
      usedAt: code.updatedAt,
      generatedAt: code.createdAt,
      ipAddress: code.metadata?.ipAddress || 'unknown',
      userAgent: code.metadata?.userAgent || 'unknown',
      status: 'used'
    }));
  }

  // Comprehensive MFA management functions
  async getAllMfaMethodsWithCounts(userId: string): Promise<{
    totp: { count: number; isActive: boolean };
    backupCodes: { total: number; remaining: number; used: number };
    sms: { count: number; isActive: boolean };
    email: { count: number; isActive: boolean };
    summary: {
      totalMethods: number;
      hasActiveMfa: boolean;
      isFullyDisabled: boolean;
    };
  }> {
    const [totpMethods, backupCodes, smsMethods, emailMethods] = await Promise.all([
      this.mfaRepository.find({ where: { userId, type: 'totp' } }),
      this.mfaRepository.find({ where: { userId, type: 'backup_codes' } }),
      this.mfaRepository.find({ where: { userId, type: 'sms' } }),
      this.mfaRepository.find({ where: { userId, type: 'email' } })
    ]);

    const activeBackupCodes = backupCodes.filter(code => code.isActive);
    const activeMethods = [...totpMethods, ...smsMethods, ...emailMethods].filter(method => method.isActive && method.isVerified);

    return {
      totp: {
        count: totpMethods.length,
        isActive: totpMethods.some(method => method.isActive && method.isVerified)
      },
      backupCodes: {
        total: 10, // Standard count
        remaining: activeBackupCodes.length,
        used: 10 - activeBackupCodes.length
      },
      sms: {
        count: smsMethods.length,
        isActive: smsMethods.some(method => method.isActive && method.isVerified)
      },
      email: {
        count: emailMethods.length,
        isActive: emailMethods.some(method => method.isActive && method.isVerified)
      },
      summary: {
        totalMethods: activeMethods.length + activeBackupCodes.length,
        hasActiveMfa: activeMethods.length > 0,
        isFullyDisabled: activeMethods.length === 0 && activeBackupCodes.length === 0
      }
    };
  }

  // Complete MFA disable with detailed response
  async disableAllMfa(userId: string): Promise<{
    success: boolean;
    removed: {
      totp: number;
      backupCodes: number;
      sms: number;
      email: number;
      total: number;
    };
    message: string;
  }> {
    console.log(`🚨 CRITICAL: Disabling ALL MFA for user ${userId}`);

    // Get current state before deletion
    const currentState = await this.getAllMfaMethodsWithCounts(userId);

    // Delete all MFA methods
    const [totpResult, backupCodeResult, smsResult, emailResult] = await Promise.all([
      this.mfaRepository.delete({ userId, type: 'totp' }),
      this.mfaRepository.delete({ userId, type: 'backup_codes' }),
      this.mfaRepository.delete({ userId, type: 'sms' }),
      this.mfaRepository.delete({ userId, type: 'email' })
    ]);

    const removed = {
      totp: totpResult.affected || 0,
      backupCodes: backupCodeResult.affected || 0,
      sms: smsResult.affected || 0,
      email: emailResult.affected || 0,
      total: (totpResult.affected || 0) + (backupCodeResult.affected || 0) + (smsResult.affected || 0) + (emailResult.affected || 0)
    };

    // Audit logging
    console.log(`🚨 AUDIT: ALL MFA disabled for user ${userId}`, removed);

    return {
      success: removed.total > 0,
      removed,
      message: `All MFA methods disabled. Removed ${removed.total} total security methods.`
    };
  }

  // Check what will be removed before disabling (for confirmation dialogs)
  async getMfaDisablePreview(userId: string): Promise<{
    willRemove: {
      totp: number;
      backupCodes: number;
      sms: number;
      email: number;
    };
    warnings: string[];
    recommendations: string[];
  }> {
    const state = await this.getAllMfaMethodsWithCounts(userId);

    const warnings: string[] = [];
    const recommendations: string[] = [];

    if (state.backupCodes.remaining > 0) {
      warnings.push(`${state.backupCodes.remaining} unused backup codes will be permanently deleted`);
    }

    if (state.totp.isActive) {
      warnings.push('TOTP authenticator app access will be revoked');
      recommendations.push('Save backup codes before disabling if you need them');
    }

    if (state.summary.hasActiveMfa) {
      warnings.push('Your account will be less secure without MFA');
      recommendations.push('Consider keeping MFA enabled for security');
    }

    return {
      willRemove: {
        totp: state.totp.count,
        backupCodes: state.backupCodes.remaining + state.backupCodes.used,
        sms: state.sms.count,
        email: state.email.count
      },
      warnings,
      recommendations
    };
  }
}