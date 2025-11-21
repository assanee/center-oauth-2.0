'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import tokenManager from '../../../../utils/tokenManager';
import { generateOAuthState } from '../../../../utils/stateManager';

export default function AccountPage() {
  const params = useParams();
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'billing'>('profile');

  const siteId = params.siteId as string;

  useEffect(() => {
    const checkAuth = async () => {
      const userData = localStorage.getItem('user');
      const accessToken = tokenManager.getAccessToken();

      if (!userData || !accessToken) {
        // Not logged in - redirect to OAuth
        console.log('Not authenticated, redirecting to OAuth...');
        handleLogin();
        return;
      }

      // Check if token is expired
      if (tokenManager.isTokenExpired(accessToken)) {
        console.log('Token expired, attempting refresh...');
        const refreshed = await tokenManager.refreshAccessToken();

        if (!refreshed) {
          console.log('Token refresh failed, redirecting to OAuth...');
          handleLogin();
          return;
        }
      }

      // User is authenticated
      setUser(JSON.parse(userData));
      setLoading(false);
    };

    checkAuth();
  }, []);

  const handleLogin = () => {
    // Generate PKCE code challenge
    const codeVerifier = generateCodeVerifier();
    generateCodeChallenge(codeVerifier).then(codeChallenge => {
      // Store code verifier
      localStorage.setItem('code_verifier', codeVerifier);

      // Generate state with current URL (including siteId)
      const currentUrl = window.location.pathname + window.location.search;
      const state = generateOAuthState({
        returnUrl: currentUrl,
        metadata: {
          siteId: siteId,
          page: 'account',
          tab: activeTab,
          timestamp: new Date().toISOString(),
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
    });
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
      router.push('/');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Checking Authentication</h2>
          <p className="text-gray-600">Please wait...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Dashboard - Site {siteId}
              </h1>
              <p className="text-sm text-gray-500 mt-1">
                Manage your account settings
              </p>
            </div>
            <div className="flex items-center space-x-4">
              <div className="text-right">
                <p className="text-sm font-medium text-gray-900">{user?.email}</p>
                <p className="text-xs text-gray-500">{user?.name || 'User'}</p>
              </div>
              <button
                onClick={handleLogout}
                className="btn btn-secondary text-sm"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Success Message */}
        <div className="mb-6 bg-green-50 border border-green-200 rounded-lg p-4">
          <div className="flex">
            <div className="flex-shrink-0">
              <svg className="h-5 w-5 text-green-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-green-800">
                ✅ OAuth Flow Test Successful!
              </h3>
              <div className="mt-2 text-sm text-green-700">
                <p>You were redirected to OAuth login and successfully returned to this page.</p>
                <p className="mt-1">Site ID: <strong>{siteId}</strong></p>
                <p className="mt-1">Current URL: <strong>{window.location.pathname}</strong></p>
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white shadow rounded-lg">
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8 px-6" aria-label="Tabs">
              <button
                onClick={() => setActiveTab('profile')}
                className={`${
                  activeTab === 'profile'
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}
              >
                👤 Profile
              </button>
              <button
                onClick={() => setActiveTab('security')}
                className={`${
                  activeTab === 'security'
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}
              >
                🔒 Security
              </button>
              <button
                onClick={() => setActiveTab('billing')}
                className={`${
                  activeTab === 'billing'
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}
              >
                💳 Billing
              </button>
            </nav>
          </div>

          {/* Tab Content */}
          <div className="p-6">
            {activeTab === 'profile' && (
              <div className="space-y-6">
                <h2 className="text-lg font-semibold text-gray-900">Profile Information</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Email
                    </label>
                    <div className="text-gray-900 bg-gray-50 px-4 py-2 rounded-md">
                      {user?.email}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Name
                    </label>
                    <div className="text-gray-900 bg-gray-50 px-4 py-2 rounded-md">
                      {user?.name || 'Not set'}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      User ID
                    </label>
                    <div className="text-gray-900 bg-gray-50 px-4 py-2 rounded-md font-mono text-sm">
                      {user?.id}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Site ID
                    </label>
                    <div className="text-gray-900 bg-gray-50 px-4 py-2 rounded-md">
                      {siteId}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'security' && (
              <div className="space-y-6">
                <h2 className="text-lg font-semibold text-gray-900">Security Settings</h2>
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <p className="text-sm text-blue-800">
                    🔐 Your account is secured with OAuth 2.0 authentication.
                  </p>
                  <p className="text-sm text-blue-700 mt-2">
                    Visit <a href="/security" className="underline font-medium">Security Settings</a> page for MFA and session management.
                  </p>
                </div>
                <div className="space-y-4">
                  <div className="flex items-center justify-between py-3 border-b">
                    <div>
                      <p className="font-medium text-gray-900">Two-Factor Authentication</p>
                      <p className="text-sm text-gray-500">Add an extra layer of security</p>
                    </div>
                    <button className="btn btn-outline text-sm">
                      Configure
                    </button>
                  </div>
                  <div className="flex items-center justify-between py-3 border-b">
                    <div>
                      <p className="font-medium text-gray-900">Active Sessions</p>
                      <p className="text-sm text-gray-500">Manage your logged-in devices</p>
                    </div>
                    <button className="btn btn-outline text-sm">
                      View Sessions
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'billing' && (
              <div className="space-y-6">
                <h2 className="text-lg font-semibold text-gray-900">Billing & Subscription</h2>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-8 text-center">
                  <p className="text-gray-500">💳 Billing features coming soon...</p>
                  <p className="text-sm text-gray-400 mt-2">
                    Site: {siteId}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* OAuth Flow Info */}
        <div className="mt-8 bg-white shadow rounded-lg p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            🔄 OAuth Flow Test Information
          </h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Authentication Status:</span>
              <span className="font-medium text-green-600">✅ Authenticated</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">OAuth Flow:</span>
              <span className="font-medium text-gray-900">Authorization Code + PKCE</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Return URL:</span>
              <span className="font-medium text-gray-900 font-mono text-xs">
                {window.location.pathname}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Site ID:</span>
              <span className="font-medium text-gray-900">{siteId}</span>
            </div>
          </div>

          <div className="mt-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
            <p className="text-sm text-yellow-800 font-medium mb-2">
              💡 How to test the flow:
            </p>
            <ol className="text-sm text-yellow-700 space-y-1 list-decimal list-inside">
              <li>Open this page in incognito mode or logout first</li>
              <li>Navigate to <code className="bg-yellow-100 px-1 rounded">/dashboard/site1234/account</code></li>
              <li>You will be redirected to OAuth login</li>
              <li>After login, you will return to this exact page</li>
              <li>The URL and tab state will be preserved</li>
            </ol>
          </div>
        </div>
      </div>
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