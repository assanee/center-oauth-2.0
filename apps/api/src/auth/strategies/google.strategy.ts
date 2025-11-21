import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, VerifyCallback } from 'passport-google-oauth20';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(private configService: ConfigService) {
    const clientID = configService.get('GOOGLE_CLIENT_ID');
    const clientSecret = configService.get('GOOGLE_CLIENT_SECRET');

    console.log('=== Google Strategy Initialization ===');
    console.log('Client ID:', clientID ? `${clientID.substring(0, 20)}...` : 'MISSING');
    console.log('Client Secret:', clientSecret ? 'SET' : 'MISSING');
    console.log('Callback URL: /auth/google/callback');

    if (!clientID || !clientSecret) {
      throw new Error('Google OAuth credentials are not configured. Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env');
    }

    super({
      clientID,
      clientSecret,
      callbackURL: '/auth/google/callback',
      scope: ['email', 'profile'],
    });
  }

  async validate(
    accessToken: string,
    refreshToken: string,
    profile: any,
    done: VerifyCallback,
  ): Promise<any> {
    try {
      console.log('=== Google Strategy Validate ===');
      console.log('Profile ID:', profile.id);
      console.log('Profile emails:', profile.emails);
      console.log('Profile name:', profile.name);

      const { name, emails, photos, id } = profile;

      if (!emails || emails.length === 0) {
        console.error('❌ No email in Google profile');
        return done(new Error('No email found in Google profile'), false);
      }

      const user = {
        email: emails[0].value,
        firstName: name.givenName,
        lastName: name.familyName,
        displayName: name.givenName + ' ' + name.familyName,
        picture: photos[0].value,
        googleId: id,
        accessToken,
        refreshToken,
      };

      console.log('✅ User validated:', user.email);
      done(null, user);
    } catch (error) {
      console.error('❌ Google validation error:', error);
      done(error, false);
    }
  }
}