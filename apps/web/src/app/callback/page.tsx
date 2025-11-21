'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { validateOAuthState, removeOAuthState, type OAuthStateData } from '@/utils/stateManager';

export default function CallbackPage() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const [stateData, setStateData] = useState<OAuthStateData | null>(null);

  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');
  const stateParam = searchParams.get('state');

  useEffect(() => {
    if (error) {
      setStatus('error');
      setMessage(errorDescription || error);
      return;
    }

    if (code) {
      // Validate state parameter (CSRF protection)
      const validatedState = validateOAuthState(stateParam);

      if (!validatedState) {
        setStatus('error');
        setMessage('Invalid or expired state parameter. Possible CSRF attack detected.');
        console.error('State validation failed');
        return;
      }

      setStateData(validatedState);
      setStatus('success');
      setMessage(`Authorization successful! You will be redirected to: ${validatedState.returnUrl || '/'}`);

      // In a real application, you would exchange the code for tokens here
      console.log('✅ Authorization Code:', code);
      console.log('✅ State validated:', validatedState);

      // Clean up state from storage
      removeOAuthState(validatedState.nonce);

      // Redirect to return URL after 3 seconds
      setTimeout(() => {
        window.location.href = validatedState.returnUrl || '/';
      }, 3000);

      return;
    }

    setStatus('error');
    setMessage('No authorization code received');
  }, [code, error, errorDescription, stateParam]);

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Processing authorization...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="bg-white p-8 rounded-lg shadow-md max-w-md w-full text-center">
        <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${
          status === 'success' ? 'bg-green-100' : 'bg-red-100'
        }`}>
          {status === 'success' ? (
            <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          )}
        </div>

        <h1 className="text-2xl font-bold text-gray-900 mb-4">
          {status === 'success' ? 'Authorization Complete' : 'Authorization Failed'}
        </h1>

        <p className="text-gray-600 mb-6">{message}</p>

        {status === 'success' && code && (
          <div className="bg-gray-50 p-4 rounded-md mb-6">
            <p className="text-sm text-gray-500 mb-2">Authorization Code:</p>
            <code className="text-sm font-mono bg-white p-2 rounded border block break-all">
              {code}
            </code>
            {stateData && (
              <div className="mt-4 space-y-2">
                <div>
                  <p className="text-sm text-gray-500 mb-1">Return URL:</p>
                  <code className="text-sm font-mono bg-white p-2 rounded border block break-all">
                    {stateData.returnUrl || '/'}
                  </code>
                </div>
                {stateData.metadata && Object.keys(stateData.metadata).length > 0 && (
                  <div>
                    <p className="text-sm text-gray-500 mb-1">Metadata:</p>
                    <code className="text-sm font-mono bg-white p-2 rounded border block break-all">
                      {JSON.stringify(stateData.metadata, null, 2)}
                    </code>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <div className="space-y-2">
          <button
            onClick={() => window.history.back()}
            className="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition-colors"
          >
            Go Back
          </button>

          <button
            onClick={() => window.location.href = '/'}
            className="w-full bg-gray-200 text-gray-800 py-2 px-4 rounded-md hover:bg-gray-300 transition-colors"
          >
            Go Home
          </button>
        </div>

        {status === 'success' && (
          <div className="mt-6 p-4 bg-blue-50 rounded-md">
            <h3 className="font-semibold text-blue-900 mb-2">Next Steps:</h3>
            <p className="text-sm text-blue-800">
              In a production application, this code would be exchanged for access tokens on your backend server.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}