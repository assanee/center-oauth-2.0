'use client';

// API Base URL from environment variable
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

import { useState } from 'react';

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
}

interface UserInfo {
  sub: string;
  email?: string;
  name?: string;
  preferred_username?: string;
  email_verified?: boolean;
}

export default function TestTokenPage() {
  const [authCode, setAuthCode] = useState('');
  const [clientId, setClientId] = useState('0wy8cmxQdTpwFn3Dj8Dcig');
  const [redirectUri, setRedirectUri] = useState('http://localhost:3000/callback');

  const [tokenResponse, setTokenResponse] = useState<TokenResponse | null>(null);
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exchangeToken = async () => {
    if (!authCode.trim()) {
      setError('Please enter authorization code');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE_URL}/oauth/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          grant_type: 'authorization_code',
          code: authCode.trim(),
          client_id: clientId,
          redirect_uri: redirectUri,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error_description || 'Token exchange failed');
      }

      const tokenData = await response.json();
      setTokenResponse(tokenData);

      // Fetch user info with the new access token
      await fetchUserInfo(tokenData.access_token);

    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const fetchUserInfo = async (accessToken?: string) => {
    const token = accessToken || tokenResponse?.access_token;
    if (!token) return;

    try {
      const response = await fetch(`${API_BASE_URL}/oauth/userinfo`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch user info');
      }

      const userData = await response.json();
      setUserInfo(userData);
    } catch (err) {
      console.error('User info fetch failed:', err);
    }
  };

  const refreshToken = async () => {
    if (!tokenResponse?.refresh_token) {
      setError('No refresh token available');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE_URL}/oauth/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          grant_type: 'refresh_token',
          refresh_token: tokenResponse.refresh_token,
          client_id: clientId,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error_description || 'Token refresh failed');
      }

      const tokenData = await response.json();
      setTokenResponse(tokenData);

      if (userInfo) {
        await fetchUserInfo(tokenData.access_token);
      }

    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setAuthCode('');
    setTokenResponse(null);
    setUserInfo(null);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            OAuth 2.0 Token Exchange Test
          </h1>
          <p className="text-gray-600">
            Test the complete OAuth 2.0 flow from authorization code to access token
          </p>
        </div>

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

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Input Form */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">
              🔄 Token Exchange
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Authorization Code *
                </label>
                <textarea
                  value={authCode}
                  onChange={(e) => setAuthCode(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  rows={3}
                  placeholder="Paste your authorization code here..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Client ID
                </label>
                <input
                  type="text"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Redirect URI
                </label>
                <input
                  type="url"
                  value={redirectUri}
                  onChange={(e) => setRedirectUri(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <div className="flex space-x-3">
                <button
                  onClick={exchangeToken}
                  disabled={loading}
                  className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  {loading ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Processing...
                    </>
                  ) : (
                    'Exchange Token'
                  )}
                </button>

                <button
                  onClick={resetForm}
                  className="px-4 py-2 text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>

          {/* Results */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">
              📋 Results
            </h2>

            {!tokenResponse ? (
              <p className="text-gray-500 text-center py-8">
                Exchange an authorization code to see results here
              </p>
            ) : (
              <div className="space-y-6">
                {/* Access Token */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-medium text-gray-900">Access Token</h3>
                    <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-md">✓ Success</span>
                  </div>
                  <div className="bg-gray-50 rounded p-3 text-sm font-mono break-all">
                    {tokenResponse.access_token}
                  </div>
                  <div className="mt-2 text-xs text-gray-500">
                    Type: {tokenResponse.token_type} •
                    Expires: {tokenResponse.expires_in}s •
                    Scope: {tokenResponse.scope}
                  </div>
                </div>

                <hr />

                {/* Refresh Token */}
                {tokenResponse.refresh_token && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-medium text-gray-900">Refresh Token</h3>
                      <button
                        onClick={refreshToken}
                        disabled={loading}
                        className="px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 disabled:opacity-50 flex items-center"
                      >
                        {loading ? (
                          <>
                            <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-white mr-1"></div>
                            Refreshing...
                          </>
                        ) : (
                          '🔄 Refresh Token'
                        )}
                      </button>
                    </div>
                    <div className="bg-gray-50 rounded p-3 text-sm font-mono break-all">
                      {tokenResponse.refresh_token}
                    </div>
                  </div>
                )}

                <hr />

                {/* User Info */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-medium text-gray-900">User Information</h3>
                    <button
                      onClick={() => fetchUserInfo()}
                      disabled={loading}
                      className="px-3 py-1 bg-gray-600 text-white text-sm rounded hover:bg-gray-700 disabled:opacity-50"
                    >
                      🔄 Fetch User Info
                    </button>
                  </div>
                  {userInfo ? (
                    <div className="bg-gray-50 rounded p-3">
                      <pre className="text-sm">{JSON.stringify(userInfo, null, 2)}</pre>
                    </div>
                  ) : (
                    <p className="text-gray-500 text-sm">Click "Fetch User Info" to load user data</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Instructions */}
        <div className="bg-white rounded-lg shadow-md p-6 mt-8">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            📝 How to Test OAuth Flow
          </h2>
          <div className="space-y-3 text-sm">
            <div className="flex items-start space-x-3">
              <span className="inline-flex items-center justify-center w-6 h-6 bg-blue-100 text-blue-800 text-xs font-medium rounded-full">1</span>
              <div>
                <p className="font-medium">Get Authorization URL</p>
                <p className="text-gray-600">
                  Visit: <code className="bg-gray-100 px-1 rounded text-xs">
                    http://localhost:3001/oauth/authorize?client_id={clientId}&redirect_uri={encodeURIComponent(redirectUri)}&response_type=code&scope=openid+profile+email&state=test123
                  </code>
                </p>
              </div>
            </div>
            <div className="flex items-start space-x-3">
              <span className="inline-flex items-center justify-center w-6 h-6 bg-blue-100 text-blue-800 text-xs font-medium rounded-full">2</span>
              <div>
                <p className="font-medium">Login & Authorize</p>
                <p className="text-gray-600">Sign in and grant access to the application</p>
              </div>
            </div>
            <div className="flex items-start space-x-3">
              <span className="inline-flex items-center justify-center w-6 h-6 bg-blue-100 text-blue-800 text-xs font-medium rounded-full">3</span>
              <div>
                <p className="font-medium">Copy Authorization Code</p>
                <p className="text-gray-600">Copy the 'code' parameter from the redirect URL and paste it above</p>
              </div>
            </div>
            <div className="flex items-start space-x-3">
              <span className="inline-flex items-center justify-center w-6 h-6 bg-blue-100 text-blue-800 text-xs font-medium rounded-full">4</span>
              <div>
                <p className="font-medium">Exchange Token</p>
                <p className="text-gray-600">Click "Exchange Token" to get your access token and user info</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}