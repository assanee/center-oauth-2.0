export const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/;

export function validateEmail(email: string): boolean {
  return EMAIL_REGEX.test(email);
}

export function validatePassword(password: string): {
  isValid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (password.length < PASSWORD_MIN_LENGTH) {
    errors.push(`Password must be at least ${PASSWORD_MIN_LENGTH} characters long`);
  }

  if (!/(?=.*[a-z])/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  }

  if (!/(?=.*[A-Z])/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  }

  if (!/(?=.*\d)/.test(password)) {
    errors.push('Password must contain at least one digit');
  }

  if (!/(?=.*[@$!%*?&])/.test(password)) {
    errors.push('Password must contain at least one special character (@$!%*?&)');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

export function validateClientId(clientId: string): boolean {
  return /^[a-zA-Z0-9_-]+$/.test(clientId) && clientId.length >= 3 && clientId.length <= 32;
}

export function validateRedirectUri(uri: string): boolean {
  try {
    const urlObj = new globalThis.URL(uri);
    return ['http:', 'https:', 'custom:'].includes(urlObj.protocol);
  } catch {
    return false;
  }
}

export function validateScope(scope: string): boolean {
  const validScopes = ['openid', 'profile', 'email', 'read', 'write', 'admin'];
  const scopes = scope.split(' ');
  return scopes.every(s => validScopes.includes(s));
}