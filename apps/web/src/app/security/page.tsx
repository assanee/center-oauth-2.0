'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { Alert } from '@/components/ui/Alert';
import MfaSetupModal from '@/components/mfa/MfaSetupModal';

interface MfaMethod {
  id: string;
  type: 'totp' | 'sms' | 'email' | 'backup_codes';
  label?: string;
  isActive: boolean;
  isVerified: boolean;
  createdAt: string;
  lastUsedAt?: string;
}

export default function SecurityPage() {
  const { user, mfaMethods, mfaEnabled, fetchMfaMethods, disableTotp, generateBackupCodes } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showMfaSetup, setShowMfaSetup] = useState(false);
  const [showBackupCodes, setShowBackupCodes] = useState(false);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);

  useEffect(() => {
    if (user) {
      fetchMfaMethods();
    }
  }, [user]);

  const handleDisableMfa = async () => {
    if (!confirm('Are you sure you want to disable two-factor authentication? This will make your account less secure.')) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      await disableTotp();
      setSuccess('Multi-factor authentication has been disabled');
      await fetchMfaMethods();
    } catch (error) {
      setError('Failed to disable MFA. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateBackupCodes = async () => {
    setLoading(true);
    setError('');

    try {
      const codes = await generateBackupCodes();
      setBackupCodes(codes);
      setShowBackupCodes(true);
      setSuccess('New backup codes generated');
    } catch (error) {
      setError('Failed to generate backup codes. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSetupSuccess = () => {
    setShowMfaSetup(false);
    setSuccess('Multi-factor authentication has been enabled successfully');
    fetchMfaMethods();
  };

  const totpMethod = mfaMethods.find(method => method.type === 'totp' && method.isActive);

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <div className="bg-white shadow rounded-lg">
          <div className="px-4 py-5 sm:p-6">
            <h2 className="text-lg font-medium text-gray-900 mb-6">
              🔒 Security Settings
            </h2>

            {error && (
              <Alert type="error" message={error} className="mb-4" />
            )}

            {success && (
              <Alert type="success" message={success} className="mb-4" />
            )}

            {/* Account Overview */}
            <div className="mb-8">
              <h3 className="text-base font-medium text-gray-900 mb-4">Account Overview</h3>
              <div className="bg-gray-50 rounded-lg p-4">
                <dl className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Email</dt>
                    <dd className="text-sm text-gray-900">{user?.email}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Account Status</dt>
                    <dd className="text-sm text-gray-900">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        Active
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-gray-500">Two-Factor Authentication</dt>
                    <dd className="text-sm text-gray-900">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        mfaEnabled
                          ? 'bg-green-100 text-green-800'
                          : 'bg-yellow-100 text-yellow-800'
                      }`}>
                        {mfaEnabled ? '✓ Enabled' : '⚠ Disabled'}
                      </span>
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Two-Factor Authentication */}
            <div className="mb-8">
              <h3 className="text-base font-medium text-gray-900 mb-4">Two-Factor Authentication</h3>

              {!mfaEnabled ? (
                <div className="border border-yellow-200 bg-yellow-50 rounded-lg p-4">
                  <div className="flex">
                    <div className="flex-shrink-0">
                      <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <div className="ml-3 flex-1">
                      <h4 className="text-sm font-medium text-yellow-800">
                        Two-factor authentication is not enabled
                      </h4>
                      <p className="mt-1 text-sm text-yellow-700">
                        Add an extra layer of security to your account by enabling two-factor authentication.
                      </p>
                      <div className="mt-4">
                        <button
                          type="button"
                          onClick={() => setShowMfaSetup(true)}
                          disabled={loading}
                          className="bg-yellow-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-yellow-700 focus:outline-none focus:ring-2 focus:ring-yellow-500 disabled:opacity-50"
                        >
                          Enable Two-Factor Authentication
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* TOTP Method */}
                  {totpMethod && (
                    <div className="border border-green-200 bg-green-50 rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center">
                          <div className="flex-shrink-0">
                            <svg className="h-8 w-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                            </svg>
                          </div>
                          <div className="ml-3">
                            <h4 className="text-sm font-medium text-green-800">
                              📱 Authenticator App (TOTP)
                            </h4>
                            <p className="text-sm text-green-700">
                              {totpMethod.label || 'Authenticator app'} • Last used: {
                                totpMethod.lastUsedAt
                                  ? new Date(totpMethod.lastUsedAt).toLocaleDateString()
                                  : 'Never'
                              }
                            </p>
                          </div>
                        </div>
                        <div className="flex space-x-2">
                          <button
                            type="button"
                            onClick={handleGenerateBackupCodes}
                            disabled={loading}
                            className="bg-blue-600 text-white px-3 py-1 rounded text-sm hover:bg-blue-700 disabled:opacity-50"
                          >
                            Generate Backup Codes
                          </button>
                          <button
                            type="button"
                            onClick={handleDisableMfa}
                            disabled={loading}
                            className="bg-red-600 text-white px-3 py-1 rounded text-sm hover:bg-red-700 disabled:opacity-50"
                          >
                            {loading ? 'Disabling...' : 'Disable'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Recovery Options */}
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <h4 className="text-sm font-medium text-blue-800 mb-2">
                      🔑 Recovery Options
                    </h4>
                    <p className="text-sm text-blue-700 mb-3">
                      Backup codes allow you to access your account if you lose your primary 2FA device.
                    </p>
                    <button
                      type="button"
                      onClick={handleGenerateBackupCodes}
                      disabled={loading}
                      className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                    >
                      {loading ? 'Generating...' : 'Generate New Backup Codes'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Security Recommendations */}
            <div className="mb-8">
              <h3 className="text-base font-medium text-gray-900 mb-4">Security Recommendations</h3>
              <div className="space-y-3">
                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <svg className={`h-5 w-5 ${mfaEnabled ? 'text-green-500' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <div className="ml-3">
                    <p className="text-sm text-gray-900">Enable two-factor authentication</p>
                    <p className="text-sm text-gray-500">Add an extra layer of security to your account</p>
                  </div>
                </div>
                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <svg className="h-5 w-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <div className="ml-3">
                    <p className="text-sm text-gray-900">Use a strong, unique password</p>
                    <p className="text-sm text-gray-500">Your password should be unique to this account</p>
                  </div>
                </div>
                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <div className="ml-3">
                    <p className="text-sm text-gray-900">Regularly review your account activity</p>
                    <p className="text-sm text-gray-500">Check for any suspicious login attempts or activities</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MFA Setup Modal */}
      <MfaSetupModal
        isOpen={showMfaSetup}
        onClose={() => setShowMfaSetup(false)}
        onSuccess={handleMfaSetupSuccess}
      />

      {/* Backup Codes Modal */}
      {showBackupCodes && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50 flex items-center justify-center">
          <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-medium text-gray-900">
                  🔑 Backup Codes
                </h3>
                <button
                  type="button"
                  onClick={() => setShowBackupCodes(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="mb-4">
                <p className="text-sm text-gray-600 mb-4">
                  Save these backup codes in a safe place. Each code can only be used once.
                </p>
                <div className="bg-gray-100 rounded-lg p-4">
                  <div className="grid grid-cols-2 gap-2 text-center">
                    {backupCodes.map((code, index) => (
                      <div key={index} className="font-mono text-sm bg-white rounded p-2 border">
                        {code}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-4">
                <div className="flex">
                  <div className="flex-shrink-0">
                    <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <div className="ml-3">
                    <p className="text-sm text-yellow-700">
                      These codes replace your previous backup codes. Store them securely and don't share them with anyone.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => {
                    const codesText = backupCodes.join('\n');
                    navigator.clipboard.writeText(codesText);
                    setSuccess('Backup codes copied to clipboard');
                  }}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm"
                >
                  Copy Codes
                </button>
                <button
                  type="button"
                  onClick={() => setShowBackupCodes(false)}
                  className="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 text-sm"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}