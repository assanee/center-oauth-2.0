'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import FormField from '@/components/ui/FormField';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import AuthContainer from '@/components/ui/AuthContainer';

interface OAuthClient {
  clientId: string;
  name: string;
  description: string;
  logoUrl?: string;
  scopes: string[];
}

export default function AuthorizeForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, login } = useAuth();

  const [client, setClient] = useState<OAuthClient | null>(null);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });

  const handleChange = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [field]: e.target.value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const clientId = searchParams.get('client_id');
  const redirectUri = searchParams.get('redirect_uri');
  const scope = searchParams.get('scope');
  const state = searchParams.get('state');
  const codeChallenge = searchParams.get('code_challenge');
  const codeChallengeMethod = searchParams.get('code_challenge_method');

  useEffect(() => {
    const fetchClientInfo = async () => {
      if (!clientId) {
        setErrors({ submit: 'Missing client_id parameter' });
        return;
      }

      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/oauth/clients/${clientId}`);
        if (!response.ok) {
          throw new Error('Client not found');
        }

        const clientData = await response.json();
        setClient(clientData);
      } catch (err) {
        setErrors({ submit: err instanceof Error ? err.message : 'Failed to load client information' });
      } finally {
        setLoading(false);
      }
    };

    fetchClientInfo();
  }, [clientId]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrors({});

    try {
      await login(formData.email, formData.password);
    } catch (err) {
      setErrors({ submit: err instanceof Error ? err.message : 'Login failed' });
      setLoading(false);
    }
  };

  const handleAuthorize = async () => {
    if (!client || !user) return;

    setLoading(true);
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/oauth/authorize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
        },
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          scope,
          state,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
        }),
      });

      if (!response.ok) {
        throw new Error('Authorization failed');
      }

      const { code } = await response.json();

      const redirectUrl = new URL(redirectUri!);
      redirectUrl.searchParams.set('code', code);
      if (state) {
        redirectUrl.searchParams.set('state', state);
      }

      window.location.href = redirectUrl.toString();
    } catch (err) {
      setErrors({ submit: err instanceof Error ? err.message : 'Authorization failed' });
      setLoading(false);
    }
  };

  const handleDeny = () => {
    if (!redirectUri) return;

    const redirectUrl = new URL(redirectUri);
    redirectUrl.searchParams.set('error', 'access_denied');
    redirectUrl.searchParams.set('error_description', 'User denied the request');
    if (state) {
      redirectUrl.searchParams.set('state', state);
    }

    window.location.href = redirectUrl.toString();
  };

  if (loading) {
    return (
      <AuthContainer title="Loading..." subtitle="">
        <div className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      </AuthContainer>
    );
  }

  if (errors.submit && !client) {
    return (
      <AuthContainer
        title="Authorization Error"
        subtitle=""
      >
        <div className="text-center mb-6">
          <div className="text-red-600">
            <svg className="mx-auto h-16 w-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
        </div>
        <Alert variant="error">
          {errors.submit}
        </Alert>
      </AuthContainer>
    );
  }

  if (!client) {
    return null;
  }

  // If user is not authenticated, show login form
  if (!user) {
    return (
      <AuthContainer
        title="Sign in to authorize"
        subtitle={<><strong>{client.name}</strong> is requesting access to your account</>}
      >
        {client.logoUrl && (
          <div className="text-center mb-6">
            <img src={client.logoUrl} alt={client.name} className="h-12 mx-auto" />
          </div>
        )}

        {errors.submit && (
          <Alert variant="error" className="mb-4">
            {errors.submit}
          </Alert>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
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

          <Button
            type="submit"
            loading={loading}
            fullWidth
            size="md"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>
      </AuthContainer>
    );
  }

  // If user is authenticated, show authorization form
  return (
    <AuthContainer
      title="Authorize Application"
      subtitle={<><strong>{client.name}</strong> is requesting access to your account</>}
    >
      {client.logoUrl && (
        <div className="text-center mb-6">
          <img src={client.logoUrl} alt={client.name} className="h-12 mx-auto" />
        </div>
      )}

      {errors.submit && (
        <Alert variant="error" className="mb-4">
          {errors.submit}
        </Alert>
      )}

      <div className="mb-6">
        <div className="bg-gray-50 rounded-lg p-4">
          <h3 className="text-sm font-medium text-gray-900 mb-2">This application will be able to:</h3>
          <ul className="text-sm text-gray-600 space-y-1">
            {client.scopes.map((scopeItem) => (
              <li key={scopeItem} className="flex items-center">
                <svg className="h-4 w-4 text-green-500 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                {getScopeDescription(scopeItem)}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex space-x-3">
        <Button
          onClick={handleDeny}
          variant="outline"
          className="flex-1"
          size="md"
        >
          Deny
        </Button>
        <Button
          onClick={handleAuthorize}
          loading={loading}
          className="flex-1"
          size="md"
        >
          {loading ? 'Authorizing...' : 'Authorize'}
        </Button>
      </div>

      <div className="mt-4 text-center">
        <p className="text-xs text-gray-500">
          Signed in as <strong>{user.email}</strong>
        </p>
      </div>
    </AuthContainer>
  );
}

function getScopeDescription(scope: string): string {
  const descriptions: Record<string, string> = {
    'openid': 'Verify your identity',
    'profile': 'Access your basic profile information',
    'email': 'Access your email address',
    'read': 'Read your data',
    'write': 'Modify your data',
  };

  return descriptions[scope] || `Access ${scope}`;
}