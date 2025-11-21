'use client';

import { useState, useEffect } from 'react';
import tokenManager from '../../utils/tokenManager';

interface MfaMethod {
  id: string;
  type: 'totp' | 'sms' | 'email' | 'backup_codes';
  enabled: boolean;
  createdAt: string;
  lastUsedAt?: string;
  name?: string;
}

interface Session {
  id: string;
  deviceName?: string;
  deviceType?: string;
  ipAddress?: string;
  userAgent?: string;
  location?: string;
  current: boolean;
  createdAt: string;
  lastUsedAt: string;
}

interface SecurityEvent {
  id: string;
  type: string;
  description: string;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
}

export default function SecurityPage() {
  const [activeTab, setActiveTab] = useState<'mfa' | 'sessions' | 'events'>('mfa');
  const [mfaMethods, setMfaMethods] = useState<MfaMethod[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [totpSetup, setTotpSetup] = useState<{qrCode?: string; secret?: string; backupCodes?: string[]} | null>(null);

  useEffect(() => {
    loadSecurityData();
  }, [activeTab]);

  const loadSecurityData = async () => {
    setLoading(true);
    try {
      switch (activeTab) {
        case 'mfa':
          await loadMfaMethods();
          break;
        case 'sessions':
          await loadSessions();
          break;
        case 'events':
          await loadSecurityEvents();
          break;
      }
    } catch (error) {
      console.error('Failed to load security data:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadMfaMethods = async () => {
    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/methods`);
      if (response.ok) {
        const data = await response.json();
        setMfaMethods(data);
      }
    } catch (error) {
      console.error('Failed to load MFA methods:', error);
    }
  };

  const loadSessions = async () => {
    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/sessions`);
      if (response.ok) {
        const data = await response.json();
        setSessions(data);
      } else {
        console.error('Failed to load sessions:', response.status);
      }
    } catch (error) {
      console.error('Failed to load sessions:', error);
    }
  };

  const loadSecurityEvents = async () => {
    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/security-events`);
      if (response.ok) {
        const data = await response.json();
        setSecurityEvents(data);
      } else {
        console.error('Failed to load security events:', response.status);
      }
    } catch (error) {
      console.error('Failed to load security events:', error);
    }
  };

  const setupTOTP = async () => {
    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/setup-totp`, {
        method: 'POST'
      });
      if (response.ok) {
        const data = await response.json();
        setTotpSetup(data);
      } else {
        alert('Failed to setup TOTP');
      }
    } catch (error) {
      alert('Error setting up TOTP: ' + error);
    }
  };

  const enableTOTP = async (code: string) => {
    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/enable-totp`, {
        method: 'POST',
        body: JSON.stringify({ token: code }),
        headers: {
          'Content-Type': 'application/json'
        }
      });
      if (response.ok) {
        const data = await response.json();
        alert('TOTP enabled successfully!');
        setTotpSetup(null);
        loadMfaMethods();

        // Generate backup codes after enabling TOTP
        await generateBackupCodes();
      } else {
        const error = await response.json();
        alert('Failed to enable TOTP: ' + error.message);
      }
    } catch (error) {
      alert('Error enabling TOTP: ' + error);
    }
  };

  const disableMFA = async (methodId: string) => {
    if (!confirm('Are you sure you want to disable this MFA method?')) return;

    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/disable-totp`, {
        method: 'POST'
      });
      if (response.ok) {
        alert('MFA method disabled successfully');
        loadMfaMethods();
      } else {
        alert('Failed to disable MFA method');
      }
    } catch (error) {
      alert('Error disabling MFA: ' + error);
    }
  };

  const generateBackupCodes = async () => {
    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/generate-backup-codes`, {
        method: 'POST'
      });
      if (response.ok) {
        const data = await response.json();
        alert(`New backup codes generated:\n${data.backup_codes.join('\n')}\n\nPlease save these codes in a safe place!`);
        loadMfaMethods();
      } else {
        alert('Failed to generate backup codes');
      }
    } catch (error) {
      alert('Error generating backup codes: ' + error);
    }
  };

  const terminateSession = async (sessionId: string) => {
    if (!confirm('Are you sure you want to terminate this session?')) return;

    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/sessions/${sessionId}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        alert('Session terminated successfully');
        loadSessions();
      } else {
        alert('Failed to terminate session');
      }
    } catch (error) {
      alert('Error terminating session: ' + error);
    }
  };

  const terminateAllOtherSessions = async () => {
    if (!confirm('Are you sure you want to terminate all other sessions? This will log you out from all other devices.')) return;

    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/sessions/terminate-others`, {
        method: 'POST'
      });
      if (response.ok) {
        alert('All other sessions terminated successfully');
        loadSessions();
      } else {
        alert('Failed to terminate other sessions');
      }
    } catch (error) {
      alert('Error terminating sessions: ' + error);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Security Settings</h1>
          <p className="mt-2 text-gray-600">Manage your account security and authentication methods</p>
        </div>

        {/* Tabs */}
        <div className="bg-white shadow rounded-lg mb-6">
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex">
              <button
                type="button"
                onClick={() => setActiveTab('mfa')}
                className={`py-3 px-6 border-b-2 font-medium text-sm ${
                  activeTab === 'mfa'
                    ? 'border-green-500 text-green-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                🔐 Multi-Factor Authentication
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sessions')}
                className={`py-3 px-6 border-b-2 font-medium text-sm ${
                  activeTab === 'sessions'
                    ? 'border-green-500 text-green-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                💻 Active Sessions
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('events')}
                className={`py-3 px-6 border-b-2 font-medium text-sm ${
                  activeTab === 'events'
                    ? 'border-green-500 text-green-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                🔍 Security Events
              </button>
            </nav>
          </div>

          <div className="p-6">
            {loading && (
              <div className="flex justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600"></div>
              </div>
            )}

            {/* MFA Tab */}
            {activeTab === 'mfa' && !loading && (
              <div className="space-y-6">
                <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
                  <div className="flex">
                    <div className="flex-shrink-0">
                      <svg className="h-5 w-5 text-blue-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <div className="ml-3">
                      <h3 className="text-sm font-medium text-blue-800">
                        Multi-Factor Authentication (MFA)
                      </h3>
                      <div className="mt-2 text-sm text-blue-700">
                        <p>Add an extra layer of security to your account by requiring a second form of authentication.</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Current MFA Methods */}
                <div>
                  <h3 className="text-lg font-medium text-gray-900 mb-4">Current MFA Methods</h3>
                  {mfaMethods.length === 0 ? (
                    <div className="bg-gray-50 border border-gray-200 rounded-md p-4 text-center">
                      <p className="text-gray-500">No MFA methods configured</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {mfaMethods.map((method) => (
                        <div key={method.id} className="bg-white border border-gray-200 rounded-md p-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center">
                              <div className="mr-3">
                                {method.type === 'totp' && '📱'}
                                {method.type === 'sms' && '💬'}
                                {method.type === 'email' && '📧'}
                                {method.type === 'backup_codes' && '🔑'}
                              </div>
                              <div>
                                <p className="font-medium text-gray-900">
                                  {method.type === 'totp' && 'Authenticator App (TOTP)'}
                                  {method.type === 'sms' && 'SMS Authentication'}
                                  {method.type === 'email' && 'Email Authentication'}
                                  {method.type === 'backup_codes' && 'Backup Codes'}
                                </p>
                                <p className="text-sm text-gray-500">
                                  {method.enabled ? 'Enabled' : 'Disabled'} •
                                  Added {new Date(method.createdAt).toLocaleDateString()}
                                  {method.lastUsedAt && ` • Last used ${new Date(method.lastUsedAt).toLocaleDateString()}`}
                                </p>
                              </div>
                            </div>
                            <div className="flex space-x-2">
                              {method.enabled && (
                                <button
                                  type="button"
                                  onClick={() => disableMFA(method.id)}
                                  className="btn btn-red text-sm"
                                >
                                  Disable
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Add New MFA Method */}
                <div>
                  <h3 className="text-lg font-medium text-gray-900 mb-4">Add New MFA Method</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {!mfaMethods.some(m => m.type === 'totp' && m.enabled) && (
                      <div className="border border-gray-200 rounded-md p-4">
                        <div className="flex items-center mb-3">
                          <span className="text-2xl mr-3">📱</span>
                          <div>
                            <h4 className="font-medium text-gray-900">Authenticator App</h4>
                            <p className="text-sm text-gray-500">Use an app like Google Authenticator</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={setupTOTP}
                          className="btn btn-green text-sm"
                        >
                          Setup TOTP
                        </button>
                      </div>
                    )}

                    {mfaMethods.some(m => m.type === 'totp' && m.enabled) && !mfaMethods.some(m => m.type === 'backup_codes') && (
                      <div className="border border-gray-200 rounded-md p-4">
                        <div className="flex items-center mb-3">
                          <span className="text-2xl mr-3">🔑</span>
                          <div>
                            <h4 className="font-medium text-gray-900">Backup Codes</h4>
                            <p className="text-sm text-gray-500">Recovery codes for when you lose your device</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={generateBackupCodes}
                          className="btn btn-green text-sm"
                        >
                          Generate Codes
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* TOTP Setup Modal */}
                {totpSetup && (
                  <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
                    <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
                      <div className="mt-3">
                        <h3 className="text-lg font-medium text-gray-900 mb-4">Setup Authenticator App</h3>

                        <div className="space-y-4">
                          <div>
                            <p className="text-sm text-gray-600 mb-2">
                              1. Scan this QR code with your authenticator app:
                            </p>
                            {totpSetup.qrCode && (
                              <div className="flex justify-center">
                                <img src={totpSetup.qrCode} alt="TOTP QR Code" className="border rounded" />
                              </div>
                            )}
                          </div>

                          <div>
                            <p className="text-sm text-gray-600 mb-2">
                              2. Or manually enter this secret:
                            </p>
                            <code className="bg-gray-100 px-2 py-1 rounded text-sm break-all">
                              {totpSetup.secret}
                            </code>
                          </div>

                          <div>
                            <p className="text-sm text-gray-600 mb-2">
                              3. Enter the 6-digit code from your app:
                            </p>
                            <input
                              type="text"
                              placeholder="Enter TOTP code"
                              maxLength={6}
                              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500"
                              onKeyPress={(e) => {
                                if (e.key === 'Enter') {
                                  const code = (e.target as HTMLInputElement).value;
                                  if (code.length === 6) {
                                    enableTOTP(code);
                                  }
                                }
                              }}
                            />
                          </div>
                        </div>

                        <div className="flex justify-end space-x-3 mt-6">
                          <button
                            type="button"
                            onClick={() => setTotpSetup(null)}
                            className="btn btn-secondary"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const input = document.querySelector('input[placeholder="Enter TOTP code"]') as HTMLInputElement;
                              if (input && input.value.length === 6) {
                                enableTOTP(input.value);
                              }
                            }}
                            className="btn btn-green"
                          >
                            Enable TOTP
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Sessions Tab */}
            {activeTab === 'sessions' && !loading && (
              <div className="space-y-6">
                <div className="flex justify-between items-center">
                  <h3 className="text-lg font-medium text-gray-900">Active Sessions</h3>
                  {sessions.filter(s => !s.current).length > 0 && (
                    <button
                      type="button"
                      onClick={terminateAllOtherSessions}
                      className="btn btn-red text-sm"
                    >
                      Terminate All Other Sessions
                    </button>
                  )}
                </div>

                {sessions.length === 0 ? (
                  <div className="bg-gray-50 border border-gray-200 rounded-md p-4 text-center">
                    <p className="text-gray-500">No active sessions found</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {sessions.map((session) => (
                      <div key={session.id} className={`border rounded-md p-4 ${session.current ? 'bg-green-50 border-green-200' : 'bg-white border-gray-200'}`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center">
                            <div className="mr-3 text-2xl">
                              {session.deviceType === 'mobile' && '📱'}
                              {session.deviceType === 'desktop' && '💻'}
                              {session.deviceType === 'tablet' && '📟'}
                              {!session.deviceType && '🌐'}
                            </div>
                            <div>
                              <p className="font-medium text-gray-900">
                                {session.deviceName || 'Unknown Device'}
                                {session.current && <span className="ml-2 text-green-600 text-sm">(Current)</span>}
                              </p>
                              <div className="text-sm text-gray-500 space-y-1">
                                {session.ipAddress && <p>IP: {session.ipAddress}</p>}
                                {session.location && <p>Location: {session.location}</p>}
                                <p>Last active: {new Date(session.lastUsedAt).toLocaleString()}</p>
                                <p>Started: {new Date(session.createdAt).toLocaleString()}</p>
                              </div>
                            </div>
                          </div>
                          {!session.current && (
                            <button
                              type="button"
                              onClick={() => terminateSession(session.id)}
                              className="btn btn-red text-sm"
                            >
                              Terminate
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Security Events Tab */}
            {activeTab === 'events' && !loading && (
              <div className="space-y-6">
                <h3 className="text-lg font-medium text-gray-900">Recent Security Events</h3>

                {securityEvents.length === 0 ? (
                  <div className="bg-gray-50 border border-gray-200 rounded-md p-4 text-center">
                    <p className="text-gray-500">No security events found</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {securityEvents.map((event) => (
                      <div key={event.id} className="bg-white border border-gray-200 rounded-md p-4">
                        <div className="flex items-start">
                          <div className="mr-3 mt-1">
                            {event.type.includes('login') && '🔑'}
                            {event.type.includes('mfa') && '🔐'}
                            {event.type.includes('password') && '🔒'}
                            {event.type.includes('session') && '💻'}
                            {!event.type.includes('login') && !event.type.includes('mfa') && !event.type.includes('password') && !event.type.includes('session') && '⚠️'}
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-gray-900">{event.description}</p>
                            <div className="text-sm text-gray-500 mt-1">
                              <p>Time: {new Date(event.createdAt).toLocaleString()}</p>
                              {event.ipAddress && <p>IP Address: {event.ipAddress}</p>}
                              {event.userAgent && <p className="truncate">User Agent: {event.userAgent}</p>}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Back to Home */}
        <div className="text-center">
          <button
            type="button"
            onClick={() => window.close()}
            className="btn btn-secondary"
          >
            ← Back to Home
          </button>
        </div>
      </div>
    </div>
  );
}