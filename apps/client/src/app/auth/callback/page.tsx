'use client';

import { useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import tokenManager from '../../../utils/tokenManager';
import { validateOAuthState, removeOAuthState } from '../../../utils/stateManager';

export default function CallbackPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [error, setError] = useState<string>('');

  useEffect(() => {
    const handleCallback = async () => {
      try {
        const code = searchParams.get('code');
        const stateParam = searchParams.get('state');
        const error = searchParams.get('error');

        if (error) {
          setError(`OAuth Error: ${error} - ${searchParams.get('error_description') || 'Unknown error'}`);
          setStatus('error');
          return;
        }

        if (!code) {
          setError('Missing authorization code');
          setStatus('error');
          return;
        }

        // Validate state parameter (CSRF protection)
        const stateData = validateOAuthState(stateParam);
        if (!stateData) {
          setError('Invalid or expired state parameter. Possible CSRF attack detected.');
          setStatus('error');
          return;
        }

        console.log('✅ State validated successfully:', {
          returnUrl: stateData.returnUrl,
          metadata: stateData.metadata,
        });

        // Get stored code verifier
        const codeVerifier = localStorage.getItem('code_verifier');
        if (!codeVerifier) {
          setError('Missing code verifier');
          setStatus('error');
          return;
        }

        // Exchange authorization code for tokens
        const tokenResponse = await fetch(`${process.env.API_BASE_URL}/oauth/token`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            grant_type: 'authorization_code',
            client_id: process.env.CLIENT_ID,
            client_secret: process.env.CLIENT_SECRET,
            code: code,
            redirect_uri: process.env.REDIRECT_URI,
            code_verifier: codeVerifier,
          }),
        });

        if (!tokenResponse.ok) {
          const errorData = await tokenResponse.json();
          setError(`Token exchange failed: ${errorData.error || errorData.message || 'Unknown error'}`);
          setStatus('error');
          return;
        }

        const tokenData = await tokenResponse.json();

        // Store tokens using TokenManager
        tokenManager.setTokens(tokenData);

        // Get user info using TokenManager
        const userResponse = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/profile`);

        if (!userResponse.ok) {
          setError('Failed to fetch user information');
          setStatus('error');
          return;
        }

        const userData = await userResponse.json();

        // Store user data
        localStorage.setItem('user', JSON.stringify(userData));

        // Clean up
        localStorage.removeItem('code_verifier');
        removeOAuthState(stateData.nonce);

        setStatus('success');

        // Redirect to return URL or home page after 2 seconds
        const redirectUrl = stateData.returnUrl || '/';
        console.log(`Redirecting to: ${redirectUrl}`);

        setTimeout(() => {
          router.push(redirectUrl);
        }, 2000);

      } catch (err) {
        setError(err instanceof Error ? err.message : 'An unexpected error occurred');
        setStatus('error');
      }
    };

    handleCallback();
  }, [searchParams, router]);

  if (status === 'loading') {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Processing OAuth Callback</h2>
          <p className="text-gray-600">Please wait while we complete the authentication...</p>
        </div>
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Authentication Successful!</h2>
          <p className="text-gray-600 mb-4">You have been successfully authenticated.</p>
          <p className="text-sm text-gray-500">Redirecting to home page...</p>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center max-w-md">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Authentication Failed</h2>
          <p className="text-gray-600 mb-6">{error}</p>
          <button
            onClick={() => router.push('/')}
            className="btn btn-primary"
          >
            Return Home
          </button>
        </div>
      </div>
    );
  }

  return null;
}