import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import sgMail from '@sendgrid/mail';

@Injectable()
export class SendGridEmailService {
  private readonly logger = new Logger(SendGridEmailService.name);

  constructor(private configService: ConfigService) {
    const apiKey = configService.get<string>('SENDGRID_API_KEY');
    if (!apiKey) {
      this.logger.error('SENDGRID_API_KEY is not configured');
      throw new Error('SendGrid API key is required');
    }
    sgMail.setApiKey(apiKey);
  }

  private getFromEmail(): string {
    return this.configService.get<string>('SENDGRID_FROM_EMAIL') || 'noreply@yourdomain.com';
  }

  private getFromName(): string {
    return this.configService.get<string>('SENDGRID_FROM_NAME') || 'Center Auth';
  }

  private async sendEmail(to: string, subject: string, html: string): Promise<void> {
    try {
      await sgMail.send({
        to,
        from: {
          email: this.getFromEmail(),
          name: this.getFromName(),
        },
        subject,
        html,
      });
      this.logger.log(`Email sent successfully to ${to}: ${subject}`);
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}:`, error);
      throw error;
    }
  }

  async sendWelcomeEmail(email: string, name: string): Promise<void> {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Welcome to Center Auth</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 40px 20px; text-align: center; border-radius: 10px 10px 0 0; }
          .header h1 { margin: 0; font-size: 32px; }
          .content { padding: 40px 30px; background: #f9f9f9; }
          .welcome-text { font-size: 18px; margin-bottom: 20px; }
          .features { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; }
          .feature-item { display: flex; align-items: start; margin: 15px 0; }
          .feature-icon { font-size: 24px; margin-right: 15px; min-width: 30px; }
          .feature-text { flex: 1; }
          .feature-text h3 { margin: 0 0 5px 0; color: #667eea; }
          .feature-text p { margin: 0; color: #666; }
          .button { display: inline-block; padding: 15px 30px; background: #667eea; color: white; text-decoration: none; border-radius: 5px; font-weight: bold; margin: 20px 0; }
          .button:hover { background: #5568d3; }
          .footer { padding: 30px 20px; text-align: center; color: #666; font-size: 12px; background: #f0f0f0; border-radius: 0 0 10px 10px; }
          .social-links { margin: 20px 0; }
          .social-links a { margin: 0 10px; color: #667eea; text-decoration: none; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🎉 Welcome to Center Auth!</h1>
          </div>
          <div class="content">
            <p class="welcome-text">Hi ${name || 'there'},</p>
            <p class="welcome-text">Welcome aboard! We're thrilled to have you join Center Auth. Your account has been successfully created and you're now part of our secure authentication platform.</p>

            <div class="features">
              <h2 style="margin-top: 0; color: #333;">🚀 Get Started</h2>

              <div class="feature-item">
                <div class="feature-icon">🔐</div>
                <div class="feature-text">
                  <h3>Secure Your Account</h3>
                  <p>Enable two-factor authentication (2FA) to add an extra layer of security to your account.</p>
                </div>
              </div>

              <div class="feature-item">
                <div class="feature-icon">👤</div>
                <div class="feature-text">
                  <h3>Complete Your Profile</h3>
                  <p>Add more information to your profile to personalize your experience.</p>
                </div>
              </div>

              <div class="feature-item">
                <div class="feature-icon">🔗</div>
                <div class="feature-text">
                  <h3>Connect Social Accounts</h3>
                  <p>Link your Google, Facebook, or Apple account for quick and easy sign-in.</p>
                </div>
              </div>

              <div class="feature-item">
                <div class="feature-icon">📱</div>
                <div class="feature-text">
                  <h3>Manage Your Sessions</h3>
                  <p>View and control all devices connected to your account from the security settings.</p>
                </div>
              </div>
            </div>

            <div style="text-align: center; margin: 30px 0;">
              <a href="${this.configService.get('FRONTEND_URL')}/dashboard" class="button">Go to Dashboard</a>
            </div>

            <p style="color: #666; font-size: 14px; margin-top: 30px;">
              <strong>Need help?</strong> Check out our <a href="${this.configService.get('FRONTEND_URL')}/help" style="color: #667eea;">Help Center</a> or contact our support team.
            </p>
          </div>
          <div class="footer">
            <p><strong>Stay Connected</strong></p>
            <div class="social-links">
              <a href="#">Twitter</a> |
              <a href="#">LinkedIn</a> |
              <a href="#">GitHub</a>
            </div>
            <p style="margin-top: 20px;">If you didn't create this account, please contact us immediately.</p>
            <p>&copy; ${new Date().getFullYear()} Center Auth. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail(email, 'Welcome to Center Auth! 🎉', html);
  }

  async sendVerificationEmail(email: string, token: string): Promise<void> {
    const verificationUrl = `${this.configService.get('FRONTEND_URL')}/verify-email?token=${token}`;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Email Verification</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #4F46E5; color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { padding: 30px; background: #f9f9f9; }
          .button { display: inline-block; padding: 15px 30px; background: #4F46E5; color: white; text-decoration: none; border-radius: 5px; font-weight: bold; }
          .footer { padding: 20px; text-align: center; color: #666; font-size: 12px; background: #f0f0f0; border-radius: 0 0 10px 10px; }
          .warning { background: #FEF3C7; padding: 15px; border-left: 4px solid #F59E0B; margin: 20px 0; border-radius: 4px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🔐 Email Verification</h1>
          </div>
          <div class="content">
            <h2>Verify Your Email Address</h2>
            <p>Thank you for signing up! Please verify your email address by clicking the button below:</p>
            <p style="text-align: center; margin: 30px 0;">
              <a href="${verificationUrl}" class="button">Verify Email Address</a>
            </p>
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; color: #666; background: white; padding: 10px; border-radius: 4px;">${verificationUrl}</p>
            <div class="warning">
              <strong>⏰ This link will expire in 24 hours.</strong>
            </div>
          </div>
          <div class="footer">
            <p>If you didn't create this account, you can safely ignore this email.</p>
            <p>&copy; ${new Date().getFullYear()} Center Auth. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail(email, 'Verify your email address - Center Auth', html);
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    const resetUrl = `${this.configService.get('FRONTEND_URL')}/reset-password?token=${token}`;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Password Reset</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #DC2626; color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { padding: 30px; background: #f9f9f9; }
          .button { display: inline-block; padding: 15px 30px; background: #DC2626; color: white; text-decoration: none; border-radius: 5px; font-weight: bold; }
          .footer { padding: 20px; text-align: center; color: #666; font-size: 12px; background: #f0f0f0; border-radius: 0 0 10px 10px; }
          .warning { background: #FEF3C7; padding: 15px; border-left: 4px solid #F59E0B; margin: 20px 0; border-radius: 4px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🔒 Password Reset Request</h1>
          </div>
          <div class="content">
            <h2>Reset Your Password</h2>
            <p>We received a request to reset the password for your account. Click the button below to set a new password:</p>
            <p style="text-align: center; margin: 30px 0;">
              <a href="${resetUrl}" class="button">Reset Password</a>
            </p>
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; color: #666; background: white; padding: 10px; border-radius: 4px;">${resetUrl}</p>
            <div class="warning">
              <strong>⚠️ Security Notice:</strong> This link will expire in 1 hour for your security.
            </div>
            <p><strong>If you didn't request this password reset, please ignore this email or contact support if you're concerned about your account security.</strong></p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} Center Auth. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail(email, 'Reset your password - Center Auth', html);
  }

  async sendLoginNotification(email: string, ipAddress: string, userAgent: string, location?: string): Promise<void> {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Login Notification</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #059669; color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { padding: 30px; background: #f9f9f9; }
          .details { background: white; padding: 20px; margin: 20px 0; border-radius: 8px; border-left: 4px solid #059669; }
          .details-item { margin: 10px 0; }
          .details-item strong { color: #059669; }
          .footer { padding: 20px; text-align: center; color: #666; font-size: 12px; background: #f0f0f0; border-radius: 0 0 10px 10px; }
          .alert { background: #FEE2E2; padding: 15px; border-left: 4px solid #DC2626; margin: 20px 0; border-radius: 4px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>✅ Login Notification</h1>
          </div>
          <div class="content">
            <h2>New Login Detected</h2>
            <p>We noticed a new login to your Center Auth account:</p>
            <div class="details">
              <div class="details-item"><strong>Time:</strong> ${new Date().toLocaleString()}</div>
              <div class="details-item"><strong>IP Address:</strong> ${ipAddress}</div>
              ${location ? `<div class="details-item"><strong>Location:</strong> ${location}</div>` : ''}
              <div class="details-item"><strong>Device:</strong> ${userAgent}</div>
            </div>
            <p>If this was you, no action is needed.</p>
            <div class="alert">
              <strong>⚠️ If this wasn't you,</strong> please secure your account immediately by:
              <ul style="margin: 10px 0;">
                <li>Changing your password</li>
                <li>Enabling two-factor authentication</li>
                <li>Reviewing your active sessions</li>
              </ul>
            </div>
            <p style="text-align: center; margin: 20px 0;">
              <a href="${this.configService.get('FRONTEND_URL')}/security" style="display: inline-block; padding: 12px 24px; background: #059669; color: white; text-decoration: none; border-radius: 5px; font-weight: bold;">Security Settings</a>
            </p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} Center Auth. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail(email, 'New login to your account - Center Auth', html);
  }

  async sendMfaEnabledNotification(email: string): Promise<void> {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>2FA Enabled</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #059669; color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { padding: 30px; background: #f9f9f9; }
          .success-box { background: #D1FAE5; padding: 20px; border-left: 4px solid #059669; margin: 20px 0; border-radius: 4px; }
          .footer { padding: 20px; text-align: center; color: #666; font-size: 12px; background: #f0f0f0; border-radius: 0 0 10px 10px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🛡️ Security Update</h1>
          </div>
          <div class="content">
            <h2>Two-Factor Authentication Enabled</h2>
            <div class="success-box">
              <p style="margin: 0;"><strong>✅ Great news!</strong> Two-factor authentication (2FA) has been successfully enabled on your account.</p>
            </div>
            <p>Your account is now more secure. You'll need to provide a verification code from your authenticator app when signing in.</p>
            <h3>What happens next?</h3>
            <ul>
              <li>You'll be asked for a 6-digit code at each login</li>
              <li>Keep your backup codes in a safe place</li>
              <li>You can manage 2FA settings anytime from your account</li>
            </ul>
            <div style="background: #FEF3C7; padding: 15px; border-left: 4px solid #F59E0B; margin: 20px 0; border-radius: 4px;">
              <strong>⚠️ If you didn't enable 2FA,</strong> please contact support immediately.
            </div>
            <p style="text-align: center; margin: 20px 0;">
              <a href="${this.configService.get('FRONTEND_URL')}/security" style="display: inline-block; padding: 12px 24px; background: #059669; color: white; text-decoration: none; border-radius: 5px; font-weight: bold;">View Security Settings</a>
            </p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} Center Auth. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail(email, 'Two-Factor Authentication Enabled - Center Auth', html);
  }

  async sendMfaDisabledNotification(email: string): Promise<void> {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>2FA Disabled</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #DC2626; color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { padding: 30px; background: #f9f9f9; }
          .alert { background: #FEE2E2; padding: 20px; border-left: 4px solid #DC2626; margin: 20px 0; border-radius: 4px; }
          .footer { padding: 20px; text-align: center; color: #666; font-size: 12px; background: #f0f0f0; border-radius: 0 0 10px 10px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>⚠️ Security Update</h1>
          </div>
          <div class="content">
            <h2>Two-Factor Authentication Disabled</h2>
            <div class="alert">
              <p style="margin: 0;"><strong>Warning:</strong> Two-factor authentication has been disabled on your account.</p>
            </div>
            <p>Your account security has been reduced. We strongly recommend re-enabling 2FA to protect your account.</p>
            <p><strong>If you didn't disable 2FA, your account may be compromised. Please secure it immediately.</strong></p>
            <p style="text-align: center; margin: 20px 0;">
              <a href="${this.configService.get('FRONTEND_URL')}/security" style="display: inline-block; padding: 12px 24px; background: #DC2626; color: white; text-decoration: none; border-radius: 5px; font-weight: bold;">Secure Your Account</a>
            </p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} Center Auth. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail(email, 'Two-Factor Authentication Disabled - Center Auth', html);
  }
}
