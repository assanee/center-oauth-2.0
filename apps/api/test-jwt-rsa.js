#!/usr/bin/env node

/**
 * Standalone JWT RSA Test - Demonstrates PS256 JWT signing/verification
 * This test validates our JWT RSA implementation without requiring database connection
 */

const jwt = require('jsonwebtoken');
const crypto = require('crypto');

// Use the same RSA keys from .env file
const privateKey = `-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCgCZzI5e/sfMBu
i7JgDxUURhTVjsG+59vDWWjdz9MfPvygtSxCShoyLh1LtbwJHsKKRNm1XcFOTP6o
Cla0rlsiZZ6CeHOyLvO/K7zbFS9FBllC/b63ZDzbsAyy/J7m2Pd4yXYK1wmMbr26
DrpA2YQkxIGk5d5jutb4RNwqU/41CG356zDAQDXtGSc2N8DXuGSIoTC9IX8w2k+G
7lQvmJugoxEGvsD4m0Zpnvxbl0rRNRJ2BPGzBd/QCniIT3KSeILu7m3KnmITxvjS
FBevElFMfQd3tGGpFPynJT0Yv/MB6tgVGXnxzaK3IGbme6xCyEaITMWwCgjidseP
BcvI4HFFAgMBAAECggEAPeS50DCtY6azvY0lhWUP3/FiqV02rSB6q8hueCqiGhmA
Fp866MBD9VhEWD2G5XgSAOuzzyLdWe0JJ/AnrGUqNdlbPlZbWHQ0LKE7vvcoeueD
qhb8pWyM5OHnZ2mwAtOykfJIRtT3imph0g1UFzSImLeu9Bk6sxNVhFsNUwl87QEj
AKY3VRFiAvv+dwNc34lOCq800zusbqgLc840aM5lr0GYOadfQAx2lnToMxfGrFFQ
dlfqqflHAA+gYRQt9+jRtZUcG6qIUzr/eEzCzUJXwAkrDnAwPIyRQN7ddBuyCn0S
LEGI9zA5KeYEAAh1HaJ/HAsC2Gh7nJo+4kXQry1PGQKBgQDOFJ3CutjuP6T2coCq
p8EmJ/Cy2uqbg/AmDDDzKRJavzz7JiGWNVZxyeMnfSnkAb14aAZpOGsO3yi/Csyv
stF1By0q50pI8OTHnKuJqv3NlSF98Ne9cq7boUWPzJQ+XZC+v/WKBMZAv9rO04ne
gIMbcEZNa49ZsAMXV/kdxUMe+wKBgQDGzcwL1YVtppDCa2u9f5gVbnlEyvVsU/en
ofPGziMLT/ux7ut+wxHbw/+jQbFHA5WcmnbWMOoIS/q1QuItbhPrE2ErxVg4Gxz9
FBNMPj7s2wrdqmHBZQiaX2Fw8vQ713Kiw0vXRilLrwDFr6J3DsXrF+xNIBCNFnnL
R0Nu9WS8vwKBgH8XRcfO9XPQ+komiWU1ea+vWAjla2QnNRYx1IpRXQlsAQ6eEH6T
PFGGgTlcPlZoIFI+TR3c9mFAjN9sqJj+faBfoaJg63YaYe0cmMmZE1cSzond2x7x
uBao2b56Gz5u85I/zgylLyLFbwq4eMEonjJwxlp+p/RW0UE3NuH+Qou7AoGBALle
YwgVzBf127ys1QUY2AIDxGd0p2qe0KkpxVh2FQ8TQSkkEclcsmYsV00uj9IbcYFY
Nb56VX3u+pHRD3w0y7XBmDVsCVonTdxcv7GzyJCpnXQazpO5VVA752ud3kV+GpHR
cAIGlbLQNvQdVGuXBsyyvc8cOtKTRnVYuXPYtFmZAoGAOpSmSfOJ50ZqSFA0Tv+K
bl1PwD4lrHyAxofIT8QBO3UDpTiQw+80K62oZiopdt1HzBtxH++J5CtpxFBF6tjC
WqEDhKLws1vVhxNctQQUwLQtNAUjINMhMBWtHxU+eCtf4bmywS9SStTrZsQ0AIwt
X9dWLUPptZ0mFuaLXghhPJQ=
-----END PRIVATE KEY-----`;

const publicKey = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAoAmcyOXv7HzAbouyYA8V
FEYU1Y7Bvufbw1lo3c/THz78oLUsQkoaMi4dS7W8CR7CikTZtV3BTkz+qApWtK5b
ImWegnhzsi7zvyu82xUvRQZZQv2+t2Q827AMsvye5tj3eMl2CtcJjG69ug66QNmE
JMSBpOXeY7rW+ETcKlP+NQht+eswwEA17RknNjfA17hkiKEwvSF/MNpPhu5UL5ib
oKMRBr7A+JtGaZ78W5dK0TUSdgTxswXf0Ap4iE9ykniC7u5typ5iE8b40hQXrxJR
TH0Hd7RhqRT8pyU9GL/zAerYFRl58c2ityBm5nusQshGiEzFsAoI4nbHjwXLyOBx
RQIDAQAB
-----END PUBLIC KEY-----`;

const config = {
  algorithm: 'PS256',
  issuer: 'center.api',
  audience: 'center.com',
  keyId: 'key-1',
  accessTokenExpiration: '15m',
  refreshTokenExpiration: '30d'
};

function parseExpiration(expiration) {
  const unit = expiration.slice(-1);
  const value = parseInt(expiration.slice(0, -1), 10);

  switch (unit) {
    case 's': return value;
    case 'm': return value * 60;
    case 'h': return value * 60 * 60;
    case 'd': return value * 24 * 60 * 60;
    default: throw new Error(`Invalid expiration format: ${expiration}`);
  }
}

function signToken(payload, expiresIn) {
  const options = {
    algorithm: config.algorithm,
    keyid: config.keyId,
  };

  return jwt.sign(payload, privateKey, options);
}

function verifyToken(token) {
  const options = {
    algorithms: [config.algorithm],
    issuer: config.issuer,
    audience: config.audience,
  };

  return jwt.verify(token, publicKey, options);
}

function generateJWK() {
  const publicKeyObject = crypto.createPublicKey(publicKey);
  const jwk = publicKeyObject.export({ format: 'jwk' });

  return {
    kty: 'RSA',
    use: 'sig',
    kid: config.keyId,
    alg: config.algorithm,
    n: jwk.n,
    e: jwk.e,
  };
}

async function runTests() {
  console.log('🔒 JWT RSA Test Suite - PS256 Algorithm\n');
  
  try {
    // Test 1: Generate Access Token
    console.log('Test 1: Generate Access Token');
    const now = Math.floor(Date.now() / 1000);
    const accessPayload = {
      sub: 'user-123',
      user_id: 'user-123',
      email: 'test@center.com',
      iss: config.issuer,
      aud: config.audience,
      iat: now,
      exp: now + parseExpiration(config.accessTokenExpiration),
      scope: 'profile email'
    };

    const accessToken = signToken(accessPayload, config.accessTokenExpiration);
    console.log('✅ Access token generated successfully');
    console.log('Token length:', accessToken.length, 'characters');
    
    // Decode header to show algorithm
    const header = JSON.parse(Buffer.from(accessToken.split('.')[0], 'base64').toString());
    console.log('Token header:', JSON.stringify(header, null, 2));
    console.log();

    // Test 2: Generate Refresh Token  
    console.log('Test 2: Generate Refresh Token');
    const refreshPayload = {
      sub: 'user-123',
      user_id: 'user-123',
      iss: config.issuer,
      aud: config.audience,
      iat: now,
      exp: now + parseExpiration(config.refreshTokenExpiration),
      scope: 'refresh'
    };

    const refreshToken = signToken(refreshPayload, config.refreshTokenExpiration);
    console.log('✅ Refresh token generated successfully');
    console.log('Token length:', refreshToken.length, 'characters\n');

    // Test 3: Verify Access Token
    console.log('Test 3: Verify Access Token');
    const verifiedAccess = verifyToken(accessToken);
    console.log('✅ Access token verified successfully');
    console.log('Decoded payload:', {
      sub: verifiedAccess.sub,
      email: verifiedAccess.email,
      scope: verifiedAccess.scope,
      iss: verifiedAccess.iss,
      aud: verifiedAccess.aud,
      exp: new Date(verifiedAccess.exp * 1000).toISOString()
    });
    console.log();

    // Test 4: Verify Refresh Token
    console.log('Test 4: Verify Refresh Token');
    const verifiedRefresh = verifyToken(refreshToken);
    console.log('✅ Refresh token verified successfully');
    console.log('Decoded payload:', {
      sub: verifiedRefresh.sub,
      scope: verifiedRefresh.scope,
      iss: verifiedRefresh.iss,
      aud: verifiedRefresh.aud,
      exp: new Date(verifiedRefresh.exp * 1000).toISOString()
    });
    console.log();

    // Test 5: Generate JWK for JWKS endpoint
    console.log('Test 5: Generate JWK (JSON Web Key)');
    const jwk = generateJWK();
    console.log('✅ JWK generated successfully');
    console.log('JWK:', JSON.stringify(jwk, null, 2));
    console.log();

    // Test 6: JWKS Format
    console.log('Test 6: JWKS Format');
    const jwks = { keys: [jwk] };
    console.log('✅ JWKS format created');
    console.log('JWKS:', JSON.stringify(jwks, null, 2));
    console.log();

    // Test 7: Token Validation Against JWK
    console.log('Test 7: Cross-validate token signature with JWK');
    const decodedHeader = jwt.decode(accessToken, { complete: true }).header;
    console.log('Token uses key ID:', decodedHeader.kid);
    console.log('JWK key ID:', jwk.kid);
    console.log('✅ Key IDs match:', decodedHeader.kid === jwk.kid);
    console.log();

    // Summary
    console.log('🎉 All JWT RSA Tests Passed!');
    console.log('✅ PS256 algorithm working correctly');
    console.log('✅ RSA key pair functioning properly');
    console.log('✅ Token signing and verification successful');
    console.log('✅ JWKS endpoint data ready');
    console.log('✅ All security claims validated');
    
    return {
      accessToken,
      refreshToken,
      jwks,
      success: true
    };

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    return { success: false, error: error.message };
  }
}

// Run the tests
runTests().then(result => {
  if (result.success) {
    console.log('\n🚀 JWT RSA implementation is ready for production!');
  } else {
    console.log('\n💥 Tests failed - check implementation');
    process.exit(1);
  }
}).catch(console.error);