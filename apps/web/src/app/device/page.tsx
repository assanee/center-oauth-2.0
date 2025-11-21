'use client';

// API Base URL from environment variable
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/auth-context';
import FormField from '@/components/ui/FormField';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import AuthContainer from '@/components/ui/AuthContainer';

export default function DeviceVerificationPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const [formData, setFormData] = useState({
    userCode: ''
  });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);
  const [currentUrl, setCurrentUrl] = useState('');

  const handleChange = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = field === 'userCode' ? formatUserCode(e.target.value) : e.target.value;
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const formatUserCode = (value: string) => {
    const cleaned = value.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    if (cleaned.length > 4) {
      return cleaned.slice(0, 4) + '-' + cleaned.slice(4, 8);
    }
    return cleaned;
  };

  useEffect(() => {
    const codeFromUrl = searchParams.get('user_code');
    if (codeFromUrl) {
      setFormData(prev => ({ ...prev, userCode: formatUserCode(codeFromUrl) }));
    }
  }, [searchParams]);

  useEffect(() => {
    // Set current URL after component mounts (client-side only)
    setCurrentUrl(window.location.href);
  }, []);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.userCode.trim()) {
      setErrors({ userCode: 'Please enter user code' });
      return;
    }

    if (!user) {
      router.push(`/login?redirect=${encodeURIComponent(window.location.href)}`);
      return;
    }

    setLoading(true);
    setErrors({});

    try {
      const accessToken = localStorage.getItem('access_token');
      const response = await fetch(`${API_BASE_URL}/oauth/device_verification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          user_code: formData.userCode.trim().toUpperCase(),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Verification failed');
      }

      const result = await response.json();

      if (result.success) {
        setSuccess(true);
      } else {
        setErrors({ submit: result.message || 'Verification failed' });
      }

    } catch (err) {
      setErrors({
        submit: err instanceof Error ? err.message : 'An error occurred'
      });
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <AuthContainer
        title="Device Authorized!"
        subtitle="Your device has been successfully authorized. You can now return to your device to continue."
      >
        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
            <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
        </div>

        <Button
          onClick={() => router.push('/')}
          fullWidth
          size="md"
        >
          Continue
        </Button>
      </AuthContainer>
    );
  }

  return (
    <AuthContainer
      title="Device Verification"
      subtitle="Enter the code displayed on your device to authorize access"
    >
      <div className="text-center mb-6">
        <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto">
          <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
      </div>

      {errors.submit && (
        <Alert variant="error" className="mb-4">
          {errors.submit}
        </Alert>
      )}

      <form onSubmit={handleVerify} className="space-y-6">
        <FormField
          label="User Code"
          type="text"
          value={formData.userCode}
          onChange={handleChange('userCode')}
          error={errors.userCode}
          placeholder="XXXX-XXXX"
          maxLength={9}
          className="text-center text-2xl font-mono tracking-widest"
          helper="Enter the 8-character code displayed on your device"
          required
        />

        <Button
          type="submit"
          loading={loading}
          disabled={!formData.userCode}
          fullWidth
          size="lg"
        >
          {loading ? 'Verifying...' : 'Authorize Device'}
        </Button>
      </form>

      <div className="mt-6 text-center">
        <p className="text-sm text-gray-500">
          Don't have an account?{' '}
          <a
            href={`/login?redirect=${encodeURIComponent(currentUrl)}`}
            className="text-blue-600 hover:text-blue-500 font-medium"
          >
            Sign in here
          </a>
        </p>
      </div>
    </AuthContainer>
  );
}