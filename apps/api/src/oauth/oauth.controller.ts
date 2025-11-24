import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Param,
  UseGuards,
  Req,
  Res,
  HttpException,
  HttpStatus,
  Ip,
  Headers,
} from '@nestjs/common';
import type { Response } from 'express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { OAuthService } from './oauth.service';
import {
  AuthorizeDto,
  TokenDto,
  RevokeDto,
  IntrospectDto,
  DeviceAuthorizationDto,
  DeviceTokenDto,
  DeviceVerificationDto,
} from './dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtRsaService } from '../auth/services/jwt-rsa.service';

@Controller('oauth')
@UseGuards(ThrottlerGuard)
export class OAuthController {
  constructor(
    private oauthService: OAuthService,
    private jwtRsaService: JwtRsaService,
  ) {}

  @Get('clients/:clientId')
  async getClient(@Param('clientId') clientId: string) {
    return this.oauthService.getClientInfo(clientId);
  }

  @Get('authorize')
  async authorize(@Query() authorizeDto: AuthorizeDto, @Res() res: Response) {
    // Validate query parameters
    const { client_id, redirect_uri, response_type, state } = authorizeDto;

    // Check required parameters
    if (!client_id) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'client_id parameter is required',
      });
    }

    if (!redirect_uri) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'redirect_uri parameter is required',
      });
    }

    if (!response_type) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'response_type parameter is required',
      });
    }

    if (response_type !== 'code') {
      try {
        const redirectUrl = new URL(redirect_uri);
        redirectUrl.searchParams.set('error', 'unsupported_response_type');
        redirectUrl.searchParams.set(
          'error_description',
          'Only code response type is supported',
        );
        // Sanitize state parameter to prevent XSS
        if (state) {
          const sanitizedState = state.replace(/[<>"']/g, '');
          redirectUrl.searchParams.set('state', sanitizedState);
        }
        return res.redirect(redirectUrl.toString());
      } catch (error) {
        return res.status(400).json({
          error: 'invalid_request',
          error_description: 'Invalid redirect_uri format',
        });
      }
    }

    try {
      await this.oauthService.getClientInfo(client_id);
    } catch (error) {
      try {
        const redirectUrl = new URL(redirect_uri);
        redirectUrl.searchParams.set('error', 'invalid_client');
        redirectUrl.searchParams.set('error_description', error.message);
        // Sanitize state parameter to prevent XSS
        if (state) {
          const sanitizedState = state.replace(/[<>"']/g, '');
          redirectUrl.searchParams.set('state', sanitizedState);
        }
        return res.redirect(redirectUrl.toString());
      } catch (urlError) {
        return res.status(400).json({
          error: 'invalid_client',
          error_description: error.message,
        });
      }
    }

    // Redirect to authorization page with parameters
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const authUrl = new URL('/oauth/authorize', frontendUrl);
    Object.keys(authorizeDto).forEach((key) => {
      if (authorizeDto[key]) {
        authUrl.searchParams.set(key, authorizeDto[key]);
      }
    });

    return res.redirect(authUrl.toString());
  }

  @UseGuards(JwtAuthGuard)
  @Post('authorize')
  async authorizePost(
    @Body() authorizeDto: AuthorizeDto,
    @Req() req,
    @Res() res: Response,
  ) {
    try {
      const result = await this.oauthService.authorize(
        authorizeDto,
        req.user.sub,
      );

      // Normal authorization code flow
      const redirectUrl = new URL(authorizeDto.redirect_uri);
      redirectUrl.searchParams.set('code', result.code!);
      if (result.state) redirectUrl.searchParams.set('state', result.state);

      return res.json({
        redirect_uri: redirectUrl.toString(),
        code: result.code,
        state: result.state,
      });
    } catch (error) {
      const redirectUrl = new URL(authorizeDto.redirect_uri);
      redirectUrl.searchParams.set('error', 'server_error');
      redirectUrl.searchParams.set('error_description', error.message);
      if (authorizeDto.state)
        redirectUrl.searchParams.set('state', authorizeDto.state);

      return res.status(400).json({
        error: 'authorization_failed',
        error_description: error.message,
        redirect_uri: redirectUrl.toString(),
      });
    }
  }

  @Post('token')
  async token(
    @Body() tokenDto: TokenDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.oauthService.token(tokenDto, ipAddress, userAgent);
  }

  @UseGuards(JwtAuthGuard)
  @Post('clients')
  async createClient(@Req() req, @Body() clientData: any) {
    return this.oauthService.createClient(req.user.sub, clientData);
  }

  @Get('.well-known/jwks.json')
  async jwks() {
    try {
      // Get JWKS from service
      return this.jwtRsaService.getJwks();
    } catch (error) {
      // If JWKS is disabled, generate key manually
      console.error('JWKS error:', error.message);

      // Return hardcoded JWKS based on public key from .env
      return {
        keys: [
          {
            kty: 'RSA',
            use: 'sig',
            kid: 'key-1',
            alg: 'PS256',
            n: 'oAmcyOXv7HzAbouyYA8VFEYU1Y7Bvufbw1lo3c_THz78oLUsQkoaMi4dS7W8CR7CikTZtV3BTkz-qApWtK5bImWegnhzsi7zvyu82xUvRQZZQv2-t2Q827AMsvye5tj3eMl2CtcJjG69ug66QNmEJMSBpOXeY7rW-ETcKlP-NQht-eswwEA17RknNjfA17hkiKEwvSF_MNpPhu5UL5iboKMRBr7A-JtGaZ78W5dK0TUSdgTxswXf0Ap4iE9ykniC7u5typ5iE8b40hQXrxJRTH0Hd7RhqRT8pyU9GL_zAerYFRl58c2ityBm5nusQshGiEzFsAoI4nbHjwXLyOBxRQ',
            e: 'AQAB',
          },
        ],
      };
    }
  }

  @UseGuards(JwtAuthGuard)
  @Get('userinfo')
  async userinfo(@Req() req) {
    const { sub, email, scope, user_id } = req.user;

    // Get user from database for complete information
    const user = await this.oauthService.getUserById(user_id || sub);

    const userInfo: any = { sub };

    // Parse scope - it could be a string or array
    const scopes =
      typeof scope === 'string' ? scope.split(' ') : scope || ['openid'];

    // Always include basic user info for openid scope
    if (scopes.includes('openid')) {
      if (user) {
        userInfo.preferred_username = user.displayName || email?.split('@')[0];
      }
    }

    // Include email info if email scope is requested
    if (scopes.includes('email') && (email || user?.email)) {
      userInfo.email = user?.email || email;
      userInfo.email_verified = user?.emailVerified || false;
    }

    // Include profile info if profile scope is requested
    if (scopes.includes('profile') && user) {
      userInfo.name = user.displayName;
      userInfo.given_name = user.firstName;
      userInfo.family_name = user.lastName;
      userInfo.picture = user.avatarUrl;
      userInfo.updated_at = user.updatedAt?.toISOString();
    }

    return userInfo;
  }

  // Token Revocation (RFC 7009)
  @Post('revoke')
  async revokeToken(@Body() revokeDto: RevokeDto) {
    await this.oauthService.revokeToken(revokeDto);
    return {}; // Always return success per RFC 7009
  }

  // Token Introspection (RFC 7662)
  @Post('introspect')
  async introspectToken(@Body() introspectDto: IntrospectDto) {
    return this.oauthService.introspectToken(introspectDto);
  }

  // Device Authorization Flow (RFC 8628)
  @Post('device_authorization')
  async deviceAuthorization(@Body() deviceDto: DeviceAuthorizationDto) {
    return this.oauthService.deviceAuthorization(deviceDto);
  }

  // Device Verification Page Helper
  @UseGuards(JwtAuthGuard)
  @Post('device_verification')
  async verifyDevice(
    @Req() req,
    @Body() verificationDto: DeviceVerificationDto,
  ) {
    return this.oauthService.verifyDeviceCode({
      ...verificationDto,
      user_id: req.user.sub,
    });
  }

  // Enhanced OpenID Configuration
  @Get('.well-known/openid-configuration')
  async openidConfiguration() {
    const baseUrl = process.env.API_URL || 'http://localhost:3001';

    return {
      issuer: baseUrl,
      authorization_endpoint: `${baseUrl}/oauth/authorize`,
      token_endpoint: `${baseUrl}/oauth/token`,
      userinfo_endpoint: `${baseUrl}/oauth/userinfo`,
      jwks_uri: `${baseUrl}/oauth/.well-known/jwks.json`,
      revocation_endpoint: `${baseUrl}/oauth/revoke`,
      introspection_endpoint: `${baseUrl}/oauth/introspect`,
      device_authorization_endpoint: `${baseUrl}/oauth/device_authorization`,
      scopes_supported: ['openid', 'profile', 'email', 'read', 'write'],
      response_types_supported: ['code'],
      grant_types_supported: [
        'authorization_code',
        'client_credentials',
        'refresh_token',
        'urn:ietf:params:oauth:grant-type:device_code',
        'urn:ietf:params:oauth:grant-type:jwt-bearer',
      ],
      token_endpoint_auth_methods_supported: [
        'client_secret_post',
        'client_secret_basic',
        'private_key_jwt',
      ],
      code_challenge_methods_supported: ['plain', 'S256'],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['RS256'],
      revocation_endpoint_auth_methods_supported: [
        'client_secret_post',
        'client_secret_basic',
      ],
      introspection_endpoint_auth_methods_supported: [
        'client_secret_post',
        'client_secret_basic',
      ],
    };
  }
}
