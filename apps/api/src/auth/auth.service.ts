import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not, LessThan } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import * as geoip from 'geoip-lite';
import { User } from '../users/entities/user.entity';
import { Session } from './entities/session.entity';
import { LinkedAccount } from './entities/linked-account.entity';
import { SecurityEvent } from './entities/security-event.entity';
import { LoginDto, RegisterDto } from './dto';
import { JwtRsaService } from './services/jwt-rsa.service';
import { MfaService } from './services/mfa.service';
import { AuditLoggerService, AuditEventType } from '../common/services/audit-logger.service';
import { MfaLoginChallenge } from './entities/mfa-login-challenge.entity';
import { SendGridEmailService } from '../notifications/sendgrid-email.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Session)
    private sessionRepository: Repository<Session>,
    @InjectRepository(LinkedAccount)
    private linkedAccountRepository: Repository<LinkedAccount>,
    @InjectRepository(SecurityEvent)
    private securityEventRepository: Repository<SecurityEvent>,
    @InjectRepository(MfaLoginChallenge)
    private mfaLoginChallengeRepository: Repository<MfaLoginChallenge>,
    private jwtRsaService: JwtRsaService,
    private mfaService: MfaService,
    private auditLogger: AuditLoggerService,
    private emailService: SendGridEmailService,
  ) {}

  async register(registerDto: RegisterDto): Promise<{ user: User; tokens: any }> {
    const { email, password, displayName, firstName, lastName } = registerDto;

    // Check if user exists
    const existingUser = await this.userRepository.findOne({ where: { email } });
    if (existingUser) {
      throw new UnauthorizedException('User already exists');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create user
    const user = this.userRepository.create({
      email,
      password: hashedPassword,
      displayName,
      firstName,
      lastName,
    });

    const savedUser = await this.userRepository.save(user);

    // Generate tokens
    const tokens = await this.generateTokens(savedUser);

    // Send welcome email and verification email (non-blocking)
    const userName = displayName || firstName || 'User';
    this.sendWelcomeAndVerificationEmails(email, userName).catch((error) => {
      this.logger.error(`Failed to send welcome/verification emails to ${email}:`, error);
    });

    // Remove password from response
    delete savedUser.password;

    return { user: savedUser, tokens };
  }

  private async sendWelcomeAndVerificationEmails(email: string, name: string): Promise<void> {
    try {
      // Send welcome email
      await this.emailService.sendWelcomeEmail(email, name);
      this.logger.log(`Welcome email sent to ${email}`);

      // Generate verification token (24 hours expiry)
      const verificationToken = await this.jwtRsaService.signVerificationToken(email);

      // Send verification email
      await this.emailService.sendVerificationEmail(email, verificationToken);
      this.logger.log(`Verification email sent to ${email}`);
    } catch (error) {
      // Log error but don't throw (emails are non-critical for registration)
      this.logger.error(`Email sending failed for ${email}:`, error);
      throw error; // Re-throw to be caught by the caller
    }
  }

  async verifyEmail(token: string): Promise<void> {
    try {
      // Verify and decode the token
      const payload = await this.jwtRsaService.verifyToken(token);

      // Check if token scope is for email verification
      if (payload.scope !== 'email_verification') {
        throw new UnauthorizedException('Invalid verification token');
      }

      // Find user by email
      const user = await this.userRepository.findOne({
        where: { email: payload.email },
      });

      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      // Check if already verified
      if (user.emailVerified) {
        this.logger.log(`Email already verified for ${user.email}`);
        return; // Already verified, no need to update
      }

      // Update user email verification status
      user.emailVerified = true;
      await this.userRepository.save(user);

      this.logger.log(`Email verified successfully for ${user.email}`);

      // Log audit event
      await this.auditLogger.log({
        eventType: AuditEventType.EMAIL_VERIFIED,
        userId: user.id,
        email: user.email,
        details: { verified_at: new Date() },
        success: true,
      });
    } catch (error) {
      this.logger.error(`Email verification failed:`, error);
      throw new UnauthorizedException('Invalid or expired verification token');
    }
  }

  async forgotPassword(email: string): Promise<void> {
    try {
      // Find user by email
      const user = await this.userRepository.findOne({
        where: { email },
      });

      // Don't reveal if user exists or not for security
      if (!user) {
        this.logger.log(`Password reset requested for non-existent email: ${email}`);
        return; // Silently succeed
      }

      // Generate password reset token (1 hour expiry)
      const resetToken = await this.jwtRsaService.signPasswordResetToken(email);

      // Send password reset email
      await this.emailService.sendPasswordResetEmail(email, resetToken);
      this.logger.log(`Password reset email sent to ${email}`);

      // Log audit event
      await this.auditLogger.log({
        eventType: AuditEventType.PASSWORD_RESET_REQUEST,
        userId: user.id,
        email: user.email,
        details: { requested_at: new Date() },
        success: true,
      });
    } catch (error) {
      this.logger.error(`Forgot password failed for ${email}:`, error);
      // Don't throw error to prevent email enumeration
    }
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    try {
      // Verify and decode the token
      const payload = await this.jwtRsaService.verifyToken(token);

      // Check if token scope is for password reset
      if (payload.scope !== 'password_reset') {
        throw new UnauthorizedException('Invalid password reset token');
      }

      // Find user by email
      const user = await this.userRepository.findOne({
        where: { email: payload.email },
        select: ['id', 'email', 'password'],
      });

      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      // Hash new password
      const hashedPassword = await bcrypt.hash(newPassword, 12);

      // Update user password
      user.password = hashedPassword;

      // Reset failed login attempts
      user.failedLoginAttempts = 0;
      user.lockedUntil = undefined;

      await this.userRepository.save(user);

      this.logger.log(`Password reset successfully for ${user.email}`);

      // Revoke all existing sessions for security
      await this.sessionRepository.update(
        { userId: user.id },
        { isActive: false }
      );

      // Log audit event
      await this.auditLogger.log({
        eventType: AuditEventType.PASSWORD_RESET_COMPLETE,
        userId: user.id,
        email: user.email,
        details: { reset_at: new Date() },
        success: true,
      });
    } catch (error) {
      this.logger.error(`Password reset failed:`, error);
      throw new UnauthorizedException('Invalid or expired password reset token');
    }
  }

  async login(loginDto: LoginDto, ipAddress?: string, userAgent?: string): Promise<{ user: User; tokens?: any; mfaRequired?: boolean; mfaToken?: string }> {
    const { email, password } = loginDto;
    
    const user = await this.userRepository.findOne({
      where: { email },
      select: ['id', 'email', 'password', 'displayName', 'status', 'failedLoginAttempts', 'lockedUntil']
    });

    if (!user || !await bcrypt.compare(password, user.password)) {
      // Increment failed login attempts
      if (user) {
        await this.incrementFailedLoginAttempts(user, ipAddress, userAgent);
        await this.auditLogger.logLogin(user.id, email, ipAddress, userAgent, false);
      } else {
        await this.auditLogger.log({
          eventType: AuditEventType.LOGIN_FAILED,
          email,
          ipAddress,
          userAgent,
          details: { reason: 'user_not_found' },
          success: false,
        });
      }
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check account status
    if (user.status !== 'active') {
      throw new UnauthorizedException(`Account is ${user.status}`);
    }

    // Check if account is locked
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException('Account is temporarily locked');
    }

    // Check if MFA is enabled for user
    const mfaEnabled = await this.mfaService.isMfaEnabled(user.id);

    if (mfaEnabled) {
      // Create MFA challenge token
      const mfaToken = await this.createMfaToken(user.id, ipAddress, userAgent);

      // Don't reset failed login attempts yet - wait for MFA verification
      // Remove password from response
      delete user.password;

      return {
        user,
        mfaRequired: true,
        mfaToken
      };
    }

    // Reset failed login attempts on successful login
    if (user.failedLoginAttempts > 0) {
      const wasLocked = user.lockedUntil && user.lockedUntil > new Date();

      await this.userRepository.update(user.id, {
        failedLoginAttempts: 0,
        lockedUntil: undefined,
        lastLoginAt: new Date(),
      });

      // Log automatic unlock if account was locked
      if (wasLocked) {
        await this.auditLogger.logAccountUnlocked(user.id, user.email, 'automatic');
      }
    } else {
      await this.userRepository.update(user.id, {
        lastLoginAt: new Date(),
      });
    }

    // Generate tokens
    const tokens = await this.generateTokens(user, ipAddress, userAgent);

    // Audit log successful login
    await this.auditLogger.logLogin(user.id, email, ipAddress, userAgent, true);

    // Remove password from response
    delete user.password;

    return { user, tokens };
  }

  async refreshToken(refreshToken: string, ipAddress?: string, userAgent?: string): Promise<{ tokens: any }> {
    try {
      // Find all active sessions to compare with bcrypt
      // IMPORTANT: Must explicitly select refreshToken field (it has select: false)
      const sessions = await this.sessionRepository
        .createQueryBuilder('session')
        .addSelect('session.refreshToken')
        .where('session.isActive = :isActive', { isActive: true })
        .leftJoinAndSelect('session.user', 'user')
        .getMany();

      // Find matching session using bcrypt.compare
      let validSession: any = null;
      for (const session of sessions) {
        if (session.refreshToken && await bcrypt.compare(refreshToken, session.refreshToken)) {
          validSession = session;
          break;
        }
      }

      if (!validSession || validSession.expiresAt < new Date()) {
        // Log suspicious refresh token attempts
        console.log('🚨 SECURITY: Invalid refresh token attempt');
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Generate new tokens
      const tokens = await this.generateTokens(validSession.user, ipAddress, userAgent);

      // Update session with new refresh token and tracking info
      validSession.refreshToken = await bcrypt.hash(tokens.refreshToken, 10);
      validSession.lastUsedAt = new Date();
      if (ipAddress) validSession.ipAddress = ipAddress;
      if (userAgent) validSession.userAgent = userAgent;
      await this.sessionRepository.save(validSession);

      return { tokens };
    } catch (error) {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async logout(refreshToken: string): Promise<void> {
    try {
      console.log('🔐 [LOGOUT] Logout requested');

      // Decode refresh token to get session_id
      const decoded = this.jwtRsaService.verifyRefreshToken(refreshToken);
      console.log('✅ Token decoded, session_id:', decoded.session_id);

      if (!decoded.session_id) {
        console.log('🚨 SECURITY: Logout refresh token missing session_id');
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Find the specific session by ID
      console.log('🔍 Looking for session:', decoded.session_id);
      const session = await this.sessionRepository
        .createQueryBuilder('session')
        .addSelect('session.refreshToken')
        .where('session.id = :id', { id: decoded.session_id })
        .andWhere('session.isActive = :isActive', { isActive: true })
        .getOne();

      if (!session) {
        console.log('⚠️  Session not found or already inactive');
        return; // Allow logout even if session not found
      }

      console.log('✅ Session found:', session.id);
      console.log('   Session has hash:', session.refreshToken ? 'YES' : 'NO');

      // Verify refresh token matches session's hashed token
      if (!session.refreshToken) {
        console.log('⚠️  Session has no refresh token hash');
        throw new UnauthorizedException('Invalid session state');
      }

      console.log('🔍 Comparing refresh token with stored hash...');
      const isValid = await bcrypt.compare(refreshToken, session.refreshToken);
      console.log('   bcrypt.compare result:', isValid);

      if (!isValid) {
        console.log('🚨 SECURITY: Logout refresh token does not match stored hash');
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Mark session as inactive
      await this.sessionRepository.update(
        { id: session.id },
        { isActive: false }
      );

      // Audit log
      console.log(`🔐 AUDIT: User ${session.userId} logged out, session ${session.id} terminated`);
    } catch (error) {
      console.error('Logout error:', error);
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      // Ignore other errors when logging out - still allow client to clear local tokens
    }
  }

  private async generateTokens(user: User, ipAddress?: string, userAgent?: string) {
    // Get location from IP
    const location = await this.getLocationFromIp(ipAddress);

    // Get OS from User-Agent
    const os = this.getOperatingSystem(userAgent);

    // Create session first to get session ID
    const session = this.sessionRepository.create({
      userId: user.id,
      refreshToken: '', // Will be updated after token generation
      expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000), // 2 hours (security-hardened)
      ipAddress,
      userAgent,
      location,
      os,
      lastUsedAt: new Date(),
    });

    const savedSession = await this.sessionRepository.save(session);

    // Include session ID in JWT payload for current session detection
    const payload = {
      user_id: user.id,
      sub: user.id,
      email: user.email,
      scope: 'profile email',
      session_id: savedSession.id,
    };

    const accessToken = await this.jwtRsaService.signAccessToken(payload);
    const refreshToken = await this.jwtRsaService.signRefreshToken({
      user_id: user.id,
      sub: user.id,
      type: 'refresh',
      session_id: savedSession.id,
    });

    // Update session with hashed refresh token
    savedSession.refreshToken = await bcrypt.hash(refreshToken, 10);
    await this.sessionRepository.save(savedSession);

    return { accessToken, refreshToken };
  }

  private async incrementFailedLoginAttempts(user: User, ipAddress?: string, userAgent?: string): Promise<void> {
    const failedAttempts = user.failedLoginAttempts + 1;
    const updateData: any = { failedLoginAttempts: failedAttempts };

    // Lock account after 5 failed attempts for 15 minutes
    const lockoutDurationMinutes = 15;
    if (failedAttempts >= 5) {
      updateData.lockedUntil = new Date(Date.now() + lockoutDurationMinutes * 60 * 1000);

      // Enhanced audit log with detailed lockout information
      await this.auditLogger.logAccountLocked(
        user.id,
        user.email,
        ipAddress || 'unknown',
        `Account locked due to ${failedAttempts} failed login attempts`,
        userAgent,
        failedAttempts,
        lockoutDurationMinutes
      );
    }

    await this.userRepository.update(user.id, updateData);
  }

  async socialLogin(socialProfile: any, provider: 'google' | 'facebook' | 'apple', ipAddress?: string, userAgent?: string): Promise<{ user: User; tokens?: any; linkedAccounts?: LinkedAccount[]; mfaRequired?: boolean; mfaToken?: string }> {
    const providerId = socialProfile[`${provider}Id`] || socialProfile.id || socialProfile.sub;

    // Check if this social account is already linked
    let linkedAccount = await this.linkedAccountRepository.findOne({
      where: { provider, providerId },
      relations: ['user']
    });

    let user: User;

    if (linkedAccount) {
      // Existing social account - use linked user
      user = linkedAccount.user;

      // Update linked account info
      await this.linkedAccountRepository.update(linkedAccount.id, {
        displayName: socialProfile.displayName || socialProfile.name,
        avatarUrl: socialProfile.picture || socialProfile.avatar,
        lastUsedAt: new Date(),
      });
    } else {
      // New social account - check if user exists with same email
      const existingUser = await this.userRepository.findOne({
        where: { email: socialProfile.email }
      });

      if (!existingUser) {
        // Create new user
        user = this.userRepository.create({
          email: socialProfile.email,
          displayName: socialProfile.displayName || socialProfile.name || socialProfile.email,
          firstName: socialProfile.firstName,
          lastName: socialProfile.lastName,
          avatarUrl: socialProfile.picture || socialProfile.avatar,
          emailVerified: true,
          lastLoginAt: new Date(),
        });
        user = await this.userRepository.save(user);
      } else {
        user = existingUser;
      }

      // Create linked account
      const newLinkedAccount = this.linkedAccountRepository.create({
        userId: user.id,
        provider,
        providerId,
        email: socialProfile.email,
        displayName: socialProfile.displayName || socialProfile.name,
        avatarUrl: socialProfile.picture || socialProfile.avatar,
        isPrimary: false, // Will be set to primary if it's the first account
        lastUsedAt: new Date(),
      });

      await this.linkedAccountRepository.save(newLinkedAccount);
    }

    // Update user's last login
    await this.userRepository.update(user.id, {
      lastLoginAt: new Date(),
    });

    // Check account status
    if (user.status !== 'active') {
      throw new UnauthorizedException(`Account is ${user.status}`);
    }

    // Check if MFA is enabled for user (same as email/password login)
    const mfaEnabled = await this.mfaService.isMfaEnabled(user.id);

    if (mfaEnabled) {
      // Create MFA challenge token
      const mfaToken = await this.createMfaToken(user.id, ipAddress, userAgent);

      // Remove password from response
      delete user.password;

      return {
        user,
        mfaRequired: true,
        mfaToken
      };
    }

    // Get all linked accounts for this user
    const linkedAccounts = await this.linkedAccountRepository.find({
      where: { userId: user.id, isActive: true },
      order: { isPrimary: 'DESC', lastUsedAt: 'DESC' }
    });

    // Generate tokens (only if MFA not required)
    const tokens = await this.generateTokens(user, ipAddress, userAgent);

    // Remove password from response
    delete user.password;

    return { user, tokens, linkedAccounts };
  }

  // Multi-account management methods
  async getUserLinkedAccounts(userId: string): Promise<LinkedAccount[]> {
    return this.linkedAccountRepository.find({
      where: { userId, isActive: true },
      order: { isPrimary: 'DESC', lastUsedAt: 'DESC' }
    });
  }

  async linkSocialAccount(userId: string, socialProfile: any, provider: 'google' | 'facebook' | 'apple'): Promise<LinkedAccount> {
    const providerId = socialProfile[`${provider}Id`] || socialProfile.id || socialProfile.sub;

    // Check if this social account is already linked to another user
    const existingLink = await this.linkedAccountRepository.findOne({
      where: { provider, providerId }
    });

    if (existingLink && existingLink.userId !== userId) {
      throw new UnauthorizedException('This social account is already linked to another user');
    }

    if (existingLink) {
      throw new UnauthorizedException('This social account is already linked to your account');
    }

    // Create new linked account
    const linkedAccount = this.linkedAccountRepository.create({
      userId,
      provider,
      providerId,
      email: socialProfile.email,
      displayName: socialProfile.displayName || socialProfile.name,
      avatarUrl: socialProfile.picture || socialProfile.avatar,
      isPrimary: false,
      lastUsedAt: new Date(),
    });

    return this.linkedAccountRepository.save(linkedAccount);
  }

  async unlinkSocialAccount(userId: string, linkedAccountId: string): Promise<void> {
    const linkedAccount = await this.linkedAccountRepository.findOne({
      where: { id: linkedAccountId, userId }
    });

    if (!linkedAccount) {
      throw new UnauthorizedException('Linked account not found');
    }

    if (linkedAccount.isPrimary) {
      throw new UnauthorizedException('Cannot unlink primary account');
    }

    await this.linkedAccountRepository.update(linkedAccountId, { isActive: false });
  }

  async setPrimaryAccount(userId: string, linkedAccountId: string): Promise<void> {
    // Remove primary status from all accounts
    await this.linkedAccountRepository.update(
      { userId, isPrimary: true },
      { isPrimary: false }
    );

    // Set new primary account
    await this.linkedAccountRepository.update(linkedAccountId, { isPrimary: true });
  }

  // Session Management Methods
  async getUserSessions(userId: string, currentSessionId?: string): Promise<any[]> {
    const sessions = await this.sessionRepository.find({
      where: { userId, isActive: true },
      order: { lastUsedAt: 'DESC' }
    });

    // Map sessions - location and os are already stored in database
    return sessions.map((session) => ({
      id: session.id,
      deviceName: this.getDeviceName(session.userAgent),
      deviceType: this.getDeviceType(session.userAgent),
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
      location: session.location || 'Unknown', // Use stored location
      os: session.os || 'Unknown', // Use stored OS
      current: currentSessionId ? session.id === currentSessionId : false,
      createdAt: session.createdAt,
      lastUsedAt: session.lastUsedAt || session.updatedAt
    }));
  }

  async terminateSession(userId: string, sessionId: string): Promise<void> {
    await this.sessionRepository.update(
      { id: sessionId, userId },
      { isActive: false }
    );
  }

  async terminateOtherSessions(userId: string, currentSessionId?: string): Promise<void> {
    // Build query conditions
    const conditions: any = {
      userId,
      isActive: true,
    };

    // Exclude current session if provided
    if (currentSessionId) {
      conditions.id = Not(currentSessionId);
    }

    // Update all matching sessions to inactive
    const result = await this.sessionRepository.update(conditions, { isActive: false });

    // Log for audit
    console.log(`🔐 AUDIT: User ${userId} terminated ${result.affected || 0} other session(s)`);
  }

  // Security Events Methods
  async createSecurityEvent(userId: string, type: string, description: string, ipAddress?: string, userAgent?: string, metadata?: any): Promise<void> {
    const securityEvent = this.securityEventRepository.create({
      userId,
      type,
      description,
      ipAddress,
      userAgent,
      metadata
    });

    await this.securityEventRepository.save(securityEvent);
  }

  async getSecurityEvents(userId: string, limit: number = 50): Promise<SecurityEvent[]> {
    return this.securityEventRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit
    });
  }

  // Helper methods for device detection
  private getDeviceName(userAgent?: string): string {
    if (!userAgent) return 'Unknown Device';

    if (userAgent.includes('Chrome')) return 'Chrome Browser';
    if (userAgent.includes('Firefox')) return 'Firefox Browser';
    if (userAgent.includes('Safari')) return 'Safari Browser';
    if (userAgent.includes('Edge')) return 'Edge Browser';
    if (userAgent.includes('Mobile')) return 'Mobile Device';

    return 'Unknown Device';
  }

  private getDeviceType(userAgent?: string): string {
    if (!userAgent) return 'unknown';

    if (userAgent.includes('Mobile') || userAgent.includes('Android') || userAgent.includes('iPhone')) {
      return 'mobile';
    }
    if (userAgent.includes('Tablet') || userAgent.includes('iPad')) {
      return 'tablet';
    }

    return 'desktop';
  }

  private getOperatingSystem(userAgent?: string): string {
    if (!userAgent) return 'Unknown';

    // Windows
    if (userAgent.includes('Windows NT 10.0')) return 'Windows 10/11';
    if (userAgent.includes('Windows NT 6.3')) return 'Windows 8.1';
    if (userAgent.includes('Windows NT 6.2')) return 'Windows 8';
    if (userAgent.includes('Windows NT 6.1')) return 'Windows 7';
    if (userAgent.includes('Windows NT')) return 'Windows';

    // macOS
    if (userAgent.includes('Mac OS X 10_15')) return 'macOS Catalina';
    if (userAgent.includes('Mac OS X 10_14')) return 'macOS Mojave';
    if (userAgent.includes('Mac OS X 10_13')) return 'macOS High Sierra';
    if (userAgent.includes('Mac OS X')) {
      const version = userAgent.match(/Mac OS X (\d+)[_.](\d+)/);
      if (version) {
        const major = parseInt(version[1]);
        const minor = parseInt(version[2]);
        if (major >= 11) return `macOS ${major}`;
        if (major === 10 && minor >= 15) return 'macOS Catalina+';
      }
      return 'macOS';
    }

    // iOS
    if (userAgent.includes('iPhone OS') || userAgent.includes('iPad')) {
      const version = userAgent.match(/OS (\d+)[_.](\d+)/);
      if (version) {
        return `iOS ${version[1]}`;
      }
      return 'iOS';
    }

    // Android
    if (userAgent.includes('Android')) {
      const version = userAgent.match(/Android (\d+\.?\d*)/);
      if (version) {
        return `Android ${version[1]}`;
      }
      return 'Android';
    }

    // Linux
    if (userAgent.includes('Linux')) return 'Linux';

    // Chrome OS
    if (userAgent.includes('CrOS')) return 'Chrome OS';

    return 'Unknown';
  }

  private async getLocationFromIp(ipAddress?: string): Promise<string> {
    if (!ipAddress) return 'Unknown';

    // Localhost detection
    if (ipAddress === '127.0.0.1' || ipAddress === '::1' || ipAddress.startsWith('192.168.')) {
      return 'Local Network';
    }

    try {
      // Using geoip-lite (offline database, fast lookup)
      const geo = geoip.lookup(ipAddress);

      if (!geo) {
        return 'Unknown';
      }

      // Format: "City, Country" or just "Country" if city not available
      const city = geo.city;
      const country = geo.country;

      if (city && country) {
        return `${city}, ${country}`;
      } else if (country) {
        return country;
      }

      return 'Unknown';
    } catch (error) {
      // Silently fail and return Unknown if geolocation lookup fails
      return 'Unknown';
    }
  }

  // MFA-related methods
  private async createMfaToken(userId: string, ipAddress?: string, userAgent?: string): Promise<string> {
    const token = require('crypto').randomBytes(32).toString('base64url');

    // Clean up expired challenges
    await this.mfaLoginChallengeRepository.delete({
      userId,
      expiresAt: LessThan(new Date()),
    });

    // Create new MFA challenge
    const mfaChallenge = this.mfaLoginChallengeRepository.create({
      userId,
      token,
      ipAddress,
      userAgent,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 minutes
    });

    await this.mfaLoginChallengeRepository.save(mfaChallenge);

    return token;
  }

  async verifyMfaAndLogin(mfaToken: string, mfaCode: string, mfaType: 'totp' | 'backup_code' = 'totp'): Promise<{ user: User; tokens: any }> {
    // Find the MFA challenge
    const mfaChallenge = await this.mfaLoginChallengeRepository.findOne({
      where: { token: mfaToken, completed: false },
    });

    if (!mfaChallenge || mfaChallenge.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired MFA token');
    }

    // Verify the MFA code
    let isValid = false;
    if (mfaType === 'totp') {
      isValid = await this.mfaService.verifyTotp(mfaChallenge.userId, mfaCode);
    } else if (mfaType === 'backup_code') {
      // Pass metadata for audit logging
      isValid = await this.mfaService.verifyBackupCode(mfaChallenge.userId, mfaCode, {
        ipAddress: mfaChallenge.ipAddress,
        userAgent: mfaChallenge.userAgent,
      });
    }

    if (!isValid) {
      throw new UnauthorizedException('Invalid MFA code');
    }

    // Mark challenge as completed
    await this.mfaLoginChallengeRepository.update(mfaChallenge.id, { completed: true });

    // Get user
    const user = await this.userRepository.findOne({
      where: { id: mfaChallenge.userId },
      select: ['id', 'email', 'displayName', 'status', 'failedLoginAttempts', 'lockedUntil']
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // Reset failed login attempts on successful MFA verification
    if (user.failedLoginAttempts > 0) {
      const wasLocked = user.lockedUntil && user.lockedUntil > new Date();

      await this.userRepository.update(user.id, {
        failedLoginAttempts: 0,
        lockedUntil: undefined,
        lastLoginAt: new Date(),
      });

      // Log automatic unlock if account was locked
      if (wasLocked) {
        await this.auditLogger.logAccountUnlocked(user.id, user.email, 'automatic');
      }
    } else {
      await this.userRepository.update(user.id, {
        lastLoginAt: new Date(),
      });
    }

    // Generate tokens
    const tokens = await this.generateTokens(user, mfaChallenge.ipAddress, mfaChallenge.userAgent);

    return { user, tokens };
  }
}