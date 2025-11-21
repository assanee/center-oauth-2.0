import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthService } from './auth.service';
import { User } from '../users/entities/user.entity';
import { Session } from './entities/session.entity';
import { RegisterDto, LoginDto } from './dto';
import { UnauthorizedException } from '@nestjs/common';
import { JwtRsaService } from './services/jwt-rsa.service';
import * as bcrypt from 'bcryptjs';

jest.mock('bcryptjs');

describe('AuthService', () => {
  let service: AuthService;
  let userRepository: jest.Mocked<Repository<User>>;
  let sessionRepository: jest.Mocked<Repository<Session>>;
  let jwtRsaService: jest.Mocked<JwtRsaService>;

  const mockUser: Partial<User> = {
    id: 'user-123',
    email: 'test@example.com',
    password: 'hashedPassword',
    displayName: 'Test User',
    status: 'active',
    failedLoginAttempts: 0,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Session),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            findOne: jest.fn(),
            update: jest.fn(),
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

    service = module.get<AuthService>(AuthService);
    userRepository = module.get(getRepositoryToken(User));
    sessionRepository = module.get(getRepositoryToken(Session));
    jwtRsaService = module.get<JwtRsaService>(JwtRsaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('register', () => {
    const registerDto: RegisterDto = {
      email: 'new@example.com',
      password: 'password123',
      displayName: 'New User',
    };

    it('should register a new user successfully', async () => {
      // Arrange
      userRepository.findOne.mockResolvedValue(null);
      userRepository.create.mockReturnValue(mockUser as User);
      userRepository.save.mockResolvedValue(mockUser as User);
      sessionRepository.create.mockReturnValue({} as Session);
      sessionRepository.save.mockResolvedValue({} as Session);
      jwtRsaService.signAccessToken.mockResolvedValue('mock-access-token');
      jwtRsaService.signRefreshToken.mockResolvedValue('mock-refresh-token');
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashedPassword');

      // Act
      const result = await service.register(registerDto);

      // Assert
      expect(userRepository.findOne).toHaveBeenCalledWith({ where: { email: registerDto.email } });
      expect(bcrypt.hash).toHaveBeenCalledWith(registerDto.password, 12);
      expect(userRepository.create).toHaveBeenCalledWith({
        email: registerDto.email,
        password: 'hashedPassword',
        displayName: registerDto.displayName,
        firstName: undefined,
        lastName: undefined,
      });
      expect(userRepository.save).toHaveBeenCalled();
      expect(result).toBeDefined();
      expect(result.user).toEqual(mockUser);
      expect(result.tokens).toBeDefined();
    });

    it('should throw error if user already exists', async () => {
      // Arrange
      userRepository.findOne.mockResolvedValue(mockUser as User);

      // Act & Assert
      await expect(service.register(registerDto)).rejects.toThrow(UnauthorizedException);
      expect(userRepository.findOne).toHaveBeenCalledWith({ where: { email: registerDto.email } });
    });
  });

  describe('login', () => {
    const loginDto: LoginDto = {
      email: 'test@example.com',
      password: 'password123',
    };

    it('should login user successfully', async () => {
      // Arrange
      userRepository.findOne.mockResolvedValue(mockUser as User);
      userRepository.update.mockResolvedValue({} as any);
      sessionRepository.create.mockReturnValue({} as Session);
      sessionRepository.save.mockResolvedValue({} as Session);
      jwtRsaService.signAccessToken.mockResolvedValue('mock-access-token');
      jwtRsaService.signRefreshToken.mockResolvedValue('mock-refresh-token');
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashedRefreshToken');

      // Act
      const result = await service.login(loginDto);

      // Assert
      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: { email: loginDto.email },
        select: ['id', 'email', 'password', 'displayName', 'status', 'failedLoginAttempts', 'lockedUntil']
      });
      expect(bcrypt.compare).toHaveBeenCalledWith(loginDto.password, mockUser.password);
      expect(result).toBeDefined();
      expect(result.user).toBeDefined();
      expect(result.tokens).toBeDefined();
    });

    it('should throw error for invalid credentials', async () => {
      // Arrange
      userRepository.findOne.mockResolvedValue(mockUser as User);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      // Act & Assert
      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw error for inactive user', async () => {
      // Arrange
      const inactiveUser = { ...mockUser, status: 'suspended' };
      userRepository.findOne.mockResolvedValue(inactiveUser as User);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      // Act & Assert
      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw error for locked user', async () => {
      // Arrange
      const lockedUser = { ...mockUser, lockedUntil: new Date(Date.now() + 10000) };
      userRepository.findOne.mockResolvedValue(lockedUser as User);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      // Act & Assert
      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('refreshToken', () => {
    it('should refresh token successfully', async () => {
      // Arrange
      const refreshToken = 'valid-refresh-token';
      const mockSession = {
        id: 'session-123',
        refreshToken: 'hashedToken',
        expiresAt: new Date(Date.now() + 10000),
        user: mockUser,
        isActive: true,
      };

      sessionRepository.findOne.mockResolvedValue(mockSession as Session);
      sessionRepository.save.mockResolvedValue({} as Session);
      jwtRsaService.signAccessToken.mockResolvedValue('new-access-token');
      jwtRsaService.signRefreshToken.mockResolvedValue('new-refresh-token');
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashedToken');

      // Act
      const result = await service.refreshToken(refreshToken);

      // Assert
      expect(result).toBeDefined();
      expect(result.tokens).toBeDefined();
      expect(jwtRsaService.signAccessToken).toHaveBeenCalled();
      expect(jwtRsaService.signRefreshToken).toHaveBeenCalled();
    });

    it('should throw error for invalid refresh token', async () => {
      // Arrange
      sessionRepository.findOne.mockResolvedValue(null);

      // Act & Assert
      await expect(service.refreshToken('invalid-token')).rejects.toThrow(UnauthorizedException);
    });

    it('should throw error for expired refresh token', async () => {
      // Arrange
      const expiredSession = {
        refreshToken: 'hashedToken',
        expiresAt: new Date(Date.now() - 10000), // Expired
        user: mockUser,
        isActive: true,
      };

      sessionRepository.findOne.mockResolvedValue(expiredSession as Session);

      // Act & Assert
      await expect(service.refreshToken('expired-token')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('should logout successfully', async () => {
      // Arrange
      const refreshToken = 'refresh-token';
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashedToken');
      sessionRepository.update.mockResolvedValue({} as any);

      // Act
      await service.logout(refreshToken);

      // Assert
      expect(sessionRepository.update).toHaveBeenCalledWith(
        { refreshToken: 'hashedToken' },
        { isActive: false }
      );
    });
  });
});