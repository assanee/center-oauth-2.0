'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { tokenManager } from '@/utils/token-manager';

// API Base URL from environment variable
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface User {
  id: string;
  email: string;
  displayName: string;
  avatar?: string;
  emailVerified: boolean;
}

interface LinkedAccount {
  id: string;
  provider: 'google' | 'facebook' | 'apple' | 'email';
  providerId: string;
  email: string;
  displayName?: string;
  avatarUrl?: string;
  isPrimary: boolean;
  isActive: boolean;
  lastUsedAt?: string;
}

interface MfaMethod {
  id: string;
  type: 'totp' | 'sms' | 'email' | 'backup_codes';
  label?: string;
  isActive: boolean;
  isVerified: boolean;
  createdAt: string;
  lastUsedAt?: string;
}

interface AuthContextType {
  user: User | null;
  linkedAccounts: LinkedAccount[];
  currentAccount: LinkedAccount | null;
  mfaMethods: MfaMethod[];
  mfaEnabled: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; mfaRequired?: boolean; mfaToken?: string }>;
  verifyMfaLogin: (mfaToken: string, mfaCode: string, mfaType?: 'totp' | 'backup_code') => Promise<void>;
  logout: () => Promise<void>;
  refreshToken: () => Promise<void>;
  requireAuth: () => void;
  fetchLinkedAccounts: () => Promise<void>;
  switchAccount: (accountId: string) => Promise<void>;
  linkSocialAccount: (provider: 'google' | 'facebook' | 'apple') => void;
  unlinkAccount: (accountId: string) => Promise<void>;
  setPrimaryAccount: (accountId: string) => Promise<void>;
  // MFA methods
  fetchMfaMethods: () => Promise<void>;
  setupTotp: () => Promise<{ secret: string; qrCode: string }>;
  enableTotp: (token: string) => Promise<boolean>;
  disableTotp: () => Promise<{ success: boolean; message: string; details: { totpRemoved: number; backupCodesRemoved: number } }>;
  disableAllMfa: () => Promise<{ success: boolean; message: string; removed: any; security_warning: string }>;
  getMfaDisablePreview: () => Promise<{ preview: any; warnings: string[]; recommendations: string[]; security_impact: string }>;
  generateBackupCodes: () => Promise<{ backup_codes: string[]; total: number; warning: string; format: string }>;
  getBackupCodeStats: () => Promise<{
    total: number;
    remaining: number;
    used: number;
    lastUsed?: Date;
    lastGenerated?: Date;
    lowCount: boolean;
    exhausted: boolean;
  }>;
  getBackupCodeAuditHistory: () => Promise<{ usage_history: any[] }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [linkedAccounts, setLinkedAccounts] = useState<LinkedAccount[]>([]);
  const [currentAccount, setCurrentAccount] = useState<LinkedAccount | null>(null);
  const [mfaMethods, setMfaMethods] = useState<MfaMethod[]>([]);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  const login = async (email: string, password: string): Promise<{ success: boolean; mfaRequired?: boolean; mfaToken?: string }> => {
    setIsLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        throw new Error('Login failed');
      }

      const data = await response.json();

      // Check if MFA is required
      if (data.mfaRequired) {
        return {
          success: false,
          mfaRequired: true,
          mfaToken: data.mfaToken
        };
      }

      const { user: userData, tokens } = data;

      // Store tokens
      localStorage.setItem('access_token', tokens.accessToken);
      localStorage.setItem('refresh_token', tokens.refreshToken);

      setUser({
        id: userData.id,
        email: userData.email,
        displayName: userData.displayName || userData.email,
        emailVerified: userData.emailVerified || false,
      });

      return { success: true };
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const verifyMfaLogin = async (mfaToken: string, mfaCode: string, mfaType: 'totp' | 'backup_code' = 'totp'): Promise<void> => {
    setIsLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/mfa/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mfaToken,
          mfaCode,
          mfaType,
        }),
      });

      if (!response.ok) {
        throw new Error('MFA verification failed');
      }

      const { user: userData, tokens } = await response.json();

      // Store tokens
      localStorage.setItem('access_token', tokens.accessToken);
      localStorage.setItem('refresh_token', tokens.refreshToken);

      setUser({
        id: userData.id,
        email: userData.email,
        displayName: userData.displayName || userData.email,
        emailVerified: userData.emailVerified || false,
      });
    } catch (error) {
      console.error('MFA verification error:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async (): Promise<void> => {
    setIsLoading(true);
    try {
      // Clear tokens
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');

      setUser(null);

      // Redirect to login page
      router.push('/login');
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshToken = async (): Promise<void> => {
    const storedRefreshToken = localStorage.getItem('refresh_token');

    if (!storedRefreshToken) {
      setUser(null);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken: storedRefreshToken }),
      });

      if (!response.ok) {
        throw new Error('Token refresh failed');
      }

      const { tokens } = await response.json();

      localStorage.setItem('access_token', tokens.accessToken);
      localStorage.setItem('refresh_token', tokens.refreshToken);
    } catch (error) {
      console.error('Token refresh error:', error);
      // If refresh fails, logout user
      await logout();
    }
  };

  const checkAuthStatus = async () => {
    // Use proactive token refresh (NextAuth-style)
    const accessToken = await tokenManager.getAccessTokenSafe();

    if (!accessToken) {
      setIsLoading(false);
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

      const response = await fetch(`${API_BASE_URL}/oauth/userinfo`, {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        if (response.status === 401) {
          // Try to refresh token first (fallback - shouldn't happen with proactive refresh)
          try {
            await tokenManager.refreshTokens();
            // After refresh, try to fetch userinfo again
            const newAccessToken = tokenManager.getAccessToken();
            const retryResponse = await fetch(`${API_BASE_URL}/oauth/userinfo`, {
              headers: {
                'Authorization': `Bearer ${newAccessToken}`,
              },
            });

            if (retryResponse.ok) {
              const userData = await retryResponse.json();
              setUser({
                id: userData.sub,
                email: userData.email,
                displayName: userData.name || userData.email,
                emailVerified: userData.email_verified || false,
              });
              return;
            }
          } catch (refreshError) {
            console.error('Token refresh failed:', refreshError);
          }

          // If refresh failed or retry failed, clear tokens and redirect
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          setUser(null);
          setIsLoading(false);
          router.push('/login');
          return;
        }
        throw new Error('Profile fetch failed');
      }

      const userData = await response.json();
      setUser({
        id: userData.sub,
        email: userData.email,
        displayName: userData.name || userData.email,
        emailVerified: userData.email_verified || false,
      });
    } catch (error) {
      console.error('Auth check error:', error);
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      setUser(null);
      // Only redirect if it's not a timeout error
      if (error instanceof Error && !error.message.includes('aborted')) {
        router.push('/login');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    checkAuthStatus();
  }, []);

  const requireAuth = () => {
    if (!user && !isLoading) {
      router.push('/login');
    }
  };

  // Fetch linked accounts from API
  const fetchLinkedAccounts = async (): Promise<void> => {
    if (!user) return;

    try {
      const response = await fetch(`${API_BASE_URL}/auth/accounts`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
        },
      });

      if (response.ok) {
        const accounts = await response.json();
        setLinkedAccounts(accounts);

        // Set current account to primary or first account
        const primary = accounts.find((acc: LinkedAccount) => acc.isPrimary);
        setCurrentAccount(primary || accounts[0] || null);
      }
    } catch (error) {
      console.error('Failed to fetch linked accounts:', error);
    }
  };

  // Switch to different account (this would require backend support for multi-session)
  const switchAccount = async (accountId: string): Promise<void> => {
    const account = linkedAccounts.find(acc => acc.id === accountId);
    if (account) {
      setCurrentAccount(account);
      // Update last used timestamp
      try {
        await fetch(`${API_BASE_URL}/auth/accounts/${accountId}/use`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
          },
        });
      } catch (error) {
        console.error('Failed to update account usage:', error);
      }
    }
  };

  // Link new social account
  const linkSocialAccount = (provider: 'google' | 'facebook' | 'apple'): void => {
    // Store current URL to return after linking
    localStorage.setItem('link_redirect_url', window.location.href);
    window.location.href = `${API_BASE_URL}/auth/${provider}?link=true`;
  };

  // Unlink social account
  const unlinkAccount = async (accountId: string): Promise<void> => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/accounts/${accountId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
        },
      });

      if (response.ok) {
        await fetchLinkedAccounts();
      } else {
        throw new Error('Failed to unlink account');
      }
    } catch (error) {
      console.error('Failed to unlink account:', error);
      throw error;
    }
  };

  // Set primary account
  const setPrimaryAccount = async (accountId: string): Promise<void> => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/accounts/${accountId}/primary`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
        },
      });

      if (response.ok) {
        await fetchLinkedAccounts();
      } else {
        throw new Error('Failed to set primary account');
      }
    } catch (error) {
      console.error('Failed to set primary account:', error);
      throw error;
    }
  };

  // MFA methods
  const fetchMfaMethods = async (): Promise<void> => {
    if (!user) return;

    try {
      const response = await fetch(`${API_BASE_URL}/auth/mfa/methods`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
        },
      });

      if (response.ok) {
        const methods = await response.json();
        setMfaMethods(methods);
        setMfaEnabled(methods.some((method: MfaMethod) => method.isActive && method.isVerified));
      }
    } catch (error) {
      console.error('Failed to fetch MFA methods:', error);
    }
  };

  const setupTotp = async (): Promise<{ secret: string; qrCode: string }> => {
    const response = await fetch(`${API_BASE_URL}/auth/mfa/setup-totp`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
      },
    });

    if (!response.ok) {
      throw new Error('Failed to setup TOTP');
    }

    return response.json();
  };

  const enableTotp = async (token: string): Promise<boolean> => {
    const response = await fetch(`${API_BASE_URL}/auth/mfa/enable-totp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
      },
      body: JSON.stringify({ token }),
    });

    if (response.ok) {
      await fetchMfaMethods();
      return true;
    }

    return false;
  };

  const disableTotp = async (): Promise<{ success: boolean; message: string; details: { totpRemoved: number; backupCodesRemoved: number } }> => {
    const response = await fetch(`${API_BASE_URL}/auth/mfa/disable-totp`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
      },
    });

    if (response.ok) {
      const result = await response.json();
      await fetchMfaMethods();
      return result;
    } else {
      throw new Error('Failed to disable TOTP');
    }
  };

  const disableAllMfa = async (): Promise<{ success: boolean; message: string; removed: any; security_warning: string }> => {
    const response = await fetch(`${API_BASE_URL}/auth/mfa/disable-all`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
      },
    });

    if (response.ok) {
      const result = await response.json();
      await fetchMfaMethods();
      return result;
    } else {
      throw new Error('Failed to disable all MFA');
    }
  };

  const getMfaDisablePreview = async (): Promise<{ preview: any; warnings: string[]; recommendations: string[]; security_impact: string }> => {
    const response = await fetch(`${API_BASE_URL}/auth/mfa/disable-preview`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
      },
    });

    if (response.ok) {
      return response.json();
    } else {
      throw new Error('Failed to get MFA disable preview');
    }
  };

  const generateBackupCodes = async (): Promise<{ backup_codes: string[]; total: number; warning: string; format: string }> => {
    const response = await fetch(`${API_BASE_URL}/auth/mfa/generate-backup-codes`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
      },
    });

    if (!response.ok) {
      throw new Error('Failed to generate backup codes');
    }

    const data = await response.json();
    return data;
  };

  const getBackupCodeStats = async (): Promise<{
    total: number;
    remaining: number;
    used: number;
    lastUsed?: Date;
    lastGenerated?: Date;
    lowCount: boolean;
    exhausted: boolean;
  }> => {
    const response = await fetch(`${API_BASE_URL}/auth/mfa/backup-codes/stats`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
      },
    });

    if (!response.ok) {
      throw new Error('Failed to get backup code stats');
    }

    return response.json();
  };

  const getBackupCodeAuditHistory = async (): Promise<{ usage_history: any[] }> => {
    const response = await fetch(`${API_BASE_URL}/auth/mfa/backup-codes/audit`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
      },
    });

    if (!response.ok) {
      throw new Error('Failed to get backup code audit history');
    }

    return response.json();
  };

  // Fetch linked accounts and MFA methods when user is loaded
  useEffect(() => {
    if (user) {
      if (linkedAccounts.length === 0) {
        fetchLinkedAccounts();
      }
      if (mfaMethods.length === 0) {
        fetchMfaMethods();
      }
    }
  }, [user]);

  const value = {
    user,
    linkedAccounts,
    currentAccount,
    mfaMethods,
    mfaEnabled,
    isLoading,
    login,
    verifyMfaLogin,
    logout,
    refreshToken,
    requireAuth,
    fetchLinkedAccounts,
    switchAccount,
    linkSocialAccount,
    unlinkAccount,
    setPrimaryAccount,
    fetchMfaMethods,
    setupTotp,
    enableTotp,
    disableTotp,
    disableAllMfa,
    getMfaDisablePreview,
    generateBackupCodes,
    getBackupCodeStats,
    getBackupCodeAuditHistory,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};