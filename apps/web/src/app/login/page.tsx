'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/auth-context';
import FormField from '@/components/ui/FormField';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import AuthContainer from '@/components/ui/AuthContainer';
import SocialLogin from '@/components/SocialLogin';
import MfaVerification from '@/components/mfa/MfaVerification';

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, verifyMfaLogin } = useAuth();
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaToken, setMfaToken] = useState<string>('');

  const redirectUrl = searchParams.get('redirect');

  const handleChange = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [field]: e.target.value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrors({});

    try {
      const result = await login(formData.email, formData.password);

      if (result.mfaRequired && result.mfaToken) {
        setMfaRequired(true);
        setMfaToken(result.mfaToken);
        setLoading(false);
        return;
      }

      // Check redirect URL from searchParams or localStorage
      const finalRedirectUrl = redirectUrl || localStorage.getItem('oauth_redirect_url');

      if (finalRedirectUrl) {
        // Clear localStorage after use
        localStorage.removeItem('oauth_redirect_url');
        window.location.href = finalRedirectUrl;
      } else {
        router.push('/');
      }
    } catch (err) {
      setErrors({
        submit: err instanceof Error ? err.message : 'Login failed. Please try again.'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSuccess = () => {
    // Check redirect URL from searchParams or localStorage
    const finalRedirectUrl = redirectUrl || localStorage.getItem('oauth_redirect_url');

    if (finalRedirectUrl) {
      // Clear localStorage after use
      localStorage.removeItem('oauth_redirect_url');
      window.location.href = finalRedirectUrl;
    } else {
      router.push('/');
    }
  };

  const handleMfaCancel = () => {
    setMfaRequired(false);
    setMfaToken('');
  };

  if (mfaRequired) {
    return (
      <AuthContainer
        title="Two-Factor Authentication"
        subtitle="Please verify your identity to continue"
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

  return (
    <AuthContainer
      title="Sign In"
      subtitle="Sign in to your account to continue"
    >
      {errors.submit && (
        <Alert variant="error" className="mb-4">
          {errors.submit}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField
          label="Email Address"
          type="email"
          value={formData.email}
          onChange={handleChange('email')}
          error={errors.email}
          placeholder="Enter your email address"
          required
        />

        <FormField
          label="Password"
          type="password"
          value={formData.password}
          onChange={handleChange('password')}
          error={errors.password}
          placeholder="Enter your password"
          required
        />

        <div className="flex items-center justify-end">
          <a
            href="/forgot-password"
            className="text-sm text-blue-600 hover:text-blue-500 font-medium"
          >
            Forgot password?
          </a>
        </div>

        <Button
          type="submit"
          loading={loading}
          fullWidth
          size="md"
        >
          {loading ? 'Signing In...' : 'Sign In'}
        </Button>
      </form>

      <SocialLogin className="mt-6" />

      <div className="mt-6 text-center">
        <p className="text-sm text-gray-600">
          Don't have an account?{' '}
          <a href="/register" className="text-blue-600 hover:text-blue-500 font-medium cursor-pointer">
            Sign up
          </a>
        </p>
      </div>
    </AuthContainer>
  );
}