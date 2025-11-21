'use client';

// API Base URL from environment variable
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

import { useSearchParams } from 'next/navigation';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/auth-context';
import { Alert } from '@/components/ui/Alert';

interface OAuthClient {
  id: string;
  clientId: string;
  name: string;
  description?: string;
  logoUrl?: string;
  allowedScopes: string[];
}

export default function AuthorizePage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [client, setClient] = useState<OAuthClient | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthorizing, setIsAuthorizing] = useState(false);


  const clientId = searchParams.get('client_id');
  const redirectUri = searchParams.get('redirect_uri');
  const scope = searchParams.get('scope');
  const state = searchParams.get('state');
  const responseType = searchParams.get('response_type');
  const codeChallenge = searchParams.get('code_challenge');
  const codeChallengeMethod = searchParams.get('code_challenge_method');

  useEffect(() => {
    // Check if user is authenticated
    if (!isLoading && !user) {
      // Redirect to login with current URL as redirect parameter
      const currentUrl = window.location.href;
      const loginUrl = `/login?redirect=${encodeURIComponent(currentUrl)}`;
      router.push(loginUrl);
      return;
    }

    if (!clientId) {
      setError('Missing client_id parameter');
      setLoading(false);
      return;
    }

    if (user && clientId) {
      fetchClientInfo();
    }
  }, [clientId, user, isLoading]);

  const fetchClientInfo = async () => {
    try {
      const response = await fetch(`http://localhost:3001/oauth/clients/${clientId}`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        }
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Client not found');
      }
      const clientData = await response.json();
      setClient(clientData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load client information');
    } finally {
      setLoading(false);
    }
  };

  const handleAuthorize = async (approved: boolean) => {
    if (!approved) {
      // Redirect back with error
      const errorUrl = new URL(redirectUri!);
      errorUrl.searchParams.set('error', 'access_denied');
      errorUrl.searchParams.set('error_description', 'User denied authorization');
      if (state) errorUrl.searchParams.set('state', state);
      window.location.href = errorUrl.toString();
      return;
    }

    setIsAuthorizing(true);
    setError(null);

    try {
      // Get access token from localStorage (assuming user is logged in)
      const accessToken = localStorage.getItem('access_token');
      if (!accessToken) {
        // Redirect to login first
        const loginUrl = new URL('/login', window.location.origin);
        loginUrl.searchParams.set('redirect', window.location.href);
        window.location.href = loginUrl.toString();
        return;
      }

      const response = await fetch(`${API_BASE_URL}/oauth/authorize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          response_type: responseType,
          scope: scope,
          state: state,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error_description || 'Authorization failed');
      }

      const result = await response.json();

      // Redirect to the callback URL with authorization code
      window.location.href = result.redirect_uri;

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authorization failed');
      setIsAuthorizing(false);
    }
  };


  if (isLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading application information...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white p-8 rounded-lg shadow-md max-w-md w-full">
          <div className="text-center">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-gray-900 mb-2">Authorization Error</h2>
            <p className="text-gray-600 mb-6">{error}</p>
            <button
              onClick={() => window.history.back()}
              className="bg-gray-600 text-white px-4 py-2 rounded-md hover:bg-gray-700 transition-colors"
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-gray-600">Client information not available</p>
        </div>
      </div>
    );
  }


  const scopes = scope?.split(' ') || [];
  const scopeDescriptions: Record<string, string> = {
    openid: 'Access your basic profile information',
    profile: 'Access your name and profile information',
    email: 'Access your email address',
    read: 'Read access to your data',
    write: 'Write access to your data'
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-lg max-w-md w-full p-6">
        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Authorize Application</h1>
          <p className="text-gray-600">
            <strong>{client.name}</strong> wants to access your account
          </p>
        </div>

        {client.description && (
          <div className="mb-6">
            <p className="text-sm text-gray-600">{client.description}</p>
          </div>
        )}

        <div className="mb-6">
          <h3 className="font-semibold text-gray-900 mb-3">This application will be able to:</h3>
          <ul className="space-y-2">
            {scopes.map((scopeItem) => (
              <li key={scopeItem} className="flex items-center text-sm text-gray-600">
                <svg className="w-4 h-4 text-green-500 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                {scopeDescriptions[scopeItem] || scopeItem}
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t pt-4">
          <div className="text-sm text-gray-500 mb-4">
            By authorizing, you allow <strong>{client.name}</strong> to access your account according to the permissions above.
          </div>

          {error && (
            <Alert type="error" message={error} className="mb-4" />
          )}

          <div className="flex space-x-3">
            <button
              onClick={() => handleAuthorize(false)}
              disabled={isAuthorizing}
              className="flex-1 bg-gray-200 text-gray-800 py-2 px-4 rounded-md hover:bg-gray-300 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={() => handleAuthorize(true)}
              disabled={isAuthorizing}
              className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center justify-center"
            >
              {isAuthorizing ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Authorizing...
                </>
              ) : (
                'Authorize'
              )}
            </button>
          </div>
        </div>

        <div className="mt-4 text-xs text-gray-400 text-center">
          Redirect URI: {redirectUri}
        </div>
      </div>
    </div>
  );
}