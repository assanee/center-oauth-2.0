'use client';

// API Base URL from environment variable
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/auth-context';
import ProtectedRoute from '@/components/auth/protected-route';

interface UserProfile {
  id: string;
  email: string;
  name: string;
  isEmailVerified: boolean;
  mfaEnabled: boolean;
  createdAt: string;
  lastLoginAt: string;
}

interface MfaMethod {
  id: string;
  type: 'totp' | 'sms' | 'email' | 'backup_codes';
  label?: string;
  isVerified: boolean;
  createdAt: string;
  lastUsedAt?: string;
}

interface OAuthApplication {
  id: string;
  name: string;
  clientId: string;
  clientType: 'public' | 'confidential';
  redirectUris: string[];
  scopes: string[];
  createdAt: string;
  lastUsedAt?: string;
}

export default function ProfilePage() {
  const { user, logout, requireAuth } = useAuth();
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [mfaMethods, setMfaMethods] = useState<MfaMethod[]>([]);
  const [oauthApps, setOAuthApps] = useState<OAuthApplication[]>([]);
  const [activeTab, setActiveTab] = useState<'profile' | 'mfa' | 'apps' | 'settings'>('profile');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // MFA Setup States
  const [totpSetup, setTotpSetup] = useState<{secret: string; qrCode: string; expiresAt: string; ttl: number} | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [showBackupCodes, setShowBackupCodes] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);

  useEffect(() => {
    // Fetch data when component mounts or user changes
    fetchUserData();
  }, [user]);

  // ✅ Countdown timer for TOTP setup expiration
  useEffect(() => {
    if (!totpSetup?.expiresAt) {
      setTimeRemaining(null);
      return;
    }

    const updateTimer = () => {
      const now = new Date().getTime();
      const expiresAt = new Date(totpSetup.expiresAt).getTime();
      const remaining = Math.floor((expiresAt - now) / 1000);

      if (remaining <= 0) {
        // ⏰ หมดเวลา - ปิด modal และแจ้งเตือน
        setTotpSetup(null);
        setTimeRemaining(null);
        alert('TOTP setup expired. Please start again.');
      } else {
        setTimeRemaining(remaining);
      }
    };

    // Update immediately
    updateTimer();

    // Update every second
    const interval = setInterval(updateTimer, 1000);

    return () => clearInterval(interval);
  }, [totpSetup]);

  // ✅ Format time remaining as MM:SS
  const formatTimeRemaining = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  const fetchUserData = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('access_token');
      if (!token) {
        router.push('/login');
        return;
      }

      // Fetch user profile
      const profileResponse = await fetch(`${API_BASE_URL}/oauth/userinfo`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (profileResponse.ok) {
        const profileData = await profileResponse.json();
        setProfile({
          id: profileData.sub,
          email: profileData.email,
          name: profileData.name,
          isEmailVerified: profileData.email_verified || false,
          mfaEnabled: false, // Will be updated from MFA methods
          createdAt: profileData.iat ? new Date(profileData.iat * 1000).toISOString() : '',
          lastLoginAt: new Date().toISOString(),
        });
      } else if (profileResponse.status === 401) {
        // Token is invalid, redirect to login
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        router.push('/login');
        return;
      }

      // Fetch MFA methods
      const mfaResponse = await fetch(`${API_BASE_URL}/auth/mfa/methods`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (mfaResponse.ok) {
        const mfaData = await mfaResponse.json();
        setMfaMethods(mfaData);
        if (profile) {
          setProfile(prev => prev ? {...prev, mfaEnabled: mfaData.length > 0} : prev);
        }
      } else if (mfaResponse.status === 401) {
        // Token is invalid, redirect to login
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        router.push('/login');
        return;
      }

    } catch (err) {
      console.error('Error fetching user data:', err);
      if (err instanceof Error && err.message.includes('Failed to fetch')) {
        // Network error, probably server down - use demo data
        setProfile({
          id: 'demo-user-id',
          email: 'admin@center.com',
          name: 'Demo User',
          isEmailVerified: true,
          mfaEnabled: false,
          createdAt: new Date().toISOString(),
          lastLoginAt: new Date().toISOString(),
        });
      } else {
        setError('Failed to load user data');
      }
    } finally {
      setLoading(false);
    }
  };

  const setupTOTP = async () => {
    try {
      const token = localStorage.getItem('access_token');
      const response = await fetch(`${API_BASE_URL}/auth/mfa/setup-totp`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setTotpSetup(data);
      } else {
        setError('Failed to setup TOTP');
      }
    } catch (err) {
      setError('Error setting up TOTP');
    }
  };

  const enableTOTP = async () => {
    if (!totpCode) {
      setError('Please enter the TOTP code');
      return;
    }

    try {
      const token = localStorage.getItem('access_token');
      const response = await fetch(`${API_BASE_URL}/auth/mfa/enable-totp`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ token: totpCode }),
      });

      if (response.ok) {
        setTotpSetup(null);
        setTotpCode('');
        await fetchUserData(); // Refresh data
        alert('TOTP enabled successfully!');
      } else {
        setError('Invalid TOTP code');
      }
    } catch (err) {
      setError('Error enabling TOTP');
    }
  };

  const generateBackupCodes = async () => {
    try {
      const token = localStorage.getItem('access_token');
      const response = await fetch(`${API_BASE_URL}/auth/mfa/generate-backup-codes`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setBackupCodes(data.backup_codes || data.codes || []);
        setShowBackupCodes(true);
      } else {
        setError('Failed to generate backup codes');
      }
    } catch (err) {
      setError('Error generating backup codes');
    }
  };

  const disableTOTP = async () => {
    if (!confirm('Are you sure you want to disable TOTP authentication?')) {
      return;
    }

    try {
      const token = localStorage.getItem('access_token');
      const response = await fetch(`${API_BASE_URL}/auth/mfa/disable-totp`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        await fetchUserData(); // Refresh data
        alert('TOTP disabled successfully!');
      } else {
        setError('Failed to disable TOTP');
      }
    } catch (err) {
      setError('Error disabling TOTP');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading profile...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600">Failed to load profile</p>
          <button
            onClick={() => window.location.href = '/login'}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 cursor-pointer"
          >
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">User Profile</h1>
              <p className="text-gray-600">{profile.email}</p>
            </div>
            <button
              onClick={logout}
              className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition-colors cursor-pointer"
            >
              Logout
            </button>
          </div>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          <div className="bg-red-50 border border-red-200 rounded-md p-4">
            <p className="text-red-800">{error}</p>
            <button
              onClick={() => setError(null)}
              className="text-red-600 hover:text-red-800 ml-2 cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Tabs */}
        <div className="border-b border-gray-200 mb-8">
          <nav className="-mb-px flex space-x-8">
            {[
              { id: 'profile', name: 'Profile', icon: '👤' },
              { id: 'mfa', name: 'Security (MFA)', icon: '🔐' },
              { id: 'apps', name: 'OAuth Apps', icon: '🔗' },
              { id: 'settings', name: 'Settings', icon: '⚙️' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                } whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm transition-colors cursor-pointer`}
              >
                {tab.icon} {tab.name}
              </button>
            ))}
          </nav>
        </div>

        {/* Profile Tab */}
        {activeTab === 'profile' && (
          <div className="space-y-6">
            <div className="bg-white shadow rounded-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Profile Information</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Name</label>
                  <p className="mt-1 text-lg text-gray-900">{profile.name}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Email</label>
                  <div className="mt-1 flex items-center">
                    <p className="text-lg text-gray-900">{profile.email}</p>
                    {profile.isEmailVerified && (
                      <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        Verified
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">User ID</label>
                  <p className="mt-1 text-sm text-gray-600 font-mono">{profile.id}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Account Created</label>
                  <p className="mt-1 text-sm text-gray-600">
                    {new Date(profile.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Last Login</label>
                  <p className="mt-1 text-sm text-gray-600">
                    {new Date(profile.lastLoginAt).toLocaleString()}
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">MFA Status</label>
                  <span className={`mt-1 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    profile.mfaEnabled
                      ? 'bg-green-100 text-green-800'
                      : 'bg-yellow-100 text-yellow-800'
                  }`}>
                    {profile.mfaEnabled ? '🔒 Enabled' : '⚠️ Disabled'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MFA Tab */}
        {activeTab === 'mfa' && (
          <div className="space-y-6">
            {/* TOTP Section */}
            <div className="bg-white shadow rounded-lg p-6">
              <h2 className="text-xl font-semibold mb-4">🔐 Two-Factor Authentication (TOTP)</h2>

              {mfaMethods.find(m => m.type === 'totp' && m.isVerified) ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 bg-green-50 rounded-lg">
                    <div>
                      <p className="font-medium text-green-800">TOTP is enabled</p>
                      <p className="text-sm text-green-600">
                        Last used: {mfaMethods.find(m => m.type === 'totp')?.lastUsedAt
                          ? new Date(mfaMethods.find(m => m.type === 'totp')!.lastUsedAt!).toLocaleString()
                          : 'Never'
                        }
                      </p>
                    </div>
                    <button
                      onClick={disableTOTP}
                      className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition-colors cursor-pointer"
                    >
                      Disable TOTP
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-gray-600">
                    Secure your account with Time-based One-Time Passwords using apps like Google Authenticator or Authy.
                  </p>

                  {!totpSetup ? (
                    <button
                      onClick={setupTOTP}
                      className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors cursor-pointer"
                    >
                      Setup TOTP
                    </button>
                  ) : (
                    <div className="space-y-4">
                      <div className="p-4 bg-blue-50 rounded-lg">
                        <div className="flex justify-between items-start mb-2">
                          <h3 className="font-medium text-blue-800">Setup Your Authenticator</h3>
                          {timeRemaining !== null && (
                            <div className={`px-3 py-1 rounded-full text-sm font-medium ${
                              timeRemaining < 60 ? 'bg-red-100 text-red-800' :
                              timeRemaining < 300 ? 'bg-yellow-100 text-yellow-800' :
                              'bg-green-100 text-green-800'
                            }`}>
                              ⏱️ {formatTimeRemaining(timeRemaining)}
                            </div>
                          )}
                        </div>
                        <p className="text-sm text-blue-600 mb-4">
                          Scan this QR code with your authenticator app:
                        </p>
                        <img
                          src={totpSetup.qrCode}
                          alt="TOTP QR Code"
                          className="mx-auto mb-4 border rounded"
                        />
                        <p className="text-xs text-blue-600 mb-4">
                          Or enter this secret manually: <code className="bg-blue-100 px-2 py-1 rounded">{totpSetup.secret}</code>
                        </p>
                        <div className="space-y-2">
                          <input
                            type="text"
                            placeholder="Enter 6-digit code"
                            value={totpCode}
                            onChange={(e) => setTotpCode(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            maxLength={6}
                          />
                          <div className="flex space-x-2">
                            <button
                              onClick={enableTOTP}
                              className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 transition-colors cursor-pointer"
                            >
                              Enable TOTP
                            </button>
                            <button
                              onClick={() => setTotpSetup(null)}
                              className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700 transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Backup Codes Section */}
            <div className="bg-white shadow rounded-lg p-6">
              <h2 className="text-xl font-semibold mb-4">🔑 Backup Codes</h2>
              <p className="text-gray-600 mb-4">
                Generate backup codes to access your account if you lose your authenticator device.
              </p>

              <button
                onClick={generateBackupCodes}
                className="px-4 py-2 bg-yellow-600 text-white rounded hover:bg-yellow-700 transition-colors cursor-pointer"
              >
                Generate New Backup Codes
              </button>

              {showBackupCodes && backupCodes && backupCodes.length > 0 && (
                <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <h3 className="font-medium text-yellow-800 mb-2">⚠️ Save These Backup Codes</h3>
                  <p className="text-sm text-yellow-700 mb-4">
                    Each code can only be used once. Store them in a safe place.
                  </p>
                  <div className="grid grid-cols-2 gap-2 mb-4">
                    {backupCodes.map((code, index) => (
                      <code key={index} className="bg-yellow-100 px-3 py-2 rounded text-sm font-mono">
                        {code}
                      </code>
                    ))}
                  </div>
                  <button
                    onClick={() => setShowBackupCodes(false)}
                    className="text-sm text-yellow-700 hover:text-yellow-800 cursor-pointer"
                  >
                    I've saved these codes
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* OAuth Apps Tab */}
        {activeTab === 'apps' && (
          <div className="space-y-6">
            <div className="bg-white shadow rounded-lg p-6">
              <h2 className="text-xl font-semibold mb-4">🔗 OAuth Applications</h2>
              <p className="text-gray-600 mb-4">
                Manage applications that have access to your account.
              </p>

              <div className="text-center text-gray-500 py-8">
                <p>No OAuth applications found.</p>
                <p className="text-sm">Applications you authorize will appear here.</p>
              </div>
            </div>
          </div>
        )}

        {/* Settings Tab */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            <div className="bg-white shadow rounded-lg p-6">
              <h2 className="text-xl font-semibold mb-4">⚙️ Account Settings</h2>

              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-medium mb-2">Privacy</h3>
                  <div className="space-y-2">
                    <label className="flex items-center">
                      <input type="checkbox" className="mr-2" defaultChecked />
                      <span className="text-sm">Allow third-party applications to access my profile</span>
                    </label>
                    <label className="flex items-center">
                      <input type="checkbox" className="mr-2" defaultChecked />
                      <span className="text-sm">Send security notifications</span>
                    </label>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-medium mb-2">Danger Zone</h3>
                  <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                    <h4 className="font-medium text-red-800 mb-2">Delete Account</h4>
                    <p className="text-sm text-red-600 mb-4">
                      Permanently delete your account and all associated data. This action cannot be undone.
                    </p>
                    <button className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition-colors cursor-pointer">
                      Delete Account
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
    </ProtectedRoute>
  );
}