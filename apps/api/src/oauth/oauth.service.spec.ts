import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { OAuthService } from './oauth.service';
import { OAuthClient } from './entities/oauth-client.entity';
import { OAuthCode } from './entities/oauth-code.entity';
import { User } from '../users/entities/user.entity';
import { AuthorizeDto, TokenDto } from './dto';
import { JwtRsaService } from '../auth/services/jwt-rsa.service';

describe('OAuthService', () => {
  let service: OAuthService;
  let clientRepository: jest.Mocked<Repository<OAuthClient>>;
  let codeRepository: jest.Mocked<Repository<OAuthCode>>;
  let userRepository: jest.Mocked<Repository<User>>;
  let jwtRsaService: jest.Mocked<JwtRsaService>;

  const mockClient: Partial<OAuthClient> = {
    id: 'client-123',
    clientId: 'test-client',
    clientSecret: 'client-secret',
    name: 'Test Client',
    clientType: 'confidential',
    grantTypes: ['authorization_code'],
    redirectUris: ['http://localhost:3000/callback'],
    allowedScopes: ['openid', 'profile', 'email'],
    defaultScopes: ['openid'],
    accessTokenLifetime: 3600,
    refreshTokenLifetime: 2592000,
    requirePkce: true,
    isActive: true,
  };

  const mockUser: Partial<User> = {
    id: 'user-123',
    email: 'test@example.com',
    displayName: 'Test User',
    status: 'active',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OAuthService,
        {
          provide: getRepositoryToken(OAuthClient),
          useValue: {
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(OAuthCode),
          useValue: {
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: JwtRsaService,
          useValue: {
            signAccessToken: jest.fn(),
            signRefreshToken: jest.fn(),
            verifyToken: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<OAuthService>(OAuthService);
    clientRepository = module.get(getRepositoryToken(OAuthClient));
    codeRepository = module.get(getRepositoryToken(OAuthCode));
    userRepository = module.get(getRepositoryToken(User));
    jwtRsaService = module.get<JwtRsaService>(JwtRsaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getClientInfo', () => {
    it('should return client info for valid client', async () => {
      // Arrange
      clientRepository.findOne.mockResolvedValue(mockClient as OAuthClient);

      // Act
      const result = await service.getClientInfo('test-client');

      // Assert
      expect(clientRepository.findOne).toHaveBeenCalledWith({
        where: { clientId: 'test-client', isActive: true },
        select: ['id', 'clientId', 'name', 'description', 'allowedScopes', 'redirectUris', 'requirePkce'],
      });
      expect(result).toEqual(mockClient);
    });

    it('should throw error for invalid client', async () => {
      // Arrange
      clientRepository.findOne.mockResolvedValue(null);

      // Act & Assert
      await expect(service.getClientInfo('invalid-client')).rejects.toThrow(BadRequestException);
    });
  });

  describe('authorize', () => {
    const authorizeDto: AuthorizeDto = {
      response_type: 'code',
      client_id: 'test-client',
      redirect_uri: 'http://localhost:3000/callback',
      scope: 'openid profile',
      state: 'random-state',
      code_challenge: 'code-challenge',
      code_challenge_method: 'S256',
    };

    it('should authorize successfully', async () => {
      // Arrange
      clientRepository.findOne.mockResolvedValue(mockClient as OAuthClient);
      codeRepository.create.mockReturnValue({} as OAuthCode);
      codeRepository.save.mockResolvedValue({} as OAuthCode);

      // Act
      const result = await service.authorize(authorizeDto, 'user-123');

      // Assert
      expect(clientRepository.findOne).toHaveBeenCalledWith({
        where: { clientId: authorizeDto.client_id, isActive: true },
      });
      expect(codeRepository.create).toHaveBeenCalled();
      expect(codeRepository.save).toHaveBeenCalled();
      expect(result.code).toBeDefined();
      expect(result.state).toBe(authorizeDto.state);
    });

    it('should throw error for invalid client', async () => {
      // Arrange
      clientRepository.findOne.mockResolvedValue(null);

      // Act & Assert
      await expect(service.authorize(authorizeDto, 'user-123')).rejects.toThrow(BadRequestException);
    });

    it('should throw error for invalid redirect URI', async () => {
      // Arrange
      const invalidClient = { ...mockClient, redirectUris: ['http://different.com'] };
      clientRepository.findOne.mockResolvedValue(invalidClient as OAuthClient);

      // Act & Assert
      await expect(service.authorize(authorizeDto, 'user-123')).rejects.toThrow(BadRequestException);
    });

    it('should throw error for invalid scope', async () => {
      // Arrange
      const authorizeWithInvalidScope = { ...authorizeDto, scope: 'invalid-scope' };
      clientRepository.findOne.mockResolvedValue(mockClient as OAuthClient);

      // Act & Assert
      await expect(service.authorize(authorizeWithInvalidScope, 'user-123')).rejects.toThrow(BadRequestException);
    });
  });

  describe('token - authorization_code grant', () => {
    const tokenDto: TokenDto = {
      grant_type: 'authorization_code',
      code: 'auth-code',
      client_id: 'test-client',
      client_secret: 'client-secret',
      redirect_uri: 'http://localhost:3000/callback',
      code_verifier: 'code-verifier',
    };

    const mockAuthCode: Partial<OAuthCode> = {
      id: 'code-123',
      code: 'auth-code',
      clientId: 'test-client',
      userId: 'user-123',
      redirectUri: 'http://localhost:3000/callback',
      scope: 'openid profile',
      codeChallenge: 'code-challenge',
      codeChallengeMethod: 'S256',
      expiresAt: new Date(Date.now() + 600000), // 10 minutes
      used: false,
    };

    it('should exchange code for tokens successfully', async () => {
      // Arrange
      codeRepository.findOne.mockResolvedValue(mockAuthCode as OAuthCode);
      codeRepository.update.mockResolvedValue({} as any);
      clientRepository.findOne.mockResolvedValue(mockClient as OAuthClient);
      userRepository.findOne.mockResolvedValue(mockUser as User);
      jwtRsaService.signAccessToken.mockResolvedValue('mock-access-token');
      jwtRsaService.signRefreshToken.mockResolvedValue('mock-refresh-token');

      // Act
      const result = await service.token(tokenDto);

      // Assert
      expect(codeRepository.findOne).toHaveBeenCalledWith({
        where: { code: tokenDto.code, clientId: tokenDto.client_id, redirectUri: tokenDto.redirect_uri, used: false },
        relations: ['user'],
      });
      expect(codeRepository.update).toHaveBeenCalledWith(mockAuthCode.id, { used: true });
      expect(result.access_token).toBeDefined();
      expect(result.token_type).toBe('Bearer');
      expect(result.expires_in).toBe(3600);
      expect(result.refresh_token).toBeDefined();
    });

    it('should throw error for invalid authorization code', async () => {
      // Arrange
      codeRepository.findOne.mockResolvedValue(null);

      // Act & Assert
      await expect(service.token(tokenDto)).rejects.toThrow(BadRequestException);
    });

    it('should throw error for expired authorization code', async () => {
      // Arrange
      const expiredCode = { ...mockAuthCode, expiresAt: new Date(Date.now() - 1000) };
      codeRepository.findOne.mockResolvedValue(expiredCode as OAuthCode);

      // Act & Assert
      await expect(service.token(tokenDto)).rejects.toThrow(BadRequestException);
    });

    it('should throw error for invalid client credentials', async () => {
      // Arrange
      codeRepository.findOne.mockResolvedValue(mockAuthCode as OAuthCode);
      clientRepository.findOne.mockResolvedValue(mockClient as OAuthClient);

      const invalidTokenDto = { ...tokenDto, client_secret: 'wrong-secret' };

      // Act & Assert
      await expect(service.token(invalidTokenDto)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('token - client_credentials grant', () => {
    const tokenDto: TokenDto = {
      grant_type: 'client_credentials',
      client_id: 'test-client',
      client_secret: 'client-secret',
      scope: 'openid',
    };

    it('should issue token for client credentials grant', async () => {
      // Arrange
      const clientWithCredentialsGrant = {
        ...mockClient,
        grantTypes: ['client_credentials'],
      };
      clientRepository.findOne.mockResolvedValue(clientWithCredentialsGrant as OAuthClient);
      jwtRsaService.signAccessToken.mockResolvedValue('mock-access-token');
      jwtRsaService.signRefreshToken.mockResolvedValue('mock-refresh-token');

      // Act
      const result = await service.token(tokenDto);

      // Assert
      expect(clientRepository.findOne).toHaveBeenCalledWith({
        where: { clientId: tokenDto.client_id, isActive: true },
      });
      expect(result.access_token).toBeDefined();
      expect(result.token_type).toBe('Bearer');
      expect(result.expires_in).toBe(3600);
      expect(result.scope).toBe('openid');
    });

    it('should throw error for invalid client credentials', async () => {
      // Arrange
      clientRepository.findOne.mockResolvedValue(null);

      // Act & Assert
      await expect(service.token(tokenDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw error if client credentials grant not allowed', async () => {
      // Arrange
      clientRepository.findOne.mockResolvedValue(mockClient as OAuthClient);

      // Act & Assert
      await expect(service.token(tokenDto)).rejects.toThrow(BadRequestException);
    });
  });

  describe('createClient', () => {
    const clientData = {
      name: 'New Client',
      description: 'Test client',
      clientType: 'public' as const,
      redirectUris: ['http://localhost:3000/callback'],
    };

    it('should create new client successfully', async () => {
      // Arrange
      clientRepository.create.mockReturnValue({} as OAuthClient);
      clientRepository.save.mockResolvedValue(mockClient as OAuthClient);

      // Act
      const result = await service.createClient('owner-123', clientData);

      // Assert
      expect(clientRepository.create).toHaveBeenCalled();
      expect(clientRepository.save).toHaveBeenCalled();
      expect(result).toEqual(mockClient);
    });
  });
});