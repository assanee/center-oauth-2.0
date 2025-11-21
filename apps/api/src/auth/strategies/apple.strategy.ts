import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-apple';
import { ConfigService } from '@nestjs/config';
import { readFileSync, existsSync } from 'fs';

@Injectable()
export class AppleStrategy extends PassportStrategy(Strategy, 'apple') {
  constructor(private configService: ConfigService) {
    let privateKey = configService.get('APPLE_PRIVATE_KEY') || '';
    
    // If still using file path (fallback for backward compatibility)
    if (!privateKey) {
      const privateKeyPath = configService.get('APPLE_PRIVATE_KEY_PATH') || './certs/apple-private-key.p8';
      if (existsSync(privateKeyPath)) {
        try {
          privateKey = readFileSync(privateKeyPath, 'utf8');
        } catch (error) {
          console.warn('Failed to read Apple private key:', error.message);
        }
      } else {
        console.warn('Apple private key file not found:', privateKeyPath);
      }
    }

    super({
      clientID: configService.get('APPLE_CLIENT_ID'),
      teamID: configService.get('APPLE_TEAM_ID'),
      keyID: configService.get('APPLE_KEY_ID'),
      privateKeyString: privateKey,
      callbackURL: '/auth/apple/callback',
      scope: ['name', 'email'],
    });
  }

  async validate(
    accessToken: string,
    refreshToken: string,
    idToken: string,
    profile: any,
    done: (err: any, user: any, info?: any) => void,
  ): Promise<any> {
    const { name, email, sub } = profile;
    
    const user = {
      email: email,
      firstName: name?.firstName,
      lastName: name?.lastName,
      displayName: name ? `${name.firstName} ${name.lastName}` : email,
      appleId: sub,
      accessToken,
      refreshToken,
      idToken,
    };
    
    done(null, user);
  }
}