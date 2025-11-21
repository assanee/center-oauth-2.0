'use client';

import { useState } from 'react';

interface BackupCodesModalProps {
  isOpen: boolean;
  codes: string[];
  onClose: () => void;
}

export default function BackupCodesModal({ isOpen, codes, onClose }: BackupCodesModalProps) {
  const [downloaded, setDownloaded] = useState(false);
  const [copied, setCopied] = useState(false);

  const downloadCodes = () => {
    const content = `MFA Backup Codes - Generated on ${new Date().toLocaleString()}\n\n` +
      codes.map((code, index) => `${index + 1}. ${code}`).join('\n') +
      '\n\n⚠️ IMPORTANT INSTRUCTIONS:\n' +
      '• Save these codes in a secure location\n' +
      '• Each code can only be used once\n' +
      '• Use these codes if you lose access to your authenticator app\n' +
      '• Generate new codes if you run out\n' +
      '• Do not share these codes with anyone';

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-codes-${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setDownloaded(true);
  };

  const copyCodes = async () => {
    const text = codes.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy codes:', err);
    }
  };

  const printCodes = () => {
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>MFA Backup Codes</title>
            <style>
              body { font-family: Arial, sans-serif; padding: 20px; }
              .header { text-align: center; margin-bottom: 30px; }
              .codes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 20px 0; }
              .code { padding: 10px; border: 1px solid #ccc; font-family: monospace; font-size: 16px; }
              .warning { background: #fff3cd; border: 1px solid #ffeaa7; padding: 15px; margin-top: 20px; }
              .date { color: #666; font-size: 12px; }
            </style>
          </head>
          <body>
            <div class="header">
              <h1>🔐 Multi-Factor Authentication</h1>
              <h2>Backup Recovery Codes</h2>
              <div class="date">Generated on ${new Date().toLocaleString()}</div>
            </div>
            <div class="codes">
              ${codes.map((code, index) => `<div class="code">${index + 1}. ${code}</div>`).join('')}
            </div>
            <div class="warning">
              <h3>⚠️ IMPORTANT SECURITY INSTRUCTIONS:</h3>
              <ul>
                <li>Save these codes in a secure location</li>
                <li>Each code can only be used once</li>
                <li>Use these codes if you lose access to your authenticator app</li>
                <li>Generate new codes if you run out</li>
                <li>Do not share these codes with anyone</li>
              </ul>
            </div>
          </body>
        </html>
      `);
      printWindow.document.close();
      printWindow.print();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50 flex items-center justify-center">
      <div className="relative bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4">
        <div className="p-6">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h3 className="text-xl font-medium text-gray-900">🔑 Backup Recovery Codes</h3>
              <p className="text-sm text-gray-600 mt-1">Generated on {new Date().toLocaleString()}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Warning Notice */}
          <div className="bg-red-50 border border-red-200 rounded-md p-4 mb-6">
            <div className="flex">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ml-3">
                <h4 className="text-sm font-medium text-red-800">⚠️ CRITICAL SECURITY NOTICE</h4>
                <div className="mt-2 text-sm text-red-700">
                  <p>Save these codes immediately in a secure location. Each code can only be used once.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Backup Codes Grid */}
          <div className="bg-gray-50 rounded-lg p-4 mb-6">
            <div className="grid grid-cols-2 gap-3">
              {codes.map((code, index) => (
                <div key={index} className="bg-white border border-gray-200 rounded-md p-3 text-center">
                  <span className="text-xs text-gray-500 block">Code {index + 1}</span>
                  <span className="font-mono text-lg font-medium text-gray-900">{code}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
            <button
              type="button"
              onClick={downloadCodes}
              className="btn btn-green text-sm py-2 flex items-center justify-center"
            >
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              {downloaded ? '✅ Downloaded' : '💾 Download'}
            </button>
            <button
              type="button"
              onClick={copyCodes}
              className="btn btn-outline border-blue-600 text-blue-600 hover:bg-blue-50 text-sm py-2 flex items-center justify-center"
            >
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
              {copied ? '✅ Copied' : '📋 Copy'}
            </button>
            <button
              type="button"
              onClick={printCodes}
              className="btn btn-outline border-purple-600 text-purple-600 hover:bg-purple-50 text-sm py-2 flex items-center justify-center"
            >
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              🖨️ Print
            </button>
          </div>

          {/* Instructions */}
          <div className="bg-blue-50 border border-blue-200 rounded-md p-4 mb-6">
            <h4 className="text-sm font-medium text-blue-800 mb-2">📋 How to use backup codes:</h4>
            <ul className="text-sm text-blue-700 space-y-1">
              <li>• Use a backup code when you can't access your authenticator app</li>
              <li>• Enter the code exactly as shown (including the dash if present)</li>
              <li>• Each code works only once - cross it out after use</li>
              <li>• Generate new codes when you have 2 or fewer remaining</li>
              <li>• Store these codes separately from your phone/computer</li>
            </ul>
          </div>

          {/* Storage Recommendations */}
          <div className="bg-gray-50 border border-gray-200 rounded-md p-4 mb-6">
            <h4 className="text-sm font-medium text-gray-800 mb-2">💡 Secure storage recommendations:</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-gray-600">
              <div>
                <p className="font-medium text-green-600">✅ Safe options:</p>
                <ul className="mt-1 space-y-1">
                  <li>• Password manager</li>
                  <li>• Physical safe/vault</li>
                  <li>• Bank safety deposit box</li>
                  <li>• Encrypted cloud storage</li>
                </ul>
              </div>
              <div>
                <p className="font-medium text-red-600">❌ Avoid:</p>
                <ul className="mt-1 space-y-1">
                  <li>• Screenshots on phone</li>
                  <li>• Email to yourself</li>
                  <li>• Unencrypted cloud notes</li>
                  <li>• Writing on sticky notes</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Close Button */}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={!downloaded && !copied}
              className="btn btn-gray"
            >
              {!downloaded && !copied ? 'Save codes first before closing' : 'I have saved my codes securely'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}