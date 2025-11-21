'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/auth-context';
import AuthContainer from '@/components/ui/AuthContainer';
import MfaVerification from '@/components/mfa/MfaVerification';

export default function SocialMfaPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { verifyMfaLogin } = useAuth();
  const [mfaToken, setMfaToken] = useState('');
  const [provider, setProvider] = useState('');
  const [email, setEmail] = useState('');

  useEffect(() => {
    const token = searchParams.get('mfaToken');
    const providerParam = searchParams.get('provider');
    const emailParam = searchParams.get('email');

    if (!token) {
      // No MFA token - redirect to login
      router.push('/login?error=' + encodeURIComponent('Invalid MFA token'));
      return;
    }

    setMfaToken(token);
    setProvider(providerParam || 'social');
    setEmail(emailParam || '');
  }, [searchParams, router]);

  const handleMfaSuccess = () => {
    // After successful MFA verification, redirect to home
    router.push('/');
  };

  const handleMfaCancel = () => {
    // User cancelled MFA - redirect to login
    router.push('/login');
  };

  if (!mfaToken) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white p-8 rounded-lg shadow-md max-w-md w-full text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <AuthContainer
      title="Two-Factor Authentication"
      subtitle={`Please verify your identity to complete ${provider} login${email ? ` for ${email}` : ''}`}
    >
      <MfaVerification
        mfaToken={mfaToken}
        onVerificationSuccess={handleMfaSuccess}
        onCancel={handleMfaCancel}
        allowBackupCodes={true}
      />
    </AuthContainer>
  );
}