'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { Alert } from '../ui/Alert';

interface BackupCodeStats {
  total: number;
  remaining: number;
  used: number;
  lastUsed?: Date;
  lastGenerated?: Date;
  lowCount: boolean;
  exhausted: boolean;
}

interface UsageHistory {
  id: string;
  usedAt: Date;
  generatedAt: Date;
  ipAddress: string;
  userAgent: string;
  status: string;
}

export default function BackupCodeDashboard() {
  const { getBackupCodeStats, getBackupCodeAuditHistory, generateBackupCodes, disableTotp, disableAllMfa, getMfaDisablePreview } = useAuth();
  const [stats, setStats] = useState<BackupCodeStats | null>(null);
  const [history, setHistory] = useState<UsageHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [showDisableWarning, setShowDisableWarning] = useState(false);
  const [disablePreview, setDisablePreview] = useState<any>(null);
  const [disabling, setDisabling] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [statsData, historyData] = await Promise.all([
        getBackupCodeStats(),
        getBackupCodeAuditHistory()
      ]);

      setStats(statsData);
      setHistory(historyData.usage_history);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load backup code data');
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerate = async () => {
    try {
      setRegenerating(true);
      await generateBackupCodes();
      await loadData(); // Refresh data
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate backup codes');
    } finally {
      setRegenerating(false);
    }
  };

  const handleDisableMfa = async () => {
    try {
      setShowDisableWarning(true);
      const preview = await getMfaDisablePreview();
      setDisablePreview(preview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get disable preview');
    }
  };

  const confirmDisableMfa = async () => {
    try {
      setDisabling(true);
      const result = await disableAllMfa();
      setShowDisableWarning(false);
      setDisablePreview(null);
      await loadData(); // Refresh data
      setError(''); // Clear any previous errors
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disable MFA');
    } finally {
      setDisabling(false);
    }
  };

  const cancelDisableMfa = () => {
    setShowDisableWarning(false);
    setDisablePreview(null);
  };

  const formatDate = (date: Date | string | undefined) => {
    if (!date) return 'Never';
    const d = new Date(date);
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString();
  };

  const getStatusColor = (stats: BackupCodeStats) => {
    if (stats.exhausted) return 'bg-red-100 border-red-200 text-red-800';
    if (stats.lowCount) return 'bg-yellow-100 border-yellow-200 text-yellow-800';
    return 'bg-green-100 border-green-200 text-green-800';
  };

  const getStatusText = (stats: BackupCodeStats) => {
    if (stats.exhausted) return '🚨 All backup codes used';
    if (stats.lowCount) return '⚠️ Low backup codes remaining';
    return '✅ Backup codes healthy';
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/4 mb-4"></div>
          <div className="space-y-3">
            <div className="h-3 bg-gray-200 rounded"></div>
            <div className="h-3 bg-gray-200 rounded w-5/6"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg shadow-md p-6">
        <Alert type="error" message={error} />
        <button
          onClick={loadData}
          className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!stats) return null;

  return (
    <div className="bg-white rounded-lg shadow-md overflow-hidden">
      {/* Header */}
      <div className="bg-gray-50 px-6 py-4 border-b">
        <h3 className="text-lg font-semibold text-gray-900">🔑 Backup Codes Security Dashboard</h3>
        <p className="text-sm text-gray-600 mt-1">
          Enterprise-grade backup code management and monitoring
        </p>
      </div>

      {/* Status Overview */}
      <div className="p-6 space-y-6">
        {/* Alert Banner */}
        <div className={`p-4 rounded-lg border-2 ${getStatusColor(stats)}`}>
          <div className="flex items-center justify-between">
            <span className="font-medium">{getStatusText(stats)}</span>
            <span className="text-sm">
              {stats.remaining}/{stats.total} codes remaining
            </span>
          </div>
        </div>

        {/* Statistics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-blue-50 rounded-lg p-4">
            <div className="text-2xl font-bold text-blue-600">{stats.remaining}</div>
            <div className="text-sm text-blue-800">Available Codes</div>
          </div>
          <div className="bg-red-50 rounded-lg p-4">
            <div className="text-2xl font-bold text-red-600">{stats.used}</div>
            <div className="text-sm text-red-800">Used Codes</div>
          </div>
          <div className="bg-green-50 rounded-lg p-4">
            <div className="text-2xl font-bold text-green-600">{stats.total}</div>
            <div className="text-sm text-green-800">Total Generated</div>
          </div>
        </div>

        {/* Timestamps */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <div className="font-medium text-gray-700">Last Generated:</div>
            <div className="text-gray-600">{formatDate(stats.lastGenerated)}</div>
          </div>
          <div>
            <div className="font-medium text-gray-700">Last Used:</div>
            <div className="text-gray-600">{formatDate(stats.lastUsed)}</div>
          </div>
        </div>

        {/* Security Recommendations */}
        <div className="bg-gray-50 rounded-lg p-4">
          <h4 className="font-medium text-gray-900 mb-2">🛡️ Security Recommendations:</h4>
          <ul className="text-sm text-gray-600 space-y-1">
            {stats.exhausted && (
              <li className="text-red-600">• ⚠️ Generate new backup codes immediately</li>
            )}
            {stats.lowCount && (
              <li className="text-yellow-600">• 🔄 Consider regenerating backup codes soon</li>
            )}
            <li>• 📱 Store codes in a secure password manager</li>
            <li>• 🔒 Each code can only be used once</li>
            <li>• 📊 Monitor usage patterns for suspicious activity</li>
          </ul>
        </div>

        {/* Action Buttons */}
        <div className="flex space-x-3">
          <button
            onClick={handleRegenerate}
            disabled={regenerating}
            className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {regenerating ? 'Generating...' : '🔄 Regenerate Codes'}
          </button>
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
          >
            {showHistory ? '📊 Hide' : '📋 Show'} Usage History
          </button>
          <button
            onClick={handleDisableMfa}
            className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
          >
            🚨 Disable All MFA
          </button>
        </div>

        {/* Usage History */}
        {showHistory && (
          <div className="border-t pt-6">
            <h4 className="font-medium text-gray-900 mb-4">📋 Usage History & Audit Trail</h4>
            {history.length === 0 ? (
              <p className="text-gray-500 text-sm italic">No backup codes have been used yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                        Used At
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                        IP Address
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                        Device
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {history.map((record) => (
                      <tr key={record.id} className="hover:bg-gray-50">
                        <td className="px-4 py-2 text-sm text-gray-900">
                          {formatDate(record.usedAt)}
                        </td>
                        <td className="px-4 py-2 text-sm text-gray-600">
                          {record.ipAddress}
                        </td>
                        <td className="px-4 py-2 text-sm text-gray-600 truncate max-w-xs">
                          {record.userAgent}
                        </td>
                        <td className="px-4 py-2">
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                            ✅ {record.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Enterprise Features Notice */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-start">
            <div className="flex-shrink-0">
              <svg className="h-5 w-5 text-blue-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="ml-3">
              <h4 className="text-sm font-medium text-blue-800">🏢 Enterprise Security Features</h4>
              <div className="mt-2 text-sm text-blue-700">
                <ul className="list-disc list-inside space-y-1">
                  <li>🔐 Bcrypt hashing with cost factor 12</li>
                  <li>🚫 Rate limiting (5 attempts per 5 minutes)</li>
                  <li>📊 Comprehensive audit logging</li>
                  <li>⚡ 64-bit cryptographic entropy (NIST compliant)</li>
                  <li>🔍 Suspicious activity monitoring</li>
                  <li>📱 Device and IP tracking</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MFA Disable Warning Dialog */}
      {showDisableWarning && disablePreview && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <div className="flex items-center mb-4">
                <div className="flex-shrink-0">
                  <svg className="h-6 w-6 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.732 18.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                </div>
                <h3 className="ml-3 text-lg font-medium text-gray-900">🚨 Disable All MFA</h3>
              </div>

              <div className="mb-6">
                <p className="text-sm text-gray-600 mb-4">
                  {disablePreview.security_impact}
                </p>

                {/* Warnings */}
                {disablePreview.warnings.length > 0 && (
                  <div className="mb-4">
                    <h4 className="text-sm font-medium text-red-800 mb-2">⚠️ Critical Warnings:</h4>
                    <ul className="text-sm text-red-700 space-y-1">
                      {disablePreview.warnings.map((warning: string, index: number) => (
                        <li key={index}>• {warning}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* What will be removed */}
                <div className="mb-4">
                  <h4 className="text-sm font-medium text-gray-800 mb-2">🗑️ Will Remove:</h4>
                  <div className="text-sm text-gray-600 space-y-1">
                    {disablePreview.preview.totp > 0 && <div>• {disablePreview.preview.totp} TOTP method(s)</div>}
                    {disablePreview.preview.backupCodes > 0 && <div>• {disablePreview.preview.backupCodes} backup code(s)</div>}
                    {disablePreview.preview.sms > 0 && <div>• {disablePreview.preview.sms} SMS method(s)</div>}
                    {disablePreview.preview.email > 0 && <div>• {disablePreview.preview.email} email method(s)</div>}
                  </div>
                </div>

                {/* Recommendations */}
                {disablePreview.recommendations.length > 0 && (
                  <div className="mb-4">
                    <h4 className="text-sm font-medium text-blue-800 mb-2">💡 Recommendations:</h4>
                    <ul className="text-sm text-blue-700 space-y-1">
                      {disablePreview.recommendations.map((rec: string, index: number) => (
                        <li key={index}>• {rec}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="flex space-x-3">
                <button
                  onClick={cancelDisableMfa}
                  className="flex-1 px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDisableMfa}
                  disabled={disabling}
                  className="flex-1 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {disabling ? 'Disabling...' : 'Confirm Disable'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}