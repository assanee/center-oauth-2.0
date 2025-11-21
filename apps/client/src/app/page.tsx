'use client';

import { useState, useEffect } from 'react';
import tokenManager from '../utils/tokenManager';
import { generateOAuthState } from '../utils/stateManager';
import MfaSetupModal from '../components/MfaSetupModal';
import MfaStatusCard from '../components/MfaStatusCard';
import SessionsCard from '../components/SessionsCard';

export default function HomePage() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [tokenStatus, setTokenStatus] = useState<string>('');
  const [showMfaSetup, setShowMfaSetup] = useState(false);
  const [mfaRefreshTrigger, setMfaRefreshTrigger] = useState(0);

  // Auto-refresh token periodically
  useEffect(() => {
    const checkTokenPeriodically = async () => {
      const accessToken = tokenManager.getAccessToken();
      if (accessToken && user) {
        const tokenInfo = tokenManager.getTokenInfo();

        if (tokenInfo.access_token?.expired) {
          setTokenStatus('🔄 Refreshing token...');
          const refreshed = await tokenManager.refreshAccessToken();

          if (refreshed) {
            setTokenStatus('✅ Token refreshed');
            setTimeout(() => setTokenStatus(''), 3000);
          } else {
            setTokenStatus('❌ Token refresh failed');
            setTimeout(() => {
              setTokenStatus('');
              handleLogout();
            }, 3000);
          }
        } else {
          const expiresAt = tokenInfo.access_token?.expires_at;
          if (expiresAt) {
            const remainingTime = new Date(expiresAt).getTime() - Date.now();
            const remainingMinutes = Math.floor(remainingTime / (1000 * 60));
            setTokenStatus(`⏱️ Token expires in ${remainingMinutes}m`);
          }
        }
      }
    };

    // Check token every 30 seconds if user is logged in
    const interval = setInterval(() => {
      if (user) {
        checkTokenPeriodically();
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [user]);

  useEffect(() => {
    const initializeAuth = async () => {
      // Check if we have user data in localStorage
      const userData = localStorage.getItem('user');
      const accessToken = tokenManager.getAccessToken();

      if (userData && accessToken) {
        setUser(JSON.parse(userData));

        // Check if token is expired and try to refresh
        if (tokenManager.isTokenExpired(accessToken)) {
          console.log('Token expired, attempting refresh...');
          const refreshed = await tokenManager.refreshAccessToken();

          if (!refreshed) {
            console.log('Token refresh failed, clearing auth data');
            handleLogout();
          }
        }
      }
    };

    initializeAuth();
  }, []);

  const handleLogin = async () => {
    setLoading(true);

    try {
      // Generate PKCE code challenge
      const codeVerifier = generateCodeVerifier();
      const codeChallenge = await generateCodeChallenge(codeVerifier);

      // Store code verifier for later use
      localStorage.setItem('code_verifier', codeVerifier);

      // Generate state with return URL and metadata
      const currentUrl = window.location.pathname + window.location.search;
      const state = generateOAuthState({
        returnUrl: currentUrl,
        metadata: {
          source: 'client_app',
          loginTime: new Date().toISOString(),
        },
      });

      // OAuth 2.0 Authorization Code Flow with PKCE
      const authUrl = new URL(`${process.env.OAUTH_SERVER_URL}/oauth/authorize`);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('client_id', process.env.CLIENT_ID!);
      authUrl.searchParams.set('redirect_uri', process.env.REDIRECT_URI!);
      authUrl.searchParams.set('scope', 'openid profile email');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('code_challenge', codeChallenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');

      // Redirect to OAuth server
      window.location.href = authUrl.toString();
    } catch (error) {
      console.error('Login error:', error);
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      // Get refresh token before clearing
      const refreshToken = tokenManager.getRefreshToken();

      if (refreshToken) {
        // Call logout API to invalidate session
        await fetch(`${process.env.API_BASE_URL}/auth/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ refreshToken }),
        });
      }
    } catch (error) {
      console.error('Logout API error:', error);
      // Continue with local cleanup even if API fails
    } finally {
      // Clear local storage and state
      tokenManager.clearTokens();
      localStorage.removeItem('user');
      setUser(null);
    }
  };

  const testAPI = async (endpoint: string, method: string = 'GET', body?: any) => {
    try {
      const options: RequestInit = {
        method,
      };

      if (body && method !== 'GET') {
        options.body = JSON.stringify(body);
      }

      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}${endpoint}`, options);
      const data = await response.json();

      if (response.ok) {
        alert(`✅ ${method} ${endpoint} Success:\n${JSON.stringify(data, null, 2)}`);
      } else {
        alert(`❌ ${method} ${endpoint} Failed (${response.status}):\n${JSON.stringify(data, null, 2)}`);
      }
    } catch (error) {
      if (error instanceof Error && error.message === 'Authentication failed') {
        alert('🔒 Authentication failed. Please login again.');
        handleLogout();
      } else if (error instanceof Error && error.message === 'No valid access token available') {
        alert('🔑 Please login first');
      } else {
        alert(`💥 ${method} ${endpoint} Error: ${error}`);
      }
    }
  };

  // Specific API test functions
  const testUserProfile = () => testAPI('/auth/profile');
  const testUserInfo = () => testAPI('/oauth/userinfo');
  const testHealthCheck = () => testAPI('/health');
  const testOpenIDConfig = () => testAPI('/.well-known/openid-configuration');
  const testJWKS = () => testAPI('/oauth/.well-known/jwks.json');

  const testTokenIntrospection = async () => {
    const accessToken = tokenManager.getAccessToken();
    if (!accessToken) {
      alert('Please login first');
      return;
    }
    testAPI('/oauth/introspect', 'POST', { token: accessToken });
  };

  const testMfaMethods = () => testAPI('/auth/mfa/methods');
  const testLinkedAccounts = () => testAPI('/auth/accounts');

  const testSetupTOTP = async () => {
    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/setup-totp`, {
        method: 'POST'
      });

      if (response.ok) {
        const data = await response.json();

        // Show setup information
        const setupInfo = `📱 TOTP Setup Information:

🔑 Secret: ${data.secret}

📋 Steps to setup:
1. Open your authenticator app (Google Authenticator, Authy, etc.)
2. Add a new account
3. Enter the secret above manually OR scan QR code
4. Enter the 6-digit code from your app to enable TOTP

💡 Tip: Go to Security Settings for full setup with QR code!`;

        alert(setupInfo);

        // Ask for TOTP code to enable
        const totpCode = prompt('Enter the 6-digit TOTP code from your authenticator app to enable:');
        if (totpCode && totpCode.length === 6) {
          await testEnableTOTP(totpCode);
        }
      } else {
        const error = await response.json();
        alert(`❌ Failed to setup TOTP: ${error.message || 'Unknown error'}`);
      }
    } catch (error) {
      alert(`💥 Error setting up TOTP: ${error}`);
    }
  };

  const testEnableTOTP = async (code: string) => {
    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/enable-totp`, {
        method: 'POST',
        body: JSON.stringify({ token: code }),
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        alert('✅ TOTP enabled successfully!');

        // Generate backup codes
        const backupResponse = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/generate-backup-codes`, {
          method: 'POST'
        });

        if (backupResponse.ok) {
          const backupData = await backupResponse.json();
          alert(`🔑 Backup codes generated:\n\n${backupData.backup_codes.join('\n')}\n\n⚠️ IMPORTANT: Save these codes in a safe place! You can use them if you lose access to your authenticator app.`);
        }
      } else {
        const error = await response.json();
        alert(`❌ Failed to enable TOTP: ${error.message || 'Invalid code'}`);
      }
    } catch (error) {
      alert(`💥 Error enabling TOTP: ${error}`);
    }
  };

  const testVerifyTOTP = async () => {
    const totpCode = prompt('Enter your 6-digit TOTP code to verify:');
    if (!totpCode || totpCode.length !== 6) {
      alert('Please enter a valid 6-digit code');
      return;
    }

    testAPI('/auth/mfa/verify-totp', 'POST', { token: totpCode });
  };

  const testDisableTOTP = () => testAPI('/auth/mfa/disable-totp', 'POST');
  const testGenerateBackupCodes = () => testAPI('/auth/mfa/generate-backup-codes', 'POST');

  // Advanced test functions
  const testCreateOAuthClient = () => {
    const clientData = {
      name: 'Test Client App',
      description: 'A test OAuth client created from the frontend',
      clientType: 'public',
      grantTypes: ['authorization_code', 'refresh_token'],
      redirectUris: ['http://localhost:4000/auth/callback'],
      allowedScopes: ['openid', 'profile', 'email'],
      defaultScopes: ['openid', 'profile']
    };
    testAPI('/oauth/clients', 'POST', clientData);
  };

  const testRefreshToken = async () => {
    const refreshToken = tokenManager.getRefreshToken();
    if (!refreshToken) {
      alert('No refresh token found');
      return;
    }

    try {
      const success = await tokenManager.refreshAccessToken();
      if (success) {
        const tokenInfo = tokenManager.getTokenInfo();
        alert('✅ Token refreshed successfully!\n' + JSON.stringify(tokenInfo, null, 2));
      } else {
        alert('❌ Token refresh failed');
      }
    } catch (error) {
      alert('💥 Token refresh error: ' + error);
    }
  };

  const testRevokeToken = () => {
    const accessToken = tokenManager.getAccessToken();
    if (!accessToken) {
      alert('Please login first');
      return;
    }
    testAPI('/oauth/revoke', 'POST', {
      token: accessToken,
      token_type_hint: 'access_token',
      client_id: process.env.CLIENT_ID,
      client_secret: process.env.CLIENT_SECRET
    });
  };

  const showTokenInfo = () => {
    const tokenInfo = tokenManager.getTokenInfo();
    const userData = localStorage.getItem('user');

    const info = {
      ...tokenInfo,
      user_data: userData ? JSON.parse(userData) : 'None',
    };

    alert('🔍 Token Information:\n' + JSON.stringify(info, null, 2));
  };

  const clearAllData = () => {
    tokenManager.clearTokens();
    localStorage.removeItem('code_verifier');
    setUser(null);
    alert('🧹 All stored data cleared!');
  };

  const simulateTokenExpiration = async () => {
    const accessToken = tokenManager.getAccessToken();
    if (!accessToken) {
      alert('Please login first');
      return;
    }

    // Get current token info
    const tokenInfo = tokenManager.getTokenInfo();

    alert(`📊 Current Token Status:

🔐 Access Token:
- Expires at: ${tokenInfo.access_token?.expires_at}
- Is expired: ${tokenInfo.access_token?.expired}
- Length: ${tokenInfo.access_token?.length}

🔄 Refresh Token:
- Expires at: ${tokenInfo.refresh_token?.expires_at || 'Unknown'}
- Length: ${tokenInfo.refresh_token?.length || 'N/A'}

⏱️ Next steps:
1. Access token expiry = Automatic refresh
2. If refresh succeeds = Continue using app
3. If refresh fails = Auto logout

💡 Tip: กดปุ่ม "Show Token Info" เพื่อดูข้อมูลล่าสุด`);
  };

  const testTokenRefreshFlow = async () => {
    const refreshToken = tokenManager.getRefreshToken();
    if (!refreshToken) {
      alert('No refresh token available');
      return;
    }

    alert(`🔄 Testing Token Refresh Flow:

📋 Scenario: Access token หมดอายุ แต่ refresh token ยังใช้ได้

⚡ Process:
1. Client ตรวจพบ access token หมดอายุ
2. ใช้ refresh token เพื่อขอ access token ใหม่
3. Server validate refresh token
4. ออก access token ใหม่ (และ refresh token ใหม่ถ้าจำเป็น)
5. Client อัปเดต tokens และใช้งานต่อได้

🚀 กำลังทดสอบ...`);

    try {
      const success = await tokenManager.refreshAccessToken();
      const newTokenInfo = tokenManager.getTokenInfo();

      if (success) {
        alert(`✅ Token Refresh สำเร็จ!

🆕 New Token Info:
- New access token expires: ${newTokenInfo.access_token?.expires_at}
- Token length: ${newTokenInfo.access_token?.length}
- Status: Active and ready to use

✨ ผลลัพธ์: App สามารถใช้งานต่อได้โดยไม่ต้องให้ user login ใหม่!`);
      } else {
        alert(`❌ Token Refresh ล้มเหลว!

🔍 สาเหตุที่เป็นไปได้:
1. Refresh token หมดอายุแล้ว
2. Refresh token ถูก revoke
3. Server มีปัญหา
4. Network error

🔒 ระบบจะทำการ logout อัตโนมัติ`);
      }
    } catch (error) {
      alert(`💥 Error during token refresh: ${error}`);
    }
  };

  return (
    <div className="space-y-8">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-gray-900 mb-4">
          OAuth 2.0 Client Test Application
        </h1>
        <p className="text-lg text-gray-600">
          This application demonstrates OAuth 2.0 Authorization Code Flow with PKCE
        </p>
      </div>

      <div className="bg-white shadow rounded-lg p-6">
        <h2 className="text-xl font-semibold mb-4">Authentication Status</h2>

        {user ? (
          <div className="space-y-4">
            <div className="bg-green-50 border border-green-200 rounded-md p-4">
              <div className="flex">
                <div className="flex-shrink-0">
                  <svg className="h-5 w-5 text-green-400" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="ml-3">
                  <h3 className="text-sm font-medium text-green-800">
                    Successfully authenticated!
                  </h3>
                  <div className="mt-2 text-sm text-green-700">
                    <p>Logged in as: <strong>{(user as any)?.email}</strong></p>
                    {tokenStatus && (
                      <p className="mt-1 text-xs">{tokenStatus}</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex space-x-4">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn btn-secondary cursor-pointer"
                >
                  Logout
                </button>
              </div>

              {/* MFA Status Card */}
              <MfaStatusCard
                onSetupClick={() => setShowMfaSetup(true)}
                refreshTrigger={mfaRefreshTrigger}
              />

              {/* Sessions Card */}
              <SessionsCard />

              {/* Security Management Section */}
              <div className="bg-green-50 rounded-lg p-4">
                <h3 className="text-lg font-medium text-green-900 mb-3">🔐 Security Management</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
                  <button
                    onClick={() => window.open('/security', '_blank')}
                    className="btn btn-green text-sm py-2"
                  >
                    🛡️ Security Settings
                  </button>
                  <button
                    onClick={testMfaMethods}
                    className="btn btn-outline border-green-600 text-green-600 hover:bg-green-50 text-sm py-2"
                  >
                    📱 View MFA Methods
                  </button>
                  <button
                    onClick={() => testAPI('/auth/sessions')}
                    className="btn btn-outline border-green-600 text-green-600 hover:bg-green-50 text-sm py-2"
                  >
                    💻 Active Sessions
                  </button>
                </div>

                {/* TOTP Management */}
                <div className="border-t border-green-200 pt-3">
                  <p className="text-sm text-green-700 mb-3">🔑 TOTP Authentication Testing:</p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <button
                      onClick={testSetupTOTP}
                      className="btn btn-outline border-green-600 text-green-600 hover:bg-green-50 text-xs py-1"
                    >
                      🎨 Setup TOTP
                    </button>
                    <button
                      onClick={testVerifyTOTP}
                      className="btn btn-outline border-green-600 text-green-600 hover:bg-green-50 text-xs py-1"
                    >
                      ✅ Verify TOTP
                    </button>
                    <button
                      onClick={testDisableTOTP}
                      className="btn btn-outline border-red-600 text-red-600 hover:bg-red-50 text-xs py-1"
                    >
                      ❌ Disable TOTP
                    </button>
                    <button
                      onClick={testGenerateBackupCodes}
                      className="btn btn-outline border-blue-600 text-blue-600 hover:bg-blue-50 text-xs py-1"
                    >
                      🔑 Backup Codes
                    </button>
                  </div>
                </div>
              </div>

              {/* API Testing Section */}
              <div className="bg-gray-50 rounded-lg p-4">
                <h3 className="text-lg font-medium text-gray-900 mb-3">API Testing</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <button
                    onClick={testUserProfile}
                    className="btn btn-outline text-sm py-2"
                  >
                    User Profile
                  </button>
                  <button
                    onClick={testUserInfo}
                    className="btn btn-outline text-sm py-2"
                  >
                    OAuth UserInfo
                  </button>
                  <button
                    onClick={testHealthCheck}
                    className="btn btn-outline text-sm py-2"
                  >
                    Health Check
                  </button>
                  <button
                    onClick={testLinkedAccounts}
                    className="btn btn-outline text-sm py-2"
                  >
                    Linked Accounts
                  </button>
                  <button
                    onClick={testTokenIntrospection}
                    className="btn btn-outline text-sm py-2"
                  >
                    Token Introspect
                  </button>
                  <button
                    onClick={testOpenIDConfig}
                    className="btn btn-outline text-sm py-2"
                  >
                    OpenID Config
                  </button>
                  <button
                    onClick={testJWKS}
                    className="btn btn-outline text-sm py-2"
                  >
                    JWKS Keys
                  </button>
                </div>
              </div>

              {/* Advanced OAuth Testing */}
              <div className="bg-blue-50 rounded-lg p-4">
                <h3 className="text-lg font-medium text-blue-900 mb-3">OAuth Advanced Testing</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <button
                    onClick={testRefreshToken}
                    className="btn btn-blue text-sm py-2"
                  >
                    🔄 Refresh Token
                  </button>
                  <button
                    onClick={testCreateOAuthClient}
                    className="btn btn-blue text-sm py-2"
                  >
                    ➕ Create OAuth Client
                  </button>
                  <button
                    onClick={testRevokeToken}
                    className="btn btn-red text-sm py-2"
                  >
                    🚫 Revoke Token
                  </button>
                </div>
              </div>

              {/* Debug & Token Management */}
              <div className="bg-purple-50 rounded-lg p-4">
                <h3 className="text-lg font-medium text-purple-900 mb-3">Debug & Token Management</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <button
                    onClick={showTokenInfo}
                    className="btn btn-outline text-sm py-2 border-purple-600 text-purple-600 hover:bg-purple-50"
                  >
                    🔍 Show Token Info
                  </button>
                  <button
                    onClick={clearAllData}
                    className="btn btn-red text-sm py-2"
                  >
                    🗑️ Clear All Data
                  </button>
                </div>
              </div>

              {/* Token Expiration Testing */}
              <div className="bg-yellow-50 rounded-lg p-4">
                <h3 className="text-lg font-medium text-yellow-900 mb-3">🧪 Token Expiration Testing</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <button
                    onClick={simulateTokenExpiration}
                    className="btn btn-outline text-sm py-2 border-yellow-600 text-yellow-600 hover:bg-yellow-50"
                  >
                    📊 Check Token Status
                  </button>
                  <button
                    onClick={testTokenRefreshFlow}
                    className="btn btn-outline text-sm py-2 border-yellow-600 text-yellow-600 hover:bg-yellow-50"
                  >
                    🔄 Test Refresh Flow
                  </button>
                </div>
                <div className="mt-3 text-xs text-yellow-700">
                  <p>💡 <strong>Access Token:</strong> อายุ 1 ชั่วโมง | <strong>Refresh Token:</strong> อายุ 30 วัน</p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4">
              <div className="flex">
                <div className="flex-shrink-0">
                  <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="ml-3">
                  <h3 className="text-sm font-medium text-yellow-800">
                    Not authenticated
                  </h3>
                  <div className="mt-2 text-sm text-yellow-700">
                    <p>Please login to test the OAuth 2.0 flow.</p>
                  </div>
                </div>
              </div>
            </div>

            <button
              onClick={handleLogin}
              disabled={loading}
              className="btn btn-primary cursor-pointer"
            >
              {loading ? 'Redirecting...' : 'Login with OAuth'}
            </button>
          </div>
        )}
      </div>

      <div className="bg-white shadow rounded-lg p-6">
        <h2 className="text-xl font-semibold mb-4">OAuth Flow Information</h2>
        <div className="space-y-4 text-sm text-gray-600">
          <div>
            <strong>OAuth Server:</strong> {process.env.OAUTH_SERVER_URL}
          </div>
          <div>
            <strong>API Server:</strong> {process.env.API_BASE_URL}
          </div>
          <div>
            <strong>Client ID:</strong> {process.env.CLIENT_ID}
          </div>
          <div>
            <strong>Redirect URI:</strong> {process.env.REDIRECT_URI}
          </div>
          <div>
            <strong>Flow Type:</strong> Authorization Code with PKCE
          </div>
          <div>
            <strong>Scopes:</strong> openid profile email
          </div>
        </div>
      </div>

      {/* MFA Setup Modal */}
      <MfaSetupModal
        isOpen={showMfaSetup}
        onClose={() => setShowMfaSetup(false)}
        onSuccess={() => {
          setMfaRefreshTrigger(prev => prev + 1);
        }}
      />
    </div>
  );
}

// PKCE helper functions
function generateCodeVerifier(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return btoa(String.fromCharCode.apply(null, Array.from(array)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const digestArray = new Uint8Array(digest);
  return btoa(String.fromCharCode.apply(null, Array.from(digestArray)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

// Note: generateState is now handled by StateManager utility