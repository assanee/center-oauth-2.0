'use client';

import { useState, useEffect } from 'react';
import tokenManager from '../utils/tokenManager';
import BackupCodesModal from './BackupCodesModal';

interface MfaMethod {
  id: string;
  type: 'totp' | 'sms' | 'email' | 'backup_codes';
  isActive: boolean;
  isVerified: boolean;
  createdAt: string;
  lastUsedAt?: string;
  label?: string;
}

interface MfaStatusCardProps {
  onSetupClick: () => void;
  refreshTrigger?: number;
}

export default function MfaStatusCard({ onSetupClick, refreshTrigger = 0 }: MfaStatusCardProps) {
  const [mfaMethods, setMfaMethods] = useState<MfaMethod[]>([]);
  const [loading, setLoading] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [showVerify, setShowVerify] = useState(false);
  const [showBackupCodes, setShowBackupCodes] = useState(false);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);

  useEffect(() => {
    loadMfaMethods();
  }, [refreshTrigger]);

  const loadMfaMethods = async () => {
    setLoading(true);
    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/methods`);
      if (response.ok) {
        const data = await response.json();
        console.log('MFA Methods loaded:', data); // Debug log
        setMfaMethods(data);
      } else {
        console.error('Failed to load MFA methods:', response.status);
      }
    } catch (error) {
      console.error('Failed to load MFA methods:', error);
    } finally {
      setLoading(false);
    }
  };

  const verifyTOTP = async () => {
    if (verifyCode.length !== 6) {
      alert('Please enter a valid 6-digit code');
      return;
    }

    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/verify-totp`, {
        method: 'POST',
        body: JSON.stringify({ token: verifyCode }),
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        if (data.verified) {
          alert('✅ MFA verification successful!');
        } else {
          alert('❌ Invalid MFA code');
        }
      } else {
        alert('❌ MFA verification failed');
      }
    } catch (error) {
      alert('💥 Error verifying MFA: ' + error);
    } finally {
      setVerifyCode('');
      setShowVerify(false);
    }
  };

  const disableMFA = async () => {
    if (!confirm('Are you sure you want to disable MFA? This will reduce your account security.')) {
      return;
    }

    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/disable-totp`, {
        method: 'POST'
      });

      if (response.ok) {
        alert('🔓 MFA disabled successfully');
        loadMfaMethods();
      } else {
        alert('❌ Failed to disable MFA');
      }
    } catch (error) {
      alert('💥 Error disabling MFA: ' + error);
    }
  };

  const generateBackupCodes = async () => {
    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/generate-backup-codes`, {
        method: 'POST'
      });

      if (response.ok) {
        const data = await response.json();
        setBackupCodes(data.backup_codes);
        setShowBackupCodes(true);
        loadMfaMethods();
      } else {
        alert('❌ Failed to generate backup codes');
      }
    } catch (error) {
      alert('💥 Error generating backup codes: ' + error);
    }
  };

  const totpMethod = mfaMethods.find(m => m.type === 'totp' && m.isActive && m.isVerified);
  const backupCodesMethod = mfaMethods.find(m => m.type === 'backup_codes' && m.isActive);
  const mfaEnabled = totpMethod !== undefined;

  // Debug logs
  console.log('All MFA methods:', mfaMethods);
  console.log('TOTP method found:', totpMethod);
  console.log('MFA enabled:', mfaEnabled);

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-medium text-gray-900">
          🔐 Multi-Factor Authentication
          {mfaEnabled && (
            <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
              ✅ ENABLED
            </span>
          )}
        </h3>
        {loading && (
          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-green-600"></div>
        )}
      </div>

      {mfaEnabled ? (
        <div className="space-y-4">
          {/* MFA Status */}
          <div className="bg-green-50 border border-green-200 rounded-md p-3">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-green-400" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ml-3">
                <p className="text-sm font-medium text-green-800">MFA is enabled and active</p>
                <p className="text-xs text-green-600">
                  Enabled: {new Date(totpMethod!.createdAt).toLocaleDateString()}
                  {totpMethod!.lastUsedAt && ` • Last used: ${new Date(totpMethod!.lastUsedAt).toLocaleDateString()}`}
                  {backupCodesMethod && ` • Backup codes available`}
                </p>
              </div>
            </div>
          </div>

          {/* Quick Verify */}
          <div className="space-y-3">
            {!showVerify ? (
              <button
                type="button"
                onClick={() => setShowVerify(true)}
                className="w-full btn btn-outline border-green-600 text-green-600 hover:bg-green-50 text-sm py-2"
              >
                📱 Test MFA Code
              </button>
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  maxLength={6}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 text-center"
                />
                <div className="flex space-x-2">
                  <button
                    type="button"
                    onClick={verifyTOTP}
                    disabled={verifyCode.length !== 6}
                    className="flex-1 btn btn-green text-sm"
                  >
                    Verify
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowVerify(false);
                      setVerifyCode('');
                    }}
                    className="flex-1 btn btn-secondary text-sm"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Management Options */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={generateBackupCodes}
                className="btn btn-outline border-blue-600 text-blue-600 hover:bg-blue-50 text-xs py-1"
              >
                🔑 Generate Backup Codes
                {backupCodesMethod && (
                  <span className="block text-xs text-blue-500">
                    (Available)
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={disableMFA}
                className="btn btn-outline border-red-600 text-red-600 hover:bg-red-50 text-xs py-1"
              >
                🔓 Disable MFA
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* MFA Not Setup */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-md p-3">
            <div className="flex">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ml-3">
                <h4 className="text-sm font-medium text-yellow-800">MFA not enabled</h4>
                <p className="text-sm text-yellow-700 mt-1">
                  Secure your account with an extra layer of protection
                </p>
              </div>
            </div>
          </div>

          {/* Benefits */}
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-gray-900">Benefits of MFA:</h4>
            <ul className="text-sm text-gray-600 space-y-1">
              <li className="flex items-center">
                <svg className="w-4 h-4 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Protects against password breaches
              </li>
              <li className="flex items-center">
                <svg className="w-4 h-4 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Prevents unauthorized access
              </li>
              <li className="flex items-center">
                <svg className="w-4 h-4 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Industry standard security
              </li>
            </ul>
          </div>

          {/* Setup Button */}
          <button
            type="button"
            onClick={onSetupClick}
            className="w-full btn btn-green text-sm py-2"
          >
            🛡️ Enable MFA Protection
          </button>
        </div>
      )}

      {/* Backup Codes Modal */}
      <BackupCodesModal
        isOpen={showBackupCodes}
        codes={backupCodes}
        onClose={() => setShowBackupCodes(false)}
      />
    </div>
  );
}