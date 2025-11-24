# Testing Guide - Center OAuth 2.0

> [!WARNING]
> **Implementation Status**: Tests are not yet implemented. This guide provides the framework and examples for achieving 90%+ coverage. Implementation is planned within 2 weeks.

## 🎯 Goal: Achieve 90%+ Test Coverage


Current Coverage Target: **90%+**

---

## 📋 Testing Strategy

### Unit Tests (Priority: High)
Test individual functions and methods in isolation.

**Focus Areas:**
1. **Auth Service** - All authentication methods
2. **OAuth Service** - OAuth flows and token generation
3. **MFA Service** - TOTP and backup code logic
4. **JWT Service** - Token signing and verification
5. **Validators** - Input validation logic

**Example: Auth Service Test**
```typescript
// apps/api/src/auth/auth.service.spec.ts
describe('AuthService', () => {
  describe('register', () => {
    it('should register a new user successfully', async () => {
      const registerDto = {
        email: 'test@example.com',
        password: 'Password123!',
        name: 'Test User'
      };
      
      const result = await authService.register(registerDto);
      
      expect(result.user).toBeDefined();
      expect(result.user.email).toBe(registerDto.email);
      expect(result.tokens).toBeDefined();
    });

    it('should throw ConflictException if email exists', async () => {
      // Test duplicate email
    });

    it('should hash password before saving', async () => {
      // Test password hashing
    });
  });
});
```

---

### Integration Tests (Priority: Medium)
Test interactions between multiple components.

**Focus Areas:**
1. **Database Operations** - Repository interactions
2. **Redis Operations** - Caching and sessions
3. **External Services** - Email, SMS providers
4. **Module Integration** - Cross-module dependencies

**Example: OAuth Integration Test**
```typescript
describe('OAuth Integration', () => {
  it('should complete authorization code flow', async () => {
    // 1. Authorize
    const authCode = await oauthService.authorize({
      client_id: 'test-client',
      redirect_uri: 'http://localhost:3000/callback',
      response_type: 'code',
      scope: 'openid profile'
    }, userId);

    // 2. Exchange code for token
    const tokens = await oauthService.token({
      grant_type: 'authorization_code',
      code: authCode,
      client_id: 'test-client',
      client_secret: 'secret'
    });

    expect(tokens.access_token).toBeDefined();
    expect(tokens.refresh_token).toBeDefined();
  });
});
```

---

### E2E Tests (Priority: Medium)
Test complete user flows through HTTP endpoints.

**See:** [e2e_testing_guide.md](./e2e_testing_guide.md) for detailed examples.

---

## 🔧 Setup Testing Environment

### 1. Install Additional Dependencies
```bash
npm install --save-dev @faker-js/faker supertest
```

### 2. Configure Test Database
```typescript
// test/test-database.config.ts
export const testDatabaseConfig = {
  type: 'postgres',
  host: 'localhost',
  port: 5433, // Different port for test DB
  username: 'test',
  password: 'test',
  database: 'center_oauth_test',
  entities: ['src/**/*.entity.ts'],
  synchronize: true, // OK for tests
  dropSchema: true,  // Clean DB before each test
};
```

### 3. Setup Test Module
```typescript
// test/test-helpers.ts
export async function createTestingModule() {
  const module = await Test.createTestingModule({
    imports: [
      TypeOrmModule.forRoot(testDatabaseConfig),
      AuthModule,
      OAuthModule,
      // ... other modules
    ],
  }).compile();

  return module;
}
```

---

## 📊 Coverage Requirements by Module

| Module | Target Coverage | Priority |
|--------|----------------|----------|
| AuthService | 95% | High |
| OAuthService | 95% | High |
| MfaService | 90% | High |
| JwtRsaService | 95% | High |
| UserService | 85% | Medium |
| HealthService | 80% | Low |

---

## 🧪 Test Categories

### 1. Happy Path Tests
Test successful scenarios:
```typescript
it('should login with valid credentials', async () => {
  const result = await authService.login({
    email: 'test@example.com',
    password: 'Password123!'
  });
  
  expect(result.tokens).toBeDefined();
});
```

### 2. Error Path Tests
Test error handling:
```typescript
it('should throw UnauthorizedException for invalid password', async () => {
  await expect(
    authService.login({
      email: 'test@example.com',
      password: 'WrongPassword'
    })
  ).rejects.toThrow(UnauthorizedException);
});
```

### 3. Edge Case Tests
Test boundary conditions:
```typescript
it('should handle empty email', async () => {
  // Test validation
});

it('should handle very long passwords', async () => {
  // Test with 100+ character password
});
```

### 4. Security Tests
Test security features:
```typescript
it('should prevent SQL injection', async () => {
  // Test with malicious input
});

it('should sanitize XSS inputs', async () => {
  const result = await authService.register({
    email: 'test@example.com',
    name: '<script>alert("XSS")</script>',
    password: 'Password123!'
  });
  
  expect(result.user.name).not.toContain('<script>');
});
```

---

## 🚀 Running Tests

```bash
# Run all tests
npm test

# Run tests with coverage
npm run test:cov

# Run specific test file
npm test auth.service.spec.ts

# Watch mode
npm run test:watch

# Debug mode
npm run test:debug
```

---

## 📈 Improving Coverage

### 1. Identify Untested Code
```bash
npm run test:cov
# Opens coverage/lcov-report/index.html

# Or use CLI
npx nyc report --reporter=text
```

### 2. Priority Order
1. **Services** - Core business logic (highest value)
2. **Controllers** - Request handling
3. **Guards** - Authorization logic
4. **Pipes** - Validation logic
5. **Interceptors** - Cross-cutting concerns
6. **Filters** - Error handling

### 3. Mock External Dependencies
```typescript
// Mock Redis
const mockRedisClient = {
  get: jest.fn(),
  set: jest.fn(),
  setex: jest.fn(),
  del: jest.fn(),
};

// Mock Email Service
const mockEmailService = {
  send: jest.fn().mockResolvedValue(true),
};

// Use in tests
const module = await Test.createTestingModule({
  providers: [
    AuthService,
    {
      provide: REDIS_CLIENT,
      useValue: mockRedisClient,
    },
    {
      provide: EmailService,
      useValue: mockEmailService,
    },
  ],
}).compile();
```

---

## ✅ Test Checklist

Before considering a module "complete":

- [ ] All public methods have tests
- [ ] Happy paths covered
- [ ] Error paths covered
- [ ] Edge cases covered
- [ ] Security scenarios tested
- [ ] Integration with other modules tested
- [ ] Coverage >= target percentage
- [ ] No skipped tests (`.skip()`)
- [ ] No "TODO" comments in tests

---

## 📝 Best Practices

1. **Use Descriptive Names**
   ```typescript
   // Good
   it('should throw UnauthorizedException when password is incorrect')
   
   // Bad
   it('test login')
   ```

2. **Arrange-Act-Assert Pattern**
   ```typescript
   it('should do something', async () => {
     // Arrange
     const input = createTestData();
     
     // Act
     const result = await service.method(input);
     
     // Assert
     expect(result).toBeDefined();
   });
   ```

3. **One Assertion Per Test** (when possible)
   ```typescript
   // Good - focused test
   it('should return user with correct email', async () => {
     const result = await service.getUser('id');
     expect(result.email).toBe('test@example.com');
   });
   ```

4. **Use Test Factories**
   ```typescript
   // test/factories/user.factory.ts
   export function createTestUser(overrides = {}) {
     return {
       id: faker.string.uuid(),
       email: faker.internet.email(),
       name: faker.person.fullName(),
       ...overrides
     };
   }
   ```

---

## 🎯 Next Steps

1. **Run current coverage**: `npm run test:cov`
2. **Identify gaps**: Check coverage report
3. **Prioritize**: Start with Services (highest value)
4. **Implement tests**: Follow examples above
5. **Verify**: Ensure 90%+ coverage achieved

**Target Date**: 2 weeks from now  
**Owner**: Development Team  
**Review**: Weekly coverage reports
