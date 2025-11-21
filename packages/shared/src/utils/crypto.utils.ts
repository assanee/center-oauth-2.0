import { randomBytes, createHash, pbkdf2, timingSafeEqual } from 'crypto';

export function generateRandomString(length: number = 32): string {
  return randomBytes(length).toString('base64url');
}

export function generateCodeChallenge(codeVerifier: string): string {
  return createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
}

export function generateCodeVerifier(): string {
  return generateRandomString(32);
}

export function verifyCodeChallenge(
  codeVerifier: string,
  codeChallenge: string,
  method: string = 'S256'
): boolean {
  if (method === 'plain') {
    return timingSafeEqual(
      Buffer.from(codeVerifier),
      Buffer.from(codeChallenge)
    );
  }

  if (method === 'S256') {
    const computed = generateCodeChallenge(codeVerifier);
    return timingSafeEqual(
      Buffer.from(computed),
      Buffer.from(codeChallenge)
    );
  }

  return false;
}

export function generateClientSecret(): string {
  return generateRandomString(64);
}

export function generateAuthorizationCode(): string {
  return generateRandomString(32);
}

export function generateDeviceCode(): string {
  return generateRandomString(8).toLowerCase();
}

export function generateUserCode(): string {
  // Generate user-friendly code (8 chars, uppercase, no confusing chars)
  const chars = 'BCDFGHJKLMNPQRSTVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result.match(/.{1,4}/g)?.join('-') || result;
}

export function hashPassword(password: string, salt?: Buffer): Promise<{ hash: string; salt: string }> {
  return new Promise((resolve, reject) => {
    const passwordSalt = salt || randomBytes(32);
    pbkdf2(password, passwordSalt, 100000, 64, 'sha256', (err, derivedKey) => {
      if (err) {
        reject(err);
      } else {
        resolve({
          hash: derivedKey.toString('hex'),
          salt: passwordSalt.toString('hex')
        });
      }
    });
  });
}

export function verifyPassword(
  password: string,
  storedHash: string,
  salt: string
): Promise<boolean> {
  return new Promise((resolve, reject) => {
    pbkdf2(password, Buffer.from(salt, 'hex'), 100000, 64, 'sha256', (err, derivedKey) => {
      if (err) {
        reject(err);
      } else {
        const computedHash = derivedKey.toString('hex');
        const isValid = timingSafeEqual(
          Buffer.from(storedHash, 'hex'),
          Buffer.from(computedHash, 'hex')
        );
        resolve(isValid);
      }
    });
  });
}

export function generateJWTKeyPair(): { privateKey: string; publicKey: string } {
  // This should be moved to a separate key management service
  // For now, this is a placeholder
  const { generateKeyPairSync } = require('crypto');
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem'
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem'
    }
  });

  return { privateKey, publicKey };
}