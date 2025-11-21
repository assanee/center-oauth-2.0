'use client';

import { useState, useEffect } from 'react';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface DecodedToken {
  user_id?: string;
  sub?: string;
  email?: string;
  scope?: string;
  session_id?: string;
  iat?: number;
  exp?: number;
}

interface UserInfo {
  sub: string;
  email?: string;
  name?: string;
  email_verified?: boolean;
}

export default function TestRefreshPage() {
  const [accessToken, setAccessToken] = useState<string>('');
  const [refreshToken, setRefreshToken] = useState<string>('');
  const [decodedAccess, setDecodedAccess] = useState<DecodedToken | null>(null);
  const [decodedRefresh, setDecodedRefresh] = useState<DecodedToken | null>(null);
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshStatus, setRefreshStatus] = useState<string>('');
  const [autoUpdate, setAutoUpdate] = useState(true);

  // Load tokens from localStorage on mount
  useEffect(() => {
    loadTokensFromStorage();
  }, []);

  // Auto-update every 5 seconds
  useEffect(() => {
    if (!autoUpdate) return;

    const interval = setInterval(() => {
      loadTokensFromStorage();
    }, 5000);

    return () => clearInterval(interval);
  }, [autoUpdate]);

  const loadTokensFromStorage = () => {
    const access = localStorage.getItem('access_token') || '';
    const refresh = localStorage.getItem('refresh_token') || '';

    setAccessToken(access);
    setRefreshToken(refresh);

    if (access) {
      setDecodedAccess(decodeJWT(access));
    }
    if (refresh) {
      setDecodedRefresh(decodeJWT(refresh));
    }
  };

  const decodeJWT = (token: string): DecodedToken | null => {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;

      const payload = JSON.parse(atob(parts[1]));
      return payload;
    } catch (error) {
      return null;
    }
  };

  const formatTimestamp = (timestamp: number): string => {
    const date = new Date(timestamp * 1000);
    return date.toLocaleString('th-TH', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const getTimeRemaining = (exp: number): string => {
    const now = Math.floor(Date.now() / 1000);
    const remaining = exp - now;

    if (remaining <= 0) return 'Expired';

    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;

    return `${minutes}m ${seconds}s`;
  };

  const getTokenAge = (iat: number): string => {
    const now = Math.floor(Date.now() / 1000);
    const age = now - iat;

    const minutes = Math.floor(age / 60);
    const seconds = age % 60;

    return `${minutes}m ${seconds}s`;
  };

  const fetchUserInfo = async () => {
    if (!accessToken) {
      setError('No access token available');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE_URL}/oauth/userinfo`, {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to fetch user info');
      }

      const data = await response.json();
      setUserInfo(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const testRefreshToken = async () => {
    if (!refreshToken) {
      setError('No refresh token available');
      return;
    }

    setLoading(true);
    setError(null);
    setRefreshStatus('🔄 Refreshing...');

    try {
      console.log('📋 Refresh token payload:', decodedRefresh);
      console.log('   Session ID:', decodedRefresh?.session_id);

      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          refreshToken: refreshToken,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Token refresh failed');
      }

      const data = await response.json();

      // Update localStorage with new tokens
      localStorage.setItem('access_token', data.tokens.accessToken);
      localStorage.setItem('refresh_token', data.tokens.refreshToken);

      // Reload tokens
      loadTokensFromStorage();

      setRefreshStatus('✅ Refresh successful! New tokens saved.');

      // Auto-clear status after 3 seconds
      setTimeout(() => setRefreshStatus(''), 3000);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'An error occurred';
      setError(errorMsg);
      setRefreshStatus(`❌ Refresh failed: ${errorMsg}`);
    } finally {
      setLoading(false);
    }
  };

  const clearTokens = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('skip_auth_check_until');
    setAccessToken('');
    setRefreshToken('');
    setDecodedAccess(null);
    setDecodedRefresh(null);
    setUserInfo(null);
    setError(null);
    setRefreshStatus('');
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            🔐 Refresh Token Test
          </h1>
          <p className="text-gray-600">
            Test refresh token flow after Google OAuth login
          </p>
        </div>

        {/* Auto-update toggle */}
        <div className="bg-white rounded-lg shadow-md p-4 mb-6">
          <label className="flex items-center justify-center space-x-3 cursor-pointer">
            <input
              type="checkbox"
              checked={autoUpdate}
              onChange={(e) => setAutoUpdate(e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
            />
            <span className="text-sm font-medium text-gray-700">
              Auto-update every 5 seconds
            </span>
          </label>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-md p-4 mb-6">
            <div className="flex">
              <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div className="ml-3">
                <p className="text-sm text-red-800">{error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Refresh Status */}
        {refreshStatus && (
          <div className="bg-blue-50 border border-blue-200 rounded-md p-4 mb-6">
            <p className="text-sm text-blue-800">{refreshStatus}</p>
          </div>
        )}

        {/* Main Content */}
        {!accessToken ? (
          <div className="bg-white rounded-lg shadow-md p-8 text-center">
            <svg className="w-16 h-16 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            <h2 className="text-xl font-semibold text-gray-900 mb-2">
              No tokens found
            </h2>
            <p className="text-gray-600 mb-6">
              Please login with Google OAuth first
            </p>
            <a
              href={`${API_BASE_URL}/auth/google`}
              className="inline-flex items-center px-6 py-3 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
                <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Login with Google
            </a>
          </div>
        ) : (
          <div className="grid lg:grid-cols-2 gap-6">
            {/* Access Token Card */}
            <div className="bg-white rounded-lg shadow-md p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-gray-900">
                  🎫 Access Token
                </h2>
                {decodedAccess?.exp && (
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                    Math.floor(Date.now() / 1000) < decodedAccess.exp
                      ? 'bg-green-100 text-green-800'
                      : 'bg-red-100 text-red-800'
                  }`}>
                    {Math.floor(Date.now() / 1000) < decodedAccess.exp ? '✓ Valid' : '✗ Expired'}
                  </span>
                )}
              </div>

              {decodedAccess && (
                <div className="space-y-3 mb-4">
                  <div className="bg-gray-50 rounded p-3">
                    <div className="text-xs font-medium text-gray-500 mb-1">User ID</div>
                    <div className="text-sm font-mono text-gray-900 break-all">
                      {decodedAccess.user_id || decodedAccess.sub}
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded p-3">
                    <div className="text-xs font-medium text-gray-500 mb-1">Email</div>
                    <div className="text-sm text-gray-900">
                      {decodedAccess.email || 'N/A'}
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded p-3">
                    <div className="text-xs font-medium text-gray-500 mb-1">Session ID</div>
                    <div className="text-sm font-mono text-gray-900 break-all">
                      {decodedAccess.session_id || 'N/A'}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-gray-50 rounded p-3">
                      <div className="text-xs font-medium text-gray-500 mb-1">Issued At</div>
                      <div className="text-xs text-gray-900">
                        {decodedAccess.iat ? formatTimestamp(decodedAccess.iat) : 'N/A'}
                      </div>
                      {decodedAccess.iat && (
                        <div className="text-xs text-blue-600 mt-1">
                          Age: {getTokenAge(decodedAccess.iat)}
                        </div>
                      )}
                    </div>

                    <div className="bg-gray-50 rounded p-3">
                      <div className="text-xs font-medium text-gray-500 mb-1">Expires At</div>
                      <div className="text-xs text-gray-900">
                        {decodedAccess.exp ? formatTimestamp(decodedAccess.exp) : 'N/A'}
                      </div>
                      {decodedAccess.exp && (
                        <div className={`text-xs mt-1 font-medium ${
                          Math.floor(Date.now() / 1000) < decodedAccess.exp
                            ? 'text-green-600'
                            : 'text-red-600'
                        }`}>
                          {getTimeRemaining(decodedAccess.exp)}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <button
                onClick={fetchUserInfo}
                disabled={loading}
                className="w-full px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
              >
                {loading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Loading...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                    Fetch User Info
                  </>
                )}
              </button>

              {userInfo && (
                <div className="mt-4 bg-gray-50 rounded p-3">
                  <div className="text-xs font-medium text-gray-500 mb-2">User Information</div>
                  <pre className="text-xs text-gray-900 overflow-x-auto">
                    {JSON.stringify(userInfo, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Refresh Token Card */}
            <div className="bg-white rounded-lg shadow-md p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-gray-900">
                  🔄 Refresh Token
                </h2>
                {decodedRefresh?.exp && (
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                    Math.floor(Date.now() / 1000) < decodedRefresh.exp
                      ? 'bg-green-100 text-green-800'
                      : 'bg-red-100 text-red-800'
                  }`}>
                    {Math.floor(Date.now() / 1000) < decodedRefresh.exp ? '✓ Valid' : '✗ Expired'}
                  </span>
                )}
              </div>

              {decodedRefresh && (
                <div className="space-y-3 mb-4">
                  <div className="bg-gray-50 rounded p-3">
                    <div className="text-xs font-medium text-gray-500 mb-1">Session ID</div>
                    <div className="text-sm font-mono text-gray-900 break-all">
                      {decodedRefresh.session_id || 'N/A'}
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded p-3">
                    <div className="text-xs font-medium text-gray-500 mb-1">Scope</div>
                    <div className="text-sm text-gray-900">
                      {decodedRefresh.scope || 'N/A'}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-gray-50 rounded p-3">
                      <div className="text-xs font-medium text-gray-500 mb-1">Issued At</div>
                      <div className="text-xs text-gray-900">
                        {decodedRefresh.iat ? formatTimestamp(decodedRefresh.iat) : 'N/A'}
                      </div>
                      {decodedRefresh.iat && (
                        <div className="text-xs text-blue-600 mt-1">
                          Age: {getTokenAge(decodedRefresh.iat)}
                        </div>
                      )}
                    </div>

                    <div className="bg-gray-50 rounded p-3">
                      <div className="text-xs font-medium text-gray-500 mb-1">Expires At</div>
                      <div className="text-xs text-gray-900">
                        {decodedRefresh.exp ? formatTimestamp(decodedRefresh.exp) : 'N/A'}
                      </div>
                      {decodedRefresh.exp && (
                        <div className={`text-xs mt-1 font-medium ${
                          Math.floor(Date.now() / 1000) < decodedRefresh.exp
                            ? 'text-green-600'
                            : 'text-red-600'
                        }`}>
                          {getTimeRemaining(decodedRefresh.exp)}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <button
                onClick={testRefreshToken}
                disabled={loading}
                className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
              >
                {loading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Refreshing...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    Test Refresh Token
                  </>
                )}
              </button>

              <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-md">
                <div className="flex">
                  <svg className="w-5 h-5 text-yellow-600 mr-2 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <div className="text-sm text-yellow-800">
                    <p className="font-medium mb-1">How it works:</p>
                    <ul className="list-disc list-inside space-y-1 text-xs">
                      <li>Sends refresh token to <code>/auth/refresh</code></li>
                      <li>Backend validates token and session</li>
                      <li>Returns new access + refresh tokens</li>
                      <li>Old refresh token is invalidated</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        {accessToken && (
          <div className="mt-6 flex justify-center space-x-4">
            <button
              onClick={clearTokens}
              className="px-6 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2"
            >
              Clear All Tokens
            </button>
            <button
              onClick={loadTokensFromStorage}
              className="px-6 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
            >
              Reload from Storage
            </button>
          </div>
        )}

        {/* Instructions */}
        <div className="bg-white rounded-lg shadow-md p-6 mt-8">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            📝 Test Instructions
          </h2>
          <div className="space-y-3 text-sm text-gray-700">
            <div className="flex items-start space-x-3">
              <span className="inline-flex items-center justify-center w-6 h-6 bg-blue-100 text-blue-800 text-xs font-medium rounded-full flex-shrink-0">1</span>
              <div>
                <p className="font-medium">Login with Google</p>
                <p className="text-gray-600">Click "Login with Google" button to authenticate</p>
              </div>
            </div>
            <div className="flex items-start space-x-3">
              <span className="inline-flex items-center justify-center w-6 h-6 bg-blue-100 text-blue-800 text-xs font-medium rounded-full flex-shrink-0">2</span>
              <div>
                <p className="font-medium">View Token Details</p>
                <p className="text-gray-600">See decoded JWT payload, expiration, and session info</p>
              </div>
            </div>
            <div className="flex items-start space-x-3">
              <span className="inline-flex items-center justify-center w-6 h-6 bg-blue-100 text-blue-800 text-xs font-medium rounded-full flex-shrink-0">3</span>
              <div>
                <p className="font-medium">Test Refresh Flow</p>
                <p className="text-gray-600">Click "Test Refresh Token" to rotate tokens and verify the fix works</p>
              </div>
            </div>
            <div className="flex items-start space-x-3">
              <span className="inline-flex items-center justify-center w-6 h-6 bg-blue-100 text-blue-800 text-xs font-medium rounded-full flex-shrink-0">4</span>
              <div>
                <p className="font-medium">Monitor Console</p>
                <p className="text-gray-600">Check browser console and API logs for detailed debugging info</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
