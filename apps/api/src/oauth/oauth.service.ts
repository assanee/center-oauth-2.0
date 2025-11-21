import { Injectable, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes, createHash } from 'crypto';
import * as bcrypt from 'bcryptjs';
import * as geoip from 'geoip-lite';
import { OAuthClient } from './entities/oauth-client.entity';
import { OAuthCode } from './entities/oauth-code.entity';
import { OAuthDeviceCode } from './entities/oauth-device-code.entity';
import { RevokedToken } from './entities/revoked-token.entity';
import { AuthorizeDto, TokenDto, RevokeDto, IntrospectDto, IntrospectResponse, DeviceAuthorizationDto, DeviceTokenDto, DeviceVerificationDto, DeviceAuthorizationResponse } from './dto';
import { User } from '../users/entities/user.entity';
import { Session } from '../auth/entities/session.entity';
import { JwtRsaService } from '../auth/services/jwt-rsa.service';
import { RedirectUriValidatorService, ValidationMode } from './services/redirect-uri-validator.service';
import { TokenRevocationService } from './services/token-revocation.service';

@Injectable()
export class OAuthService {
  private readonly redirectUriValidator: RedirectUriValidatorService;

  constructor(
    @InjectRepository(OAuthClient)
    private clientRepository: Repository<OAuthClient>,
    @InjectRepository(OAuthCode)
    private codeRepository: Repository<OAuthCode>,
    @InjectRepository(OAuthDeviceCode)
    private deviceCodeRepository: Repository<OAuthDeviceCode>,
    @InjectRepository(RevokedToken)
    private revokedTokenRepository: Repository<RevokedToken>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Session)
    private sessionRepository: Repository<Session>,
    private jwtRsaService: JwtRsaService,
    private tokenRevocationService: TokenRevocationService,
  ) {
    this.redirectUriValidator = new RedirectUriValidatorService();
  }

  async getClientInfo(clientId: string): Promise<OAuthClient> {
    const client = await this.clientRepository.findOne({
      where: { clientId, isActive: true },
      select: ['id', 'clientId', 'name', 'description', 'allowedScopes', 'redirectUris', 'requirePkce', 'grantTypes', 'clientType'],
    });

    if (!client) {
      throw new BadRequestException('Invalid client');
    }

    return client;
  }

  async authorize(authorizeDto: AuthorizeDto, userId: string) {
    const { client_id, redirect_uri, scope, state, code_challenge, code_challenge_method } = authorizeDto;

    // Validate client
    const client = await this.clientRepository.findOne({
      where: { clientId: client_id, isActive: true },
      select: ['id', 'clientId', 'grantTypes', 'redirectUris', 'allowedScopes', 'defaultScopes'],
    });

    if (!client) {
      throw new BadRequestException('Invalid client');
    }

    // Validate redirect URI using enterprise validator
    const isValidRedirect = this.redirectUriValidator.validate(
      redirect_uri,
      client.redirectUris,
      {
        mode: ValidationMode.BASE_URL,
        allowQueryParams: true,
        strictHttps: process.env.NODE_ENV === 'production',
      }
    );

    if (!isValidRedirect) {
      console.error('Redirect URI validation failed:', {
        requested: redirect_uri,
        allowed: client.redirectUris,
        normalized: this.redirectUriValidator.normalizeUri(redirect_uri),
      });
      throw new BadRequestException('Invalid redirect URI');
    }

    // Validate scope
    const requestedScopes = scope ? scope.split(' ') : client.defaultScopes;
    const invalidScopes = requestedScopes.filter(s => !client.allowedScopes.includes(s));

    if (invalidScopes.length > 0) {
      throw new BadRequestException(`Invalid scopes: ${invalidScopes.join(', ')}`);
    }

    // PKCE validation for public clients (OAuth 2.1 requirement - always enforce)
    if (client.clientType === 'public' && !code_challenge) {
      throw new BadRequestException('Code challenge required for all public clients (OAuth 2.1)');
    }


    // Generate authorization code
    const code = randomBytes(32).toString('base64url');

    const authCode = this.codeRepository.create({
      code,
      clientId: client_id,
      userId,
      redirectUri: redirect_uri,
      scope: requestedScopes.join(' '),
      codeChallenge: code_challenge,
      codeChallengeMethod: code_challenge_method || 'S256',
      expiresAt: new Date(Date.now() + 60 * 1000), // 60 seconds (OAuth 2.0 Security BCP)
    });

    await this.codeRepository.save(authCode);

    return { code, state };
  }

  async token(tokenDto: TokenDto, ipAddress?: string, userAgent?: string) {
    const { grant_type } = tokenDto;

    switch (grant_type) {
      case 'authorization_code':
        return this.handleAuthorizationCodeGrant(tokenDto, ipAddress, userAgent);
      case 'client_credentials':
        return this.handleClientCredentialsGrant(tokenDto);
      case 'refresh_token':
        return this.handleRefreshTokenGrant(tokenDto, ipAddress, userAgent);
      case 'urn:ietf:params:oauth:grant-type:device_code':
        return this.deviceToken(tokenDto as any as DeviceTokenDto);
      case 'urn:ietf:params:oauth:grant-type:jwt-bearer':
        return this.jwtBearerGrant((tokenDto as any).assertion);
      default:
        throw new BadRequestException('Unsupported grant type');
    }
  }

  private async handleAuthorizationCodeGrant(tokenDto: TokenDto, ipAddress?: string, userAgent?: string) {
    const { code, client_id, client_secret, redirect_uri, code_verifier } = tokenDto;
    
    // Validate authorization code
    const authCode = await this.codeRepository.findOne({
      where: { code, clientId: client_id, redirectUri: redirect_uri, used: false },
      relations: ['user'],
    });

    if (!authCode || authCode.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired authorization code');
    }

    // Validate client
    const client = await this.clientRepository.findOne({
      where: { clientId: client_id, isActive: true },
      select: ['id', 'clientId', 'clientSecret', 'clientType', 'grantTypes', 'allowedScopes', 'accessTokenLifetime', 'refreshTokenLifetime'],
    });

    if (!client) {
      throw new BadRequestException('Invalid client');
    }

    // Validate client secret for confidential clients
    if (client.clientType === 'confidential') {
      if (!client_secret || !(await bcrypt.compare(client_secret, client.clientSecret))) {
        throw new UnauthorizedException('Invalid client credentials');
      }
    }

    // Validate PKCE if present
    if (authCode.codeChallenge) {
      if (!code_verifier) {
        throw new BadRequestException('Code verifier required');
      }

      const computedChallenge = authCode.codeChallengeMethod === 'plain'
        ? code_verifier
        : createHash('sha256').update(code_verifier).digest('base64url');

      if (computedChallenge !== authCode.codeChallenge) {
        throw new BadRequestException('Invalid code verifier');
      }
    }

    // Mark code as used
    await this.codeRepository.update(authCode.id, { used: true });

    // Generate tokens with session tracking
    const user = await this.userRepository.findOne({
      where: { id: authCode.userId },
    });

    // Get location from IP and OS from User-Agent
    const location = await this.getLocationFromIp(ipAddress);
    const os = this.getOperatingSystem(userAgent);

    // Create session first to get session ID
    const session = this.sessionRepository.create({
      userId: authCode.userId,
      refreshToken: '', // Will be updated after token generation
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      ipAddress,
      userAgent,
      location,
      os,
      lastUsedAt: new Date(),
    });

    const savedSession = await this.sessionRepository.save(session);

    // Include session ID in JWT payload
    const payload = {
      sub: authCode.userId,
      user_id: authCode.userId,
      client_id: client_id,
      scope: authCode.scope,
      aud: 'center.api',
      email: user?.email,
      session_id: savedSession.id,
    };

    const accessToken = await this.jwtRsaService.signAccessToken(payload);

    const refreshTokenPayload = {
      sub: authCode.userId,
      user_id: authCode.userId,
      client_id: client_id,
      type: 'refresh',
      scope: 'refresh',
      original_scope: authCode.scope,
      session_id: savedSession.id,
    };

    const refreshToken = await this.jwtRsaService.signRefreshToken(refreshTokenPayload);

    // Update session with hashed refresh token
    savedSession.refreshToken = await bcrypt.hash(refreshToken, 10);
    await this.sessionRepository.save(savedSession);

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: client.accessTokenLifetime,
      refresh_token: refreshToken,
      scope: authCode.scope,
    };
  }

  private async handleClientCredentialsGrant(tokenDto: TokenDto) {
    const { client_id, client_secret, scope } = tokenDto;

    // Validate client
    const client = await this.clientRepository.findOne({
      where: { clientId: client_id, isActive: true },
      select: ['id', 'clientId', 'clientSecret', 'clientType', 'grantTypes', 'allowedScopes', 'defaultScopes', 'accessTokenLifetime'],
    });

    if (!client || !client_secret || !(await bcrypt.compare(client_secret, client.clientSecret))) {
      throw new UnauthorizedException('Invalid client credentials');
    }

    if (!client.grantTypes.includes('client_credentials')) {
      throw new BadRequestException('Client credentials grant not allowed for this client');
    }

    // Validate scope
    const requestedScopes = scope ? scope.split(' ') : client.defaultScopes;
    const invalidScopes = requestedScopes.filter(s => !client.allowedScopes.includes(s));
    
    if (invalidScopes.length > 0) {
      throw new BadRequestException(`Invalid scopes: ${invalidScopes.join(', ')}`);
    }

    // Generate access token
    const payload = {
      sub: client_id,
      client_id: client_id,
      scope: requestedScopes.join(' '),
      aud: 'center.api',
    };

    const accessToken = await this.jwtRsaService.signAccessToken(payload);

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: client.accessTokenLifetime,
      scope: requestedScopes.join(' '),
    };
  }

  private async handleRefreshTokenGrant(tokenDto: TokenDto, ipAddress?: string, userAgent?: string) {
    const { refresh_token, client_id, client_secret } = tokenDto;
    
    try {
      const payload = await this.jwtRsaService.verifyToken(refresh_token!);
      
      if (payload.type !== 'refresh' || payload.client_id !== client_id) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Validate client
      const client = await this.clientRepository.findOne({
        where: { clientId: client_id, isActive: true },
        select: ['id', 'clientId', 'clientSecret', 'clientType', 'grantTypes', 'allowedScopes', 'accessTokenLifetime', 'refreshTokenLifetime'],
      });

      if (!client) {
        throw new BadRequestException('Invalid client');
      }

      // Validate client secret for confidential clients
      if (client.clientType === 'confidential') {
        if (!client_secret || !(await bcrypt.compare(client_secret, client.clientSecret))) {
          throw new UnauthorizedException('Invalid client credentials');
        }
      }

      // Get user info
      const user = await this.userRepository.findOne({
        where: { id: payload.sub },
      });

      if (!user || user.status !== 'active') {
        throw new UnauthorizedException('User not found or inactive');
      }

      // Get original scope from refresh token or use default scopes
      const originalScope = payload.original_scope || payload.scope || client.defaultScopes.join(' ');

      // Get existing session or create new one
      const sessionId = payload.session_id;
      let session = sessionId ? await this.sessionRepository.findOne({ where: { id: sessionId, userId: payload.sub } }) : null;

      if (!session) {
        // Get location and OS for new session
        const location = await this.getLocationFromIp(ipAddress);
        const os = this.getOperatingSystem(userAgent);

        // Create new session if not found
        session = this.sessionRepository.create({
          userId: payload.sub,
          refreshToken: '',
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          ipAddress,
          userAgent,
          location,
          os,
          lastUsedAt: new Date(),
        });
        session = await this.sessionRepository.save(session);
      } else {
        // Update existing session
        session.lastUsedAt = new Date();
        if (ipAddress) session.ipAddress = ipAddress;
        if (userAgent) {
          session.userAgent = userAgent;
          session.os = this.getOperatingSystem(userAgent);
        }

        // Update location if IP changed
        if (ipAddress && ipAddress !== session.ipAddress) {
          session.location = await this.getLocationFromIp(ipAddress);
        }
      }

      // Generate new access token with session_id
      const newPayload = {
        sub: payload.sub,
        user_id: payload.user_id,
        client_id: client_id,
        scope: originalScope,
        aud: 'center.api',
        email: user.email,
        session_id: session.id,
      };

      const accessToken = await this.jwtRsaService.signAccessToken(newPayload);

      // Generate new refresh token with session_id
      const newRefreshTokenPayload = {
        sub: payload.sub,
        user_id: payload.user_id,
        client_id: client_id,
        type: 'refresh',
        scope: 'refresh',
        original_scope: originalScope,
        session_id: session.id,
      };

      const newRefreshToken = await this.jwtRsaService.signRefreshToken(newRefreshTokenPayload);

      // Update session with new refresh token
      session.refreshToken = await bcrypt.hash(newRefreshToken, 10);
      await this.sessionRepository.save(session);

      return {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: client.accessTokenLifetime,
        refresh_token: newRefreshToken,
        scope: originalScope,
      };
    } catch (error) {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async createClient(ownerId: string, clientData: Partial<OAuthClient>): Promise<OAuthClient> {
    const clientId = randomBytes(16).toString('base64url');
    const clientSecret = clientData.clientType === 'confidential' 
      ? randomBytes(32).toString('base64url') 
      : undefined;

    const client = this.clientRepository.create({
      clientId,
      clientSecret,
      name: clientData.name,
      description: clientData.description,
      clientType: clientData.clientType || 'confidential',
      grantTypes: clientData.grantTypes || ['authorization_code'],
      redirectUris: clientData.redirectUris || [],
      allowedScopes: clientData.allowedScopes || ['openid', 'profile', 'email'],
      defaultScopes: clientData.defaultScopes || ['openid'],
      accessTokenLifetime: clientData.accessTokenLifetime || 3600,
      refreshTokenLifetime: clientData.refreshTokenLifetime || 2592000,
      requirePkce: clientData.requirePkce !== false,
      owner: { id: ownerId } as User,
    });

    return this.clientRepository.save(client);
  }

  async getUserById(userId: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id: userId },
      select: ['id', 'email', 'emailVerified', 'displayName', 'firstName', 'lastName', 'avatarUrl', 'updatedAt'],
    });
  }

  // Token Revocation (RFC 7009)
  async revokeToken(revokeDto: RevokeDto): Promise<void> {
    const { token, token_type_hint, client_id, client_secret } = revokeDto;

    try {
      // Try to decode token to get information
      const payload = await this.jwtRsaService.verifyToken(token);

      // Validate client if provided
      if (client_id) {
        const client = await this.clientRepository.findOne({
          where: { clientId: client_id, isActive: true },
          select: ['id', 'clientId', 'clientSecret', 'clientType'],
        });

        if (!client) {
          throw new BadRequestException('Invalid client');
        }

        // Check client secret for confidential clients
        if (client.clientType === 'confidential') {
          if (!client_secret || !(await bcrypt.compare(client_secret, client.clientSecret))) {
            throw new UnauthorizedException('Invalid client credentials');
          }
        }

        // Check if client matches token
        if (payload.client_id && payload.client_id !== client_id) {
          throw new BadRequestException('Token does not belong to this client');
        }
      }

      // Create hash of token for storage
      const tokenHash = createHash('sha256').update(token).digest('hex');

      // Check if already revoked
      const existingRevocation = await this.revokedTokenRepository.findOne({
        where: { tokenHash },
      });

      if (!existingRevocation) {
        // Determine token type
        const tokenType = payload.type === 'refresh' ? 'refresh_token' :
                         (token_type_hint || 'access_token');

        // Store revocation
        const revokedToken = this.revokedTokenRepository.create({
          tokenHash,
          tokenType: tokenType as 'access_token' | 'refresh_token',
          clientId: payload.client_id || client_id || 'unknown',
          userId: payload.sub,
          expiresAt: new Date(payload.exp * 1000),
        });

        await this.revokedTokenRepository.save(revokedToken);
      }

    } catch (error) {
      // Token invalid or expired - still respond with success per RFC
      // Store revocation attempt anyway for security logging
      const tokenHash = createHash('sha256').update(token).digest('hex');

      try {
        const revokedToken = this.revokedTokenRepository.create({
          tokenHash,
          tokenType: (token_type_hint || 'access_token') as 'access_token' | 'refresh_token',
          clientId: client_id || 'unknown',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
        });

        await this.revokedTokenRepository.save(revokedToken);
      } catch (saveError) {
        // Ignore duplicate key errors
      }
    }
  }

  async isTokenRevoked(token: string): Promise<boolean> {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    return await this.tokenRevocationService.isRevoked(tokenHash);
  }

  // Token Introspection (RFC 7662)
  async introspectToken(introspectDto: IntrospectDto): Promise<IntrospectResponse> {
    const { token } = introspectDto;

    try {
      // Check if token is revoked first
      if (await this.isTokenRevoked(token)) {
        return { active: false };
      }

      // Verify token
      const payload = await this.jwtRsaService.verifyToken(token);

      // Get user info if available
      let username = '';
      if (payload.sub && payload.sub !== payload.client_id) {
        const user = await this.userRepository.findOne({
          where: { id: payload.sub },
          select: ['email', 'displayName'],
        });
        username = user?.displayName || user?.email || '';
      }

      return {
        active: true,
        client_id: payload.client_id,
        username: username || undefined,
        scope: payload.scope,
        exp: payload.exp,
        iat: payload.iat,
        sub: payload.sub,
        aud: payload.aud,
        iss: payload.iss,
        token_type: payload.type === 'refresh' ? 'refresh_token' : 'access_token',
      };

    } catch (error) {
      return { active: false };
    }
  }

  // Device Authorization Flow (RFC 8628)
  async deviceAuthorization(deviceDto: DeviceAuthorizationDto): Promise<DeviceAuthorizationResponse> {
    const { client_id, scope } = deviceDto;

    // Validate client
    const client = await this.clientRepository.findOne({
      where: { clientId: client_id, isActive: true },
    });

    if (!client) {
      throw new BadRequestException('Invalid client');
    }

    if (!client.grantTypes.includes('urn:ietf:params:oauth:grant-type:device_code')) {
      throw new BadRequestException('Device flow not allowed for this client');
    }

    // Generate codes
    const deviceCode = randomBytes(32).toString('base64url');
    const userCode = this.generateUserCode();

    const baseUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const verificationUri = `${baseUrl}/device`;
    const verificationUriComplete = `${verificationUri}?user_code=${userCode}`;

    // Validate and set scopes
    const requestedScopes = scope ? scope.split(' ') : client.defaultScopes;
    const invalidScopes = requestedScopes.filter(s => !client.allowedScopes.includes(s));

    if (invalidScopes.length > 0) {
      throw new BadRequestException(`Invalid scopes: ${invalidScopes.join(', ')}`);
    }

    // Store device code
    const deviceCodeEntity = this.deviceCodeRepository.create({
      deviceCode,
      userCode,
      clientId: client_id,
      verificationUri,
      verificationUriComplete,
      scope: requestedScopes,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 minutes
      interval: 5,
    });

    await this.deviceCodeRepository.save(deviceCodeEntity);

    return {
      device_code: deviceCode,
      user_code: userCode,
      verification_uri: verificationUri,
      verification_uri_complete: verificationUriComplete,
      expires_in: 900, // 15 minutes
      interval: 5,
    };
  }

  async deviceToken(deviceTokenDto: DeviceTokenDto) {
    const { device_code, client_id, client_secret } = deviceTokenDto;

    // Find device code
    const deviceCodeEntity = await this.deviceCodeRepository.findOne({
      where: { deviceCode: device_code, clientId: client_id },
    });

    if (!deviceCodeEntity || deviceCodeEntity.expiresAt < new Date() || deviceCodeEntity.used) {
      throw new BadRequestException('Invalid or expired device code');
    }

    // Validate client
    const client = await this.clientRepository.findOne({
      where: { clientId: client_id, isActive: true },
      select: ['id', 'clientId', 'clientSecret', 'clientType', 'grantTypes', 'allowedScopes', 'accessTokenLifetime', 'refreshTokenLifetime'],
    });

    if (!client) {
      throw new BadRequestException('Invalid client');
    }

    // Check client secret for confidential clients
    if (client.clientType === 'confidential') {
      if (!client_secret || !(await bcrypt.compare(client_secret, client.clientSecret))) {
        throw new UnauthorizedException('Invalid client credentials');
      }
    }

    // Check if authorized
    if (!deviceCodeEntity.authorized || !deviceCodeEntity.userId) {
      throw new BadRequestException('Authorization pending');
    }

    // Mark as used
    await this.deviceCodeRepository.update(deviceCodeEntity.id, { used: true });

    // Get user
    const user = await this.userRepository.findOne({
      where: { id: deviceCodeEntity.userId },
    });

    // Generate tokens
    const payload = {
      sub: deviceCodeEntity.userId,
      user_id: deviceCodeEntity.userId,
      client_id: client_id,
      scope: deviceCodeEntity.scope.join(' '),
      aud: 'center.api',
      email: user?.email,
    };

    const accessToken = await this.jwtRsaService.signAccessToken(payload);

    const refreshTokenPayload = {
      sub: deviceCodeEntity.userId,
      user_id: deviceCodeEntity.userId,
      client_id: client_id,
      type: 'refresh',
      scope: 'refresh',
      original_scope: deviceCodeEntity.scope.join(' '),
    };

    const refreshToken = await this.jwtRsaService.signRefreshToken(refreshTokenPayload);

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: client.accessTokenLifetime,
      refresh_token: refreshToken,
      scope: deviceCodeEntity.scope.join(' '),
    };
  }

  async verifyDeviceCode(verificationDto: DeviceVerificationDto): Promise<{ success: boolean; message?: string }> {
    const { user_code, user_id } = verificationDto;

    // Find device code by user code
    const deviceCodeEntity = await this.deviceCodeRepository.findOne({
      where: { userCode: user_code },
    });

    if (!deviceCodeEntity || deviceCodeEntity.expiresAt < new Date()) {
      return { success: false, message: 'Invalid or expired user code' };
    }

    if (deviceCodeEntity.authorized) {
      return { success: false, message: 'User code already used' };
    }

    // Authorize the device
    await this.deviceCodeRepository.update(deviceCodeEntity.id, {
      authorized: true,
      userId: user_id,
    });

    return { success: true };
  }

  // JWT Bearer Token Grant (RFC 7523)
  async jwtBearerGrant(assertion: string): Promise<any> {
    try {
      // Verify JWT assertion
      const payload = await this.jwtRsaService.verifyToken(assertion);

      // Validate assertion claims
      if (!payload.iss || !payload.sub || !payload.aud || !payload.exp) {
        throw new BadRequestException('Invalid JWT assertion format');
      }

      // Check expiration
      if (payload.exp < Date.now() / 1000) {
        throw new BadRequestException('JWT assertion has expired');
      }

      // Validate audience (should be token endpoint)
      const expectedAud = `${process.env.API_URL || 'http://localhost:3001'}/oauth/token`;
      if (payload.aud !== expectedAud) {
        throw new BadRequestException('Invalid audience in JWT assertion');
      }

      // Find client by issuer or subject
      const client = await this.clientRepository.findOne({
        where: [
          { clientId: payload.iss },
          { clientId: payload.sub },
        ],
      });

      if (!client || !client.isActive) {
        throw new BadRequestException('Invalid client in JWT assertion');
      }

      if (!client.grantTypes.includes('urn:ietf:params:oauth:grant-type:jwt-bearer')) {
        throw new BadRequestException('JWT Bearer grant not allowed for this client');
      }

      // Generate access token
      const tokenPayload = {
        sub: payload.sub,
        client_id: client.clientId,
        scope: client.defaultScopes.join(' '),
        aud: 'center.api',
      };

      const accessToken = await this.jwtRsaService.signAccessToken(tokenPayload);

      return {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: client.accessTokenLifetime,
        scope: client.defaultScopes.join(' '),
      };

    } catch (error) {
      throw new BadRequestException('Invalid JWT assertion: ' + error.message);
    }
  }

  private generateUserCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = randomBytes(8); // Cryptographically secure random
    let result = '';
    for (let i = 0; i < 8; i++) {
      if (i === 4) result += '-';
      const randomIndex = bytes[i] % chars.length;
      result += chars.charAt(randomIndex);
    }
    return result;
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

}