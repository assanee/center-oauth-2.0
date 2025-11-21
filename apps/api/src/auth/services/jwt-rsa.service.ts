import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
import * as crypto from 'crypto';

export interface JwtPayload {
  sub: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  scope?: string;
  client_id?: string;
  user_id?: string;
  email?: string;
  [key: string]: any;
}

export interface JwkKey {
  kty: string;
  use: string;
  kid: string;
  alg: string;
  n: string;
  e: string;
}

@Injectable()
export class JwtRsaService {
  private readonly logger = new Logger(JwtRsaService.name);
  
  private privateKey: string;
  private publicKey: string;
  private algorithm: jwt.Algorithm;
  private issuer: string;
  private audience: string;
  private accessTokenExpiration: string;
  private refreshTokenExpiration: string;
  private keyId: string;
  private jwksEnabled: boolean;

  constructor(private configService: ConfigService) {
    this.algorithm = this.configService.get('JWT_ALG', 'PS256') as jwt.Algorithm;
    this.issuer = this.configService.get('JWT_ISS', 'center.api');
    this.audience = this.configService.get('JWT_AUD', 'center.com');
    this.accessTokenExpiration = this.configService.get('JWT_ACCESS_EXPIRES', '15m');
    this.refreshTokenExpiration = this.configService.get('JWT_REFRESH_EXPIRES', '30d');
    this.keyId = this.configService.get('JWKS_KID_CURRENT', 'key-1');
    this.jwksEnabled = this.configService.get('JWKS_ROUTE_ENABLED', 'true') === 'true';

    // Load RSA keys
    this.loadRsaKeys();
    
    this.logger.log(`JWT RSA Service initialized with algorithm: ${this.algorithm}`);
    this.logger.log(`JWKS endpoint enabled: ${this.jwksEnabled}`);
  }

  private loadRsaKeys(): void {
    this.privateKey = this.configService.get('JWT_PRIVATE_KEY_PEM') || '';
    this.publicKey = this.configService.get('JWT_PUBLIC_KEY_PEM') || '';

    if (!this.privateKey || !this.publicKey) {
      throw new Error(
        'JWT RSA keys not configured. Please set JWT_PRIVATE_KEY_PEM and JWT_PUBLIC_KEY_PEM environment variables.'
      );
    }

    // Validate key format
    if (!this.privateKey.includes('-----BEGIN') || !this.publicKey.includes('-----BEGIN')) {
      throw new Error('Invalid RSA key format. Keys must be in PEM format.');
    }

    // Warn if using development keys
    if (this.privateKey.includes('DEVELOPMENT_KEY_ONLY') || this.publicKey.includes('DEVELOPMENT_KEY_ONLY')) {
      this.logger.warn('⚠️  USING DEVELOPMENT RSA KEYS - DO NOT USE IN PRODUCTION!');
    }
  }

  /**
   * Sign an access token with RSA private key
   */
  async signAccessToken(payload: Partial<JwtPayload>): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    
    const tokenPayload: JwtPayload = {
      ...payload,
      iss: this.issuer,
      aud: this.audience,
      iat: now,
      exp: now + this.parseExpiration(this.accessTokenExpiration),
      sub: (payload.sub || payload.user_id) as string,
    };

    return this.signToken(tokenPayload, this.accessTokenExpiration);
  }

  /**
   * Sign a refresh token with RSA private key
   */
  async signRefreshToken(payload: Partial<JwtPayload>): Promise<string> {
    const now = Math.floor(Date.now() / 1000);

    const tokenPayload: JwtPayload = {
      ...payload,
      iss: this.issuer,
      aud: this.audience,
      iat: now,
      exp: now + this.parseExpiration(this.refreshTokenExpiration),
      sub: (payload.sub || payload.user_id) as string,
      scope: 'refresh',
    };

    return this.signToken(tokenPayload, this.refreshTokenExpiration);
  }

  /**
   * Sign an email verification token (24 hours expiry)
   */
  async signVerificationToken(email: string): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const expiration = '24h'; // 24 hours for email verification

    const tokenPayload: JwtPayload = {
      email,
      iss: this.issuer,
      aud: this.audience,
      iat: now,
      exp: now + this.parseExpiration(expiration),
      sub: email,
      scope: 'email_verification',
    };

    return this.signToken(tokenPayload, expiration);
  }

  /**
   * Sign a password reset token (1 hour expiry)
   */
  async signPasswordResetToken(email: string): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const expiration = '1h'; // 1 hour for password reset

    const tokenPayload: JwtPayload = {
      email,
      iss: this.issuer,
      aud: this.audience,
      iat: now,
      exp: now + this.parseExpiration(expiration),
      sub: email,
      scope: 'password_reset',
    };

    return this.signToken(tokenPayload, expiration);
  }

  /**
   * Sign a token with custom expiration
   */
  private signToken(payload: JwtPayload, expiresIn: string): string {
    const options: jwt.SignOptions = {
      algorithm: this.algorithm,
      keyid: this.keyId,
    };

    return jwt.sign(payload, this.privateKey, options);
  }

  /**
   * Verify and decode a JWT token
   */
  async verifyToken(token: string): Promise<JwtPayload> {
    try {
      const options: jwt.VerifyOptions = {
        algorithms: [this.algorithm],
        issuer: this.issuer,
        audience: this.audience,
      };

      const decoded = jwt.verify(token, this.publicKey, options) as JwtPayload;
      return decoded;
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new Error(`JWT verification failed: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Verify and decode a refresh token
   */
  verifyRefreshToken(token: string): JwtPayload {
    try {
      const options: jwt.VerifyOptions = {
        algorithms: [this.algorithm],
        issuer: this.issuer,
        audience: this.audience,
      };

      const decoded = jwt.verify(token, this.publicKey, options) as JwtPayload;

      // Ensure it's a refresh token
      if (decoded.scope !== 'refresh') {
        throw new Error('Invalid token type - not a refresh token');
      }

      return decoded;
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new Error(`Refresh token verification failed: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Decode token without verification (for debugging)
   */
  decodeToken(token: string): JwtPayload | null {
    try {
      return jwt.decode(token) as JwtPayload;
    } catch {
      return null;
    }
  }

  /**
   * Get the public key in JWK format for JWKS endpoint
   */
  getPublicKeyAsJwk(): JwkKey {
    if (!this.jwksEnabled) {
      throw new Error('JWKS endpoint is disabled');
    }

    try {
      const publicKeyObject = crypto.createPublicKey(this.publicKey);
      const jwk = publicKeyObject.export({ format: 'jwk' }) as any;

      return {
        kty: 'RSA',
        use: 'sig',
        kid: this.keyId,
        alg: this.algorithm,
        n: jwk.n,
        e: jwk.e,
      };
    } catch (error) {
      this.logger.error('Failed to generate JWK from public key:', error);
      throw new Error('Failed to generate JWK');
    }
  }

  /**
   * Get JWKS (JSON Web Key Set) response
   */
  getJwks(): { keys: JwkKey[] } {
    return {
      keys: [this.getPublicKeyAsJwk()],
    };
  }

  /**
   * Parse expiration time string to seconds
   */
  private parseExpiration(expiration: string): number {
    const unit = expiration.slice(-1);
    const value = parseInt(expiration.slice(0, -1), 10);

    switch (unit) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 60 * 60;
      case 'd':
        return value * 24 * 60 * 60;
      default:
        throw new Error(`Invalid expiration format: ${expiration}`);
    }
  }

  /**
   * Generate RSA key pair for development
   */
  static generateKeyPair(): { privateKey: string; publicKey: string } {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: {
        type: 'pkcs1',
        format: 'pem',
      },
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem',
      },
    });

    return { privateKey, publicKey };
  }
}