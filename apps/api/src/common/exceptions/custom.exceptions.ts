import { HttpException, HttpStatus } from '@nestjs/common';

export class ValidationException extends HttpException {
  constructor(message: string, errors?: any[]) {
    super(
      {
        error: 'VALIDATION_ERROR',
        message,
        details: errors,
      },
      HttpStatus.BAD_REQUEST,
    );
  }
}

export class UnauthorizedException extends HttpException {
  constructor(message = 'Unauthorized', code = 'UNAUTHORIZED') {
    super(
      {
        error: code,
        message,
      },
      HttpStatus.UNAUTHORIZED,
    );
  }
}

export class ForbiddenException extends HttpException {
  constructor(message = 'Forbidden', code = 'FORBIDDEN') {
    super(
      {
        error: code,
        message,
      },
      HttpStatus.FORBIDDEN,
    );
  }
}

export class NotFoundException extends HttpException {
  constructor(message = 'Resource not found', code = 'NOT_FOUND') {
    super(
      {
        error: code,
        message,
      },
      HttpStatus.NOT_FOUND,
    );
  }
}

export class ConflictException extends HttpException {
  constructor(message = 'Resource conflict', code = 'CONFLICT') {
    super(
      {
        error: code,
        message,
      },
      HttpStatus.CONFLICT,
    );
  }
}

export class TooManyRequestsException extends HttpException {
  constructor(message = 'Too many requests', retryAfter?: number) {
    super(
      {
        error: 'TOO_MANY_REQUESTS',
        message,
        retryAfter,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

export class ServiceUnavailableException extends HttpException {
  constructor(message = 'Service temporarily unavailable', code = 'SERVICE_UNAVAILABLE') {
    super(
      {
        error: code,
        message,
      },
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
}

// OAuth specific exceptions
export class OAuthException extends HttpException {
  constructor(
    error: string,
    errorDescription?: string,
    errorUri?: string,
    state?: string,
  ) {
    super(
      {
        error,
        error_description: errorDescription,
        error_uri: errorUri,
        state,
      },
      HttpStatus.BAD_REQUEST,
    );
  }
}

export class InvalidClientException extends OAuthException {
  constructor(description?: string) {
    super('invalid_client', description || 'Client authentication failed');
  }
}

export class InvalidGrantException extends OAuthException {
  constructor(description?: string) {
    super('invalid_grant', description || 'The provided authorization grant is invalid');
  }
}

export class InvalidRequestException extends OAuthException {
  constructor(description?: string) {
    super('invalid_request', description || 'The request is missing a required parameter');
  }
}

export class InvalidScopeException extends OAuthException {
  constructor(description?: string) {
    super('invalid_scope', description || 'The requested scope is invalid');
  }
}

export class UnsupportedGrantTypeException extends OAuthException {
  constructor(description?: string) {
    super('unsupported_grant_type', description || 'The authorization grant type is not supported');
  }
}

export class UnsupportedResponseTypeException extends OAuthException {
  constructor(description?: string) {
    super('unsupported_response_type', description || 'The authorization server does not support this response type');
  }
}

export class AccessDeniedException extends OAuthException {
  constructor(description?: string) {
    super('access_denied', description || 'The resource owner denied the request');
  }
}

export class ServerErrorException extends OAuthException {
  constructor(description?: string) {
    super('server_error', description || 'The authorization server encountered an unexpected condition');
  }
}

export class TemporarilyUnavailableException extends OAuthException {
  constructor(description?: string) {
    super('temporarily_unavailable', description || 'The service is temporarily overloaded or under maintenance');
  }
}

// Authentication specific exceptions
export class AccountLockedException extends UnauthorizedException {
  constructor(lockedUntil?: Date) {
    super(
      `Account is locked${lockedUntil ? ` until ${lockedUntil.toISOString()}` : ''}`,
      'ACCOUNT_LOCKED'
    );
  }
}

export class AccountSuspendedException extends UnauthorizedException {
  constructor() {
    super('Account has been suspended', 'ACCOUNT_SUSPENDED');
  }
}

export class EmailNotVerifiedException extends UnauthorizedException {
  constructor() {
    super('Email address has not been verified', 'EMAIL_NOT_VERIFIED');
  }
}

export class InvalidCredentialsException extends UnauthorizedException {
  constructor() {
    super('Invalid email or password', 'INVALID_CREDENTIALS');
  }
}

export class MfaRequiredException extends UnauthorizedException {
  constructor() {
    super('Multi-factor authentication required', 'MFA_REQUIRED');
  }
}

export class InvalidMfaCodeException extends UnauthorizedException {
  constructor() {
    super('Invalid MFA code', 'INVALID_MFA_CODE');
  }
}

export class ExpiredTokenException extends UnauthorizedException {
  constructor(tokenType = 'token') {
    super(`${tokenType} has expired`, 'EXPIRED_TOKEN');
  }
}

export class InvalidTokenException extends UnauthorizedException {
  constructor(tokenType = 'token') {
    super(`Invalid ${tokenType}`, 'INVALID_TOKEN');
  }
}

export class RevokedTokenException extends UnauthorizedException {
  constructor(tokenType = 'token') {
    super(`${tokenType} has been revoked`, 'REVOKED_TOKEN');
  }
}