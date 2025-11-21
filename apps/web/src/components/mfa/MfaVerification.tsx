'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { Alert } from '../ui/Alert';

interface MfaVerificationProps {
  mfaToken: string;
  onVerificationSuccess: (data?: any) => void;
  onCancel?: () => void;
  allowBackupCodes?: boolean;
}

export default function MfaVerification({
  mfaToken,
  onVerificationSuccess,
  onCancel,
  allowBackupCodes = true
}: MfaVerificationProps) {
  const [mfaCode, setMfaCode] = useState('');
  const [mfaType, setMfaType] = useState<'totp' | 'backup_code'>('totp');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { verifyMfaLogin } = useAuth();

  const handleVerifyMfa = async () => {
    if (!mfaCode.trim()) {
      setError('Please enter the verification code');
      return;
    }

    if (mfaType === 'totp' && mfaCode.length !== 6) {
      setError('TOTP code must be 6 digits');
      return;
    }

    if (mfaType === 'backup_code' && !mfaCode.match(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/) && mfaCode.length < 8) {
      setError('Please enter a valid backup code (XXXX-XXXX format)');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await verifyMfaLogin(mfaToken, mfaCode, mfaType);
      onVerificationSuccess();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Invalid verification code');
    } finally {
      setLoading(false);
    }
  };

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;

    if (mfaType === 'totp') {
      // Only allow numbers for TOTP, max 6 digits
      const numericValue = value.replace(/\D/g, '').slice(0, 6);
      setMfaCode(numericValue);
    } else {
      // For backup codes, allow alphanumeric and dash, format as XXXX-XXXX
      const cleanValue = value.replace(/[^A-Za-z0-9-]/g, '').toUpperCase();

      // Auto-format as XXXX-XXXX
      let formattedValue = cleanValue.replace(/-/g, ''); // Remove existing dashes
      if (formattedValue.length > 4) {
        formattedValue = formattedValue.slice(0, 4) + '-' + formattedValue.slice(4, 8);
      }
      formattedValue = formattedValue.slice(0, 9); // Max 9 characters (XXXX-XXXX)

      setMfaCode(formattedValue);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !loading && mfaCode.trim()) {
      handleVerifyMfa();
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-md p-6 max-w-md mx-auto">
      <div className="text-center mb-6">
        <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>
        <h2 className="text-xl font-semibold text-gray-900 mb-2">
          Two-Factor Authentication Required
        </h2>
        <p className="text-gray-600 text-sm">
          Please enter your verification code to continue
        </p>
      </div>

      {error && (
        <Alert
          type="error"
          message={error}
          className="mb-4"
        />
      )}

      <div className="space-y-4">
        {/* MFA Type Selector */}
        <div className="flex space-x-4">
          <label className="flex items-center">
            <input
              type="radio"
              value="totp"
              checked={mfaType === 'totp'}
              onChange={(e) => {
                setMfaType(e.target.value as 'totp');
                setMfaCode('');
                setError('');
              }}
              className="text-blue-600 focus:ring-blue-500"
            />
            <span className="ml-2 text-sm font-medium text-gray-700">
              📱 Authenticator App
            </span>
          </label>

          {allowBackupCodes && (
            <label className="flex items-center">
              <input
                type="radio"
                value="backup_code"
                checked={mfaType === 'backup_code'}
                onChange={(e) => {
                  setMfaType(e.target.value as 'backup_code');
                  setMfaCode('');
                  setError('');
                }}
                className="text-blue-600 focus:ring-blue-500"
              />
              <span className="ml-2 text-sm font-medium text-gray-700">
                🔑 Backup Code
              </span>
            </label>
          )}
        </div>

        {/* Input Field */}
        <div>
          <label htmlFor="mfa-code" className="block text-sm font-medium text-gray-700 mb-2">
            {mfaType === 'totp' ? 'Enter 6-digit code from your authenticator app:' : 'Enter backup code:'}
          </label>
          <input
            id="mfa-code"
            type="text"
            value={mfaCode}
            onChange={handleCodeChange}
            onKeyPress={handleKeyPress}
            placeholder={mfaType === 'totp' ? '000000' : 'A1B2-C3D4'}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-center text-lg font-mono"
            autoComplete="off"
            autoFocus
            disabled={loading}
          />
          {mfaType === 'totp' && (
            <p className="text-xs text-gray-500 mt-1 text-center">
              Code changes every 30 seconds
            </p>
          )}
          {mfaType === 'backup_code' && (
            <p className="text-xs text-gray-500 mt-1 text-center">
              Format: XXXX-XXXX (dash will be added automatically)
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex space-x-3">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={handleVerifyMfa}
            disabled={loading || !mfaCode.trim()}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Verifying...' : 'Verify'}
          </button>
        </div>
      </div>

      {/* Help Text */}
      <div className="mt-6 text-center">
        <p className="text-xs text-gray-500">
          Having trouble?{' '}
          {allowBackupCodes && mfaType === 'totp' && (
            <button
              type="button"
              onClick={() => {
                setMfaType('backup_code');
                setMfaCode('');
                setError('');
              }}
              className="text-blue-600 hover:underline"
            >
              Use a backup code instead
            </button>
          )}
          {mfaType === 'backup_code' && (
            <button
              type="button"
              onClick={() => {
                setMfaType('totp');
                setMfaCode('');
                setError('');
              }}
              className="text-blue-600 hover:underline"
            >
              Use authenticator app instead
            </button>
          )}
        </p>
      </div>
    </div>
  );
}