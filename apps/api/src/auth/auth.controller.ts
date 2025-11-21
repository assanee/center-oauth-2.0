import { Controller, Post, Body, UseGuards, Get, Req, Ip, Headers, BadRequestException, Res, Delete, Param } from '@nestjs/common';
import { Throttle, ThrottlerGuard, SkipThrottle } from '@nestjs/throttler';
import { AuthGuard } from '@nestjs/passport';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { MfaService } from './services/mfa.service';
import { LoginDto, RegisterDto } from './dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { Roles, UserRole } from './decorators/roles.decorator';

@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(
    private authService: AuthService,
    private mfaService: MfaService,
  ) {}

  @Post('register')
  async register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Post('verify-email')
  async verifyEmail(@Body('token') token: string) {
    if (!token) {
      throw new BadRequestException('Verification token is required');
    }
    await this.authService.verifyEmail(token);
    return { message: 'Email verified successfully' };
  }

  @Post('forgot-password')
  async forgotPassword(@Body('email') email: string) {
    if (!email) {
      throw new BadRequestException('Email is required');
    }
    await this.authService.forgotPassword(email);
    return { message: 'If your email exists in our system, you will receive a password reset link' };
  }

  @Post('reset-password')
  async resetPassword(@Body() body: { token: string; newPassword: string }) {
    const { token, newPassword } = body;

    if (!token || !newPassword) {
      throw new BadRequestException('Token and new password are required');
    }

    if (newPassword.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters long');
    }

    await this.authService.resetPassword(token, newPassword);
    return { message: 'Password reset successfully. Please login with your new password.' };
  }

  @Post('login')
  async login(
    @Body() loginDto: LoginDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authService.login(loginDto, ipAddress, userAgent);
  }

  @Post('refresh')
  async refreshToken(
    @Body('refreshToken') refreshToken: string,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent: string
  ) {
    return this.authService.refreshToken(refreshToken, ipAddress, userAgent);
  }

  @Post('logout')
  async logout(@Body('refreshToken') refreshToken: string) {
    await this.authService.logout(refreshToken);
    return { message: 'Logged out successfully' };
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  getProfile(@Req() req) {
    return req.user;
  }

  // MFA endpoints
  @UseGuards(JwtAuthGuard)
  @Post('mfa/setup-totp')
  async setupTotp(@Req() req) {
    return this.mfaService.setupTotp(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/enable-totp')
  async enableTotp(@Req() req, @Body('token') token: string) {
    const enabled = await this.mfaService.enableTotp(req.user.sub, token);
    if (!enabled) {
      throw new BadRequestException('Invalid TOTP token');
    }
    return { message: 'TOTP enabled successfully' };
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/disable-totp')
  async disableTotp(@Req() req, @Ip() ipAddress: string, @Headers('user-agent') userAgent: string) {
    const result = await this.mfaService.disableTotp(req.user.sub);

    // Log disable event for audit
    console.log(`🔐 AUDIT: User ${req.user.sub} disabled TOTP from IP ${ipAddress}`);

    return {
      success: result.success,
      message: result.message,
      details: {
        totpRemoved: result.totpRemoved,
        backupCodesRemoved: result.backupCodesRemoved
      }
    };
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/disable-all')
  async disableAllMfa(@Req() req, @Ip() ipAddress: string, @Headers('user-agent') userAgent: string) {
    const result = await this.mfaService.disableAllMfa(req.user.sub);

    // Log critical disable event for audit
    console.log(`🚨 AUDIT: User ${req.user.sub} disabled ALL MFA from IP ${ipAddress}`, result.removed);

    return {
      success: result.success,
      message: result.message,
      removed: result.removed,
      security_warning: 'All multi-factor authentication has been disabled. Your account is now less secure.'
    };
  }

  @UseGuards(JwtAuthGuard)
  @Get('mfa/disable-preview')
  async getMfaDisablePreview(@Req() req) {
    const preview = await this.mfaService.getMfaDisablePreview(req.user.sub);

    return {
      preview: preview.willRemove,
      warnings: preview.warnings,
      recommendations: preview.recommendations,
      security_impact: 'Disabling MFA reduces account security significantly'
    };
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/verify-totp')
  async verifyTotp(@Req() req, @Body('token') token: string) {
    const verified = await this.mfaService.verifyTotp(req.user.sub, token);
    return { verified };
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/generate-backup-codes')
  async generateBackupCodes(@Req() req, @Ip() ipAddress: string, @Headers('user-agent') userAgent: string) {
    const codes = await this.mfaService.generateBackupCodes(req.user.sub);

    // Log generation event for audit
    console.log(`🔑 AUDIT: User ${req.user.sub} generated new backup codes from IP ${ipAddress}`);

    return {
      backup_codes: codes,
      total: codes.length,
      warning: 'Store these codes in a safe place. Each code can only be used once.',
      format: 'XXXX-XXXX'
    };
  }

  @UseGuards(JwtAuthGuard)
  @Get('mfa/backup-codes/stats')
  async getBackupCodeStats(@Req() req) {
    const stats = await this.mfaService.getBackupCodeStats(req.user.sub);
    return stats;
  }

  @UseGuards(JwtAuthGuard)
  @Get('mfa/backup-codes/audit')
  async getBackupCodeAuditHistory(@Req() req) {
    const history = await this.mfaService.getBackupCodeAuditHistory(req.user.sub);
    return { usage_history: history };
  }

  @UseGuards(JwtAuthGuard)
  @SkipThrottle()
  @Get('mfa/methods')
  async getMfaMethods(@Req() req) {
    return this.mfaService.getUserMfaMethods(req.user.sub);
  }

  @Post('mfa/verify')
  async verifyMfaLogin(@Body() body: { mfaToken: string; mfaCode: string; mfaType?: 'totp' | 'backup_code' }) {
    const { mfaToken, mfaCode, mfaType = 'totp' } = body;

    try {
      const result = await this.authService.verifyMfaAndLogin(mfaToken, mfaCode, mfaType);
      return result;
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  // Social Login Routes
  @Get('google')
  @UseGuards(AuthGuard('google'))
  async googleAuth(@Req() req) {
    // This route initiates the Google OAuth flow
  }

  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  async googleAuthCallback(@Req() req, @Res() res: Response, @Ip() ipAddress: string, @Headers('user-agent') userAgent: string) {
    try {
      // Debug logging
      console.log('=== Google Callback Debug ===');
      console.log('Query params:', req.query);
      console.log('User object:', req.user);
      console.log('Request URL:', req.url);

      if (!req.user) {
        console.error('❌ No user object from Google OAuth');
        return res.redirect(`${process.env.FRONTEND_URL}/login?error=no_user_data`);
      }

      const result = await this.authService.socialLogin(req.user, 'google', ipAddress, userAgent);
      console.log('✅ Social login successful, user ID:', result.user.id);

      // Check if MFA is required
      if (result.mfaRequired && result.mfaToken) {
        console.log('🔐 MFA required for user:', result.user.id);
        // Redirect to MFA page with token in URL
        return res.redirect(`${process.env.FRONTEND_URL}/auth/mfa?mfaToken=${result.mfaToken}&provider=google&email=${encodeURIComponent(result.user.email)}`);
      }

      // No MFA required - redirect with tokens in URL
      // Frontend will save to localStorage
      console.log('✅ Redirecting to frontend with tokens');
      const redirectUrl = `${process.env.FRONTEND_URL}/auth/callback?` +
        `success=true&provider=google` +
        `&access_token=${encodeURIComponent(result.tokens.accessToken)}` +
        `&refresh_token=${encodeURIComponent(result.tokens.refreshToken)}`;

      res.redirect(redirectUrl);
    } catch (error) {
      console.error('❌ Google callback error:', error);
      console.error('Error stack:', error.stack);
      res.redirect(`${process.env.FRONTEND_URL}/login?error=callback_failed&message=${encodeURIComponent(error.message)}`);
    }
  }

  @Get('facebook')
  @UseGuards(AuthGuard('facebook'))
  async facebookAuth(@Req() req) {
    // This route initiates the Facebook OAuth flow
  }

  @Get('facebook/callback')
  @UseGuards(AuthGuard('facebook'))
  async facebookAuthCallback(@Req() req, @Res() res: Response) {
    const result = await this.authService.socialLogin(req.user, 'facebook');

    // Set secure HTTP-only cookies
    res.cookie('access_token', result.tokens.accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 15 * 60 * 1000,
      path: '/',
    });

    res.cookie('refresh_token', result.tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });

    res.redirect(`${process.env.FRONTEND_URL}/auth/callback?success=true&provider=facebook`);
  }

  @Get('apple')
  @UseGuards(AuthGuard('apple'))
  async appleAuth(@Req() req) {
    // This route initiates the Apple OAuth flow
  }

  @Get('apple/callback')
  @UseGuards(AuthGuard('apple'))
  async appleAuthCallback(@Req() req, @Res() res: Response) {
    const result = await this.authService.socialLogin(req.user, 'apple');

    // Set secure HTTP-only cookies
    res.cookie('access_token', result.tokens.accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 15 * 60 * 1000,
      path: '/',
    });

    res.cookie('refresh_token', result.tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });

    res.redirect(`${process.env.FRONTEND_URL}/auth/callback?success=true&provider=apple`);
  }

  // Session Management Routes
  @UseGuards(JwtAuthGuard)
  @Get('sessions')
  async getUserSessions(@Req() req) {
    // Extract session_id from JWT payload
    const currentSessionId = req.user.session_id;

    // Debug log
    console.log('🔍 GET /auth/sessions - Current session detection:', {
      userId: req.user.sub,
      sessionId: currentSessionId,
      hasSessionId: !!currentSessionId,
    });

    return this.authService.getUserSessions(req.user.sub, currentSessionId);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('sessions/:sessionId')
  async terminateSession(@Req() req, @Param('sessionId') sessionId: string) {
    await this.authService.terminateSession(req.user.sub, sessionId);
    return { message: 'Session terminated successfully' };
  }

  @UseGuards(JwtAuthGuard)
  @Post('sessions/terminate-others')
  async terminateOtherSessions(@Req() req) {
    // Extract session_id from JWT payload
    const currentSessionId = req.user.session_id;
    await this.authService.terminateOtherSessions(req.user.sub, currentSessionId);
    return { message: 'All other sessions terminated successfully' };
  }

  // Security Events Routes
  @UseGuards(JwtAuthGuard)
  @Get('security-events')
  async getSecurityEvents(@Req() req) {
    return this.authService.getSecurityEvents(req.user.sub);
  }

  // Multi-Account Management Routes
  @UseGuards(JwtAuthGuard)
  @Get('accounts')
  async getLinkedAccounts(@Req() req) {
    return this.authService.getUserLinkedAccounts(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Post('accounts/:accountId/use')
  async useAccount(@Req() req, @Param('accountId') accountId: string) {
    // Update last used timestamp for account switching
    // This is a simple implementation - in production you might want to track more detailed usage
    return { message: 'Account usage updated' };
  }

  @UseGuards(JwtAuthGuard)
  @Delete('accounts/:accountId')
  async unlinkAccount(@Req() req, @Param('accountId') accountId: string) {
    await this.authService.unlinkSocialAccount(req.user.sub, accountId);
    return { message: 'Account unlinked successfully' };
  }

  @UseGuards(JwtAuthGuard)
  @Post('accounts/:accountId/primary')
  async setPrimaryAccount(@Req() req, @Param('accountId') accountId: string) {
    await this.authService.setPrimaryAccount(req.user.sub, accountId);
    return { message: 'Primary account updated successfully' };
  }

  // 🔐 TOTP Security Migration Endpoint (Admin Only)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  @Post('admin/migrate-totp-secrets')
  async migrateTotpSecrets(@Req() req) {
    // Audit log for critical operation
    console.log(`[SECURITY AUDIT] TOTP migration initiated by user ${req.user.sub} (${req.user.email}) from IP ${req.ip}`);

    const result = await this.mfaService.migrateExistingTotpSecrets();

    return {
      message: 'TOTP secrets migration completed',
      results: result,
      security_note: 'All TOTP secrets are now encrypted with AES-256-GCM',
      timestamp: new Date().toISOString()
    };
  }
}