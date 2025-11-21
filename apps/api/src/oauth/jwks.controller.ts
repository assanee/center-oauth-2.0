import { Controller, Get, HttpException, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { JwtRsaService } from '../auth/services/jwt-rsa.service';

@ApiTags('JWKS')
@Controller()
export class JwksController {
  constructor(private readonly jwtRsaService: JwtRsaService) {}

  @Get('.well-known/jwks.json')
  @ApiOperation({ 
    summary: 'Get JSON Web Key Set (JWKS)',
    description: 'Returns the public keys used to verify JWT tokens issued by this server'
  })
  @ApiResponse({
    status: 200,
    description: 'JWKS response with public keys',
    schema: {
      type: 'object',
      properties: {
        keys: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              kty: { type: 'string', example: 'RSA' },
              use: { type: 'string', example: 'sig' },
              kid: { type: 'string', example: 'key-1' },
              alg: { type: 'string', example: 'PS256' },
              n: { type: 'string', description: 'RSA modulus' },
              e: { type: 'string', description: 'RSA exponent' },
            },
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'JWKS endpoint is disabled',
  })
  async getJwks() {
    try {
      return this.jwtRsaService.getJwks();
    } catch (error) {
      if (error.message === 'JWKS endpoint is disabled') {
        throw new HttpException('JWKS endpoint is disabled', HttpStatus.NOT_FOUND);
      }
      throw new HttpException('Internal server error', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Get('.well-known/openid-configuration')
  @ApiOperation({
    summary: 'Get OpenID Connect Discovery Document',
    description: 'Returns the OpenID Connect configuration for this authorization server'
  })
  @ApiResponse({
    status: 200,
    description: 'OpenID Connect discovery document',
  })
  async getOpenIdConfiguration() {
    const baseUrl = process.env.OAUTH_ISSUER || 'http://localhost:3001';
    
    return {
      issuer: baseUrl,
      authorization_endpoint: `${baseUrl}/oauth/authorize`,
      token_endpoint: `${baseUrl}/oauth/token`,
      userinfo_endpoint: `${baseUrl}/oauth/userinfo`,
      jwks_uri: `${baseUrl}/.well-known/jwks.json`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'client_credentials', 'refresh_token'],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['PS256', 'RS256'],
      scopes_supported: ['openid', 'profile', 'email', 'offline_access'],
      claims_supported: [
        'sub',
        'name',
        'email',
        'email_verified',
        'picture',
        'given_name',
        'family_name',
        'locale',
        'updated_at'
      ],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
    };
  }
}