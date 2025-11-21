'use client';

import { useState } from 'react';
import tokenManager from '../utils/tokenManager';
import BackupCodesModal from './BackupCodesModal';

interface MfaSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function MfaSetupModal({ isOpen, onClose, onSuccess }: MfaSetupModalProps) {
  const [step, setStep] = useState<'setup' | 'verify'>('setup');
  const [setupData, setSetupData] = useState<{ secret: string; qrCode: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showBackupCodes, setShowBackupCodes] = useState(false);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);

  const setupTOTP = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/setup-totp`, {
        method: 'POST'
      });

      if (response.ok) {
        const data = await response.json();
        setSetupData(data);
        setStep('verify');
      } else {
        const errorData = await response.json();
        setError(errorData.message || 'Failed to setup TOTP');
      }
    } catch (err) {
      setError('Error setting up TOTP: ' + err);
    } finally {
      setLoading(false);
    }
  };

  const enableTOTP = async () => {
    if (totpCode.length !== 6) {
      setError('Please enter a valid 6-digit code');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/enable-totp`, {
        method: 'POST',
        body: JSON.stringify({ token: totpCode }),
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        // Generate backup codes
        const backupResponse = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/mfa/generate-backup-codes`, {
          method: 'POST'
        });

        if (backupResponse.ok) {
          const backupData = await backupResponse.json();
          setBackupCodes(backupData.backup_codes);
          setShowBackupCodes(true);
          onSuccess();
        } else {
          onSuccess();
          handleClose();
        }
      } else {
        const errorData = await response.json();
        setError(errorData.message || 'Invalid TOTP code');
      }
    } catch (err) {
      setError('Error enabling TOTP: ' + err);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setStep('setup');
    setSetupData(null);
    setTotpCode('');
    setError('');
    setShowBackupCodes(false);
    setBackupCodes([]);
    onClose();
  };

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 6);
    setTotpCode(value);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50 flex items-center justify-center">
      <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        <div className="p-6">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-medium text-gray-900">
              {step === 'setup' ? '🔐 Setup Multi-Factor Authentication' : '📱 Verify Your Authenticator'}
            </h3>
            <button
              type="button"
              onClick={handleClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {error && (
            <div className="mb-4 bg-red-50 border border-red-200 rounded-md p-3">
              <div className="flex">
                <div className="flex-shrink-0">
                  <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="ml-3">
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              </div>
            </div>
          )}

          {step === 'setup' && (
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
                <div className="flex">
                  <div className="flex-shrink-0">
                    <svg className="h-5 w-5 text-blue-400" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <div className="ml-3">
                    <h4 className="text-sm font-medium text-blue-800">What is Multi-Factor Authentication?</h4>
                    <div className="mt-2 text-sm text-blue-700">
                      <p>MFA adds an extra layer of security by requiring a second form of authentication beyond your password.</p>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-medium text-gray-900 mb-2">Setup Requirements:</h4>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li className="flex items-center">
                    <svg className="w-4 h-4 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    Authenticator app (Google Authenticator, Authy, etc.)
                  </li>
                  <li className="flex items-center">
                    <svg className="w-4 h-4 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    Smartphone or tablet
                  </li>
                  <li className="flex items-center">
                    <svg className="w-4 h-4 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    Camera for QR code scanning (optional)
                  </li>
                </ul>
              </div>

              <div className="flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={handleClose}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={setupTOTP}
                  disabled={loading}
                  className="btn btn-green"
                >
                  {loading ? 'Setting up...' : 'Start Setup'}
                </button>
              </div>
            </div>
          )}

          {step === 'verify' && setupData && (
            <div className="space-y-6">
              <div className="text-center">
                <h4 className="font-medium text-gray-900 mb-4">Scan QR Code</h4>
                <div className="bg-white p-4 rounded-lg border-2 border-gray-200 inline-block">
                  <img
                    src={setupData.qrCode}
                    alt="TOTP QR Code"
                    className="w-48 h-48 mx-auto"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <h5 className="font-medium text-gray-900 mb-2">📱 Steps to setup:</h5>
                  <ol className="text-sm text-gray-600 space-y-1">
                    <li>1. Open your authenticator app</li>
                    <li>2. Tap "Add account" or "+" button</li>
                    <li>3. Scan the QR code above</li>
                    <li>4. Enter the 6-digit code below</li>
                  </ol>
                </div>

                <div>
                  <h5 className="font-medium text-gray-900 mb-2">🔑 Manual entry (if QR scan fails):</h5>
                  <div className="bg-gray-100 p-3 rounded border">
                    <code className="text-sm break-all">{setupData.secret}</code>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="totp-code" className="block text-sm font-medium text-gray-700 mb-2">
                  Enter 6-digit code from your authenticator app:
                </label>
                <input
                  id="totp-code"
                  type="text"
                  value={totpCode}
                  onChange={handleCodeChange}
                  placeholder="000000"
                  maxLength={6}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 text-center text-lg font-mono"
                  autoComplete="off"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Code changes every 30 seconds
                </p>
              </div>

              <div className="flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setStep('setup')}
                  className="btn btn-secondary"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={enableTOTP}
                  disabled={loading || totpCode.length !== 6}
                  className="btn btn-green"
                >
                  {loading ? 'Verifying...' : 'Enable MFA'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Backup Codes Modal */}
      <BackupCodesModal
        isOpen={showBackupCodes}
        codes={backupCodes}
        onClose={() => {
          setShowBackupCodes(false);
          handleClose();
        }}
      />
    </div>
  );
}