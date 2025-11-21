'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/auth-context';

export default function AuthCallbackPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleCallback = async () => {
      try {
        // Check if this is a successful social login callback
        const success = searchParams.get('success');
        const provider = searchParams.get('provider');
        const accessToken = searchParams.get('access_token');
        const refreshToken = searchParams.get('refresh_token');

        if (success === 'true' && accessToken && refreshToken) {
          console.log('Social login callback received from provider:', provider);

          // Store tokens in localStorage
          localStorage.setItem('access_token', decodeURIComponent(accessToken));
          localStorage.setItem('refresh_token', decodeURIComponent(refreshToken));

          console.log('Social login successful, tokens stored');

          // Redirect to home page or dashboard
          router.push('/');
        } else {
          // Check for error parameters
          const errorParam = searchParams.get('error');
          const errorDescription = searchParams.get('message') || searchParams.get('error_description');

          if (errorParam) {
            setError(errorDescription || 'Social login failed');
          } else {
            setError('Invalid callback parameters');
          }

          // Redirect to login with error after 3 seconds
          setTimeout(() => {
            router.push('/login?error=' + encodeURIComponent(error || 'Social login failed'));
          }, 3000);
        }
      } catch (err) {
        console.error('Callback error:', err);
        setError('Failed to process login callback');

        // Redirect to login with error after 3 seconds
        setTimeout(() => {
          router.push('/login?error=' + encodeURIComponent('Failed to process login callback'));
        }, 3000);
      } finally {
        setLoading(false);
      }
    };

    handleCallback();
  }, [searchParams, router]);

  // Show loading state
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white p-8 rounded-lg shadow-md max-w-md w-full text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Completing Sign In</h1>
          <p className="text-gray-600">Please wait while we complete your social login...</p>
        </div>
      </div>
    );
  }

  // Show error state
  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white p-8 rounded-lg shadow-md max-w-md w-full text-center">
          <div className="text-red-600 mb-4">
            <svg className="w-8 h-8 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Sign In Failed</h1>
          <p className="text-gray-600 mb-4">{error}</p>
          <p className="text-sm text-gray-500">Redirecting to login page...</p>
        </div>
      </div>
    );
  }

  // This shouldn't normally be reached
  return null;
}