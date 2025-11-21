import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { OAuthService } from '../../oauth/oauth.service';
import { Request } from 'express';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private oauthService: OAuthService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        // Try to extract from cookie first
        (request: Request) => {
          const token = request?.cookies?.access_token;
          console.log('🔍 Extracting JWT from cookie:', token ? 'Found' : 'Not found');
          return token;
        },
        // Fallback to Authorization header
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.get('JWT_PUBLIC_KEY_PEM'),
      algorithms: [configService.get('JWT_ALG', 'PS256')],
      passReqToCallback: true, // เพื่อให้เข้าถึง request object ได้
    });
  }

  async validate(req: any, payload: any) {
    const { sub, email, client_id, scope, session_id } = payload;

    // Debug log
    if (session_id) {
      console.log('🔍 JWT Strategy - session_id found in payload:', session_id);
    } else {
      console.log('⚠️ JWT Strategy - No session_id in payload for user:', sub);
    }

    // Extract token from Authorization header
    const authHeader = req.headers.authorization;
    if (authHeader) {
      const token = authHeader.replace('Bearer ', '');

      // Check if token is revoked
      const isRevoked = await this.oauthService.isTokenRevoked(token);
      if (isRevoked) {
        throw new UnauthorizedException('Token has been revoked');
      }
    }

    // For OAuth tokens, return the payload directly
    if (client_id) {
      return {
        sub,
        email,
        client_id,
        scope: scope ? scope.split(' ') : [],
        session_id  // ← เพิ่ม session_id
      };
    }

    // For regular user tokens, validate user exists and is active
    const user = await this.userRepository.findOne({
      where: { id: sub, status: 'active' },
    });

    if (!user) {
      throw new UnauthorizedException('User not found or inactive');
    }

    return {
      sub: user.id,
      email: user.email,
      displayName: user.displayName,
      session_id  // ← เพิ่ม session_id
    };
  }
}