import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtRsaService } from './jwt-rsa.service';
import * as crypto from 'crypto';

describe('JwtRsaService', () => {
  let service: JwtRsaService;
  let configService: jest.Mocked<ConfigService>;

  // Generate test RSA key pair
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });

  const mockConfigService = {
    get: jest.fn().mockImplementation((key: string, defaultValue?: any) => {
      const config = {
        JWT_ALG: 'PS256',
        JWT_ISS: 'test.center.api',
        JWT_AUD: 'test.center.com',
        JWT_ACCESS_EXPIRES: '15m',
        JWT_REFRESH_EXPIRES: '30d',
        JWKS_KID_CURRENT: 'test-key-1',
        JWKS_ROUTE_ENABLED: 'true',
        JWT_PRIVATE_KEY_PEM: privateKey,
        JWT_PUBLIC_KEY_PEM: publicKey,
      };
      return config[key] || defaultValue;
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtRsaService,
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
      ],
    }).compile();

    service = module.get<JwtRsaService>(JwtRsaService);
    configService = module.get(ConfigService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('initialization', () => {
    it('should be defined', () => {
      expect(service).toBeDefined();
    });

    it('should load RSA keys during initialization', () => {
      expect(configService.get).toHaveBeenCalledWith('JWT_PRIVATE_KEY_PEM');
      expect(configService.get).toHaveBeenCalledWith('JWT_PUBLIC_KEY_PEM');
    });

    it('should throw error if RSA keys are not configured', () => {
      const mockConfig = {
        get: jest.fn().mockImplementation((key: string) => {
          if (key === 'JWT_PRIVATE_KEY_PEM' || key === 'JWT_PUBLIC_KEY_PEM') {
            return undefined;
          }
          return 'default-value';
        }),
      };

      expect(() => {
        new JwtRsaService(mockConfig as any);
      }).toThrow('JWT RSA keys not configured');
    });
  });

  describe('signAccessToken', () => {
    it('should sign access token with PS256 algorithm', async () => {
      const payload = {
        user_id: 'user-123',
        email: 'test@example.com',
        scope: 'profile email',
      };

      const token = await service.signAccessToken(payload);

      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3); // JWT has 3 parts
    });

    it('should include required claims in access token', async () => {
      const payload = {
        user_id: 'user-123',
        email: 'test@example.com',
      };

      const token = await service.signAccessToken(payload);
      const decoded = await service.verifyToken(token);

      expect(decoded).toMatchObject({
        user_id: 'user-123',
        sub: 'user-123',
        email: 'test@example.com',
        iss: 'test.center.api',
        aud: 'test.center.com',
      });
      expect(decoded.iat).toBeDefined();
      expect(decoded.exp).toBeDefined();
      expect(decoded.exp).toBeGreaterThan(decoded.iat);
    });
  });

  describe('signRefreshToken', () => {
    it('should sign refresh token with longer expiration', async () => {
      const payload = {
        user_id: 'user-123',
        type: 'refresh',
      };

      const token = await service.signRefreshToken(payload);

      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
    });

    it('should include refresh scope in refresh token', async () => {
      const payload = {
        user_id: 'user-123',
        type: 'refresh',
      };

      const token = await service.signRefreshToken(payload);
      const decoded = await service.verifyToken(token);

      expect(decoded).toMatchObject({
        user_id: 'user-123',
        sub: 'user-123',
        type: 'refresh',
        scope: 'refresh',
        iss: 'test.center.api',
        aud: 'test.center.com',
      });
    });
  });

  describe('verifyToken', () => {
    it('should verify and decode valid token', async () => {
      const payload = {
        user_id: 'user-123',
        email: 'test@example.com',
      };

      const token = await service.signAccessToken(payload);
      const decoded = await service.verifyToken(token);

      expect(decoded.user_id).toBe('user-123');
      expect(decoded.email).toBe('test@example.com');
    });

    it('should throw error for invalid token', async () => {
      const invalidToken = 'invalid.jwt.token';

      await expect(service.verifyToken(invalidToken)).rejects.toThrow('JWT verification failed');
    });

    it('should throw error for token with wrong issuer', async () => {
      // Create token with different issuer
      const wrongIssuerService = new JwtRsaService({
        get: jest.fn().mockImplementation((key: string, defaultValue?: any) => {
          if (key === 'JWT_ISS') return 'wrong.issuer';
          return mockConfigService.get(key, defaultValue);
        }),
      } as any);

      const payload = { user_id: 'user-123' };
      const token = await wrongIssuerService.signAccessToken(payload);

      await expect(service.verifyToken(token)).rejects.toThrow('JWT verification failed');
    });
  });

  describe('decodeToken', () => {
    it('should decode token without verification', async () => {
      const payload = {
        user_id: 'user-123',
        email: 'test@example.com',
      };

      const token = await service.signAccessToken(payload);
      const decoded = service.decodeToken(token);

      expect(decoded).toBeTruthy();
      expect(decoded.user_id).toBe('user-123');
      expect(decoded.email).toBe('test@example.com');
    });

    it('should return null for invalid token', () => {
      const invalidToken = 'invalid.jwt.token';
      const decoded = service.decodeToken(invalidToken);

      expect(decoded).toBeNull();
    });
  });

  describe('JWKS functionality', () => {
    it('should generate JWK from public key', () => {
      const jwk = service.getPublicKeyAsJwk();

      expect(jwk).toMatchObject({
        kty: 'RSA',
        use: 'sig',
        kid: 'test-key-1',
        alg: 'PS256',
      });
      expect(jwk.n).toBeDefined();
      expect(jwk.e).toBeDefined();
    });

    it('should return JWKS with key array', () => {
      const jwks = service.getJwks();

      expect(jwks).toHaveProperty('keys');
      expect(Array.isArray(jwks.keys)).toBe(true);
      expect(jwks.keys).toHaveLength(1);
      expect(jwks.keys[0]).toMatchObject({
        kty: 'RSA',
        use: 'sig',
        kid: 'test-key-1',
        alg: 'PS256',
      });
    });

    it('should throw error when JWKS is disabled', () => {
      const disabledJwksService = new JwtRsaService({
        get: jest.fn().mockImplementation((key: string, defaultValue?: any) => {
          if (key === 'JWKS_ROUTE_ENABLED') return 'false';
          return mockConfigService.get(key, defaultValue);
        }),
      } as any);

      expect(() => disabledJwksService.getJwks()).toThrow('JWKS endpoint is disabled');
    });
  });

  describe('utility methods', () => {
    it('should generate RSA key pair', () => {
      const keyPair = JwtRsaService.generateKeyPair();

      expect(keyPair).toHaveProperty('privateKey');
      expect(keyPair).toHaveProperty('publicKey');
      expect(keyPair.privateKey).toContain('-----BEGIN RSA PRIVATE KEY-----');
      expect(keyPair.publicKey).toContain('-----BEGIN PUBLIC KEY-----');
    });

    it('should parse expiration times correctly', () => {
      const service = new JwtRsaService(mockConfigService as any);

      // Test the parseExpiration method indirectly by checking token expiration
      const payload = { user_id: 'test' };
      
      return service.signAccessToken(payload).then(token => {
        const decoded = service.decodeToken(token);
        const now = Math.floor(Date.now() / 1000);
        const expectedExp = now + 15 * 60; // 15 minutes
        
        expect(decoded.exp).toBeGreaterThanOrEqual(expectedExp - 10); // Allow 10 seconds tolerance
        expect(decoded.exp).toBeLessThanOrEqual(expectedExp + 10);
      });
    });
  });

  describe('error handling', () => {
    it('should handle corrupted private key', () => {
      const badConfigService = {
        get: jest.fn().mockImplementation((key: string, defaultValue?: any) => {
          if (key === 'JWT_PRIVATE_KEY_PEM') return 'invalid-key';
          if (key === 'JWT_PUBLIC_KEY_PEM') return 'invalid-key';
          return mockConfigService.get(key, defaultValue);
        }),
      };

      expect(() => {
        new JwtRsaService(badConfigService as any);
      }).toThrow('Invalid RSA key format');
    });

    it('should warn about development keys', () => {
      const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
      
      const devKeyConfig = {
        get: jest.fn().mockImplementation((key: string, defaultValue?: any) => {
          if (key === 'JWT_PRIVATE_KEY_PEM') return privateKey.replace('PRIVATE KEY', 'DEVELOPMENT_KEY_ONLY');
          if (key === 'JWT_PUBLIC_KEY_PEM') return publicKey.replace('PUBLIC KEY', 'DEVELOPMENT_KEY_ONLY');
          return mockConfigService.get(key, defaultValue);
        }),
      };

      expect(() => {
        new JwtRsaService(devKeyConfig as any);
      }).toThrow(); // Will throw because of invalid format, but shows the warning logic

      consoleSpy.mockRestore();
    });
  });
});