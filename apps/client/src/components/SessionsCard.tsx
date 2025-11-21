'use client';

import { useState, useEffect } from 'react';
import tokenManager from '../utils/tokenManager';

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

export default function SessionsCard() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (expanded) {
      loadSessions();
    }
  }, [expanded]);

  const loadSessions = async () => {
    setLoading(true);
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
    } finally {
      setLoading(false);
    }
  };

  const terminateSession = async (sessionId: string) => {
    if (!confirm('Are you sure you want to terminate this session? You will be logged out from that device.')) {
      return;
    }

    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/sessions/${sessionId}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        setSessions(sessions.filter(s => s.id !== sessionId));
        alert('✅ Session terminated successfully');
      } else {
        alert('❌ Failed to terminate session');
      }
    } catch (error) {
      alert('💥 Error terminating session: ' + error);
    }
  };

  const terminateAllOthers = async () => {
    const otherSessions = sessions.filter(s => !s.current);
    if (otherSessions.length === 0) {
      alert('No other sessions to terminate');
      return;
    }

    if (!confirm(`Are you sure you want to terminate ${otherSessions.length} other session(s)? You will be logged out from all other devices.`)) {
      return;
    }

    try {
      const response = await tokenManager.authenticatedFetch(`${process.env.API_BASE_URL}/auth/sessions/terminate-others`, {
        method: 'POST'
      });

      if (response.ok) {
        setSessions(sessions.filter(s => s.current));
        alert('✅ All other sessions terminated successfully');
      } else {
        alert('❌ Failed to terminate other sessions');
      }
    } catch (error) {
      alert('💥 Error terminating sessions: ' + error);
    }
  };

  const getDeviceIcon = (deviceType?: string) => {
    switch (deviceType) {
      case 'mobile': return '📱';
      case 'tablet': return '📟';
      case 'desktop': return '💻';
      default: return '🌐';
    }
  };

  const formatTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  };

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-medium text-gray-900">💻 Active Sessions</h3>
        <div className="flex items-center space-x-2">
          {loading && (
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
          )}
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="btn btn-outline text-sm py-1 px-3"
          >
            {expanded ? '🔼 Collapse' : '🔽 Show Sessions'}
          </button>
        </div>
      </div>

      {!expanded ? (
        <div className="text-center py-4">
          <p className="text-gray-500 text-sm">Click "Show Sessions" to view and manage your active sessions</p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Quick Actions */}
          {sessions.length > 0 && (
            <>
              <div className="flex justify-between items-center p-3 bg-gray-50 rounded-md">
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    {sessions.length} active session{sessions.length !== 1 ? 's' : ''}
                  </p>
                  <p className="text-xs text-gray-500">
                    {sessions.filter(s => s.current).length} current • {sessions.filter(s => !s.current).length} others
                  </p>
                </div>
                {sessions.filter(s => !s.current).length > 0 && (
                  <button
                    type="button"
                    onClick={terminateAllOthers}
                    className="btn btn-red text-sm py-1 px-3"
                  >
                    🚫 End All Others
                  </button>
                )}
              </div>

              {/* Warning if no current session detected */}
              {sessions.filter(s => s.current).length === 0 && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4">
                  <div className="flex items-start">
                    <div className="flex-shrink-0">
                      <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <div className="ml-3 flex-1">
                      <h4 className="text-sm font-medium text-yellow-800">⚠️ Current session not detected</h4>
                      <div className="mt-2 text-sm text-yellow-700">
                        <p className="mb-2">Your access token does not contain a <code className="bg-yellow-100 px-1 rounded">session_id</code>. This is because you logged in before the session tracking feature was added.</p>
                        <p className="font-medium">To fix this, please:</p>
                        <ol className="list-decimal list-inside ml-2 mt-1 space-y-1">
                          <li><strong>Logout</strong> from this app</li>
                          <li><strong>Login</strong> again via OAuth 2.0</li>
                          <li>Your new token will include session tracking</li>
                        </ol>
                        <p className="mt-2 text-xs">
                          💡 <strong>Alternative:</strong> Wait 15 minutes for your token to expire and auto-refresh. The new token will have session tracking.
                        </p>
                      </div>
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={async () => {
                            if (confirm('This will force refresh your access token. You may need to re-authenticate if the refresh fails. Continue?')) {
                              try {
                                const refreshed = await tokenManager.refreshAccessToken();
                                if (refreshed) {
                                  alert('✅ Token refreshed! Please reload the page.');
                                  window.location.reload();
                                } else {
                                  alert('❌ Token refresh failed. Please logout and login again.');
                                }
                              } catch (error) {
                                alert('❌ Error: ' + error);
                              }
                            }
                          }}
                          className="btn btn-outline text-sm py-1 px-3"
                        >
                          🔄 Force Refresh Token Now
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Sessions List */}
          {sessions.length === 0 ? (
            <div className="text-center py-8">
              <div className="text-4xl mb-2">💻</div>
              <p className="text-gray-500">No active sessions found</p>
              <button
                type="button"
                onClick={loadSessions}
                className="btn btn-outline text-sm mt-2"
              >
                🔄 Refresh
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className={`border rounded-lg p-4 ${
                    session.current
                      ? 'bg-green-50 border-green-200 ring-2 ring-green-100'
                      : 'bg-white border-gray-200'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start space-x-3">
                      <div className="text-2xl">
                        {getDeviceIcon(session.deviceType)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center space-x-2">
                          <p className="font-medium text-gray-900">
                            {session.deviceName || 'Unknown Device'}
                          </p>
                          {session.current && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                              Current
                            </span>
                          )}
                        </div>

                        <div className="mt-1 space-y-1 text-sm text-gray-500">
                          {session.ipAddress && (
                            <div className="flex items-center">
                              <span className="w-4 h-4 mr-1">🌐</span>
                              <span>{session.ipAddress}</span>
                              {session.location && <span className="ml-2">• {session.location}</span>}
                            </div>
                          )}

                          <div className="flex items-center">
                            <span className="w-4 h-4 mr-1">⏰</span>
                            <span>
                              Last active: {formatTimeAgo(session.lastUsedAt)}
                            </span>
                          </div>

                          <div className="flex items-center">
                            <span className="w-4 h-4 mr-1">📅</span>
                            <span>
                              Started: {new Date(session.createdAt).toLocaleDateString()}
                            </span>
                          </div>

                          {session.userAgent && (
                            <div className="flex items-center">
                              <span className="w-4 h-4 mr-1">🔧</span>
                              <span className="truncate max-w-xs" title={session.userAgent}>
                                {session.userAgent}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {!session.current && (
                      <button
                        type="button"
                        onClick={() => terminateSession(session.id)}
                        className="btn btn-red text-sm py-1 px-3 ml-4"
                        title="Terminate this session"
                      >
                        🚫 End
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Security Notice */}
          <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
            <div className="flex">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-blue-400" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ml-3">
                <h4 className="text-sm font-medium text-blue-800">🔒 Security Tips</h4>
                <div className="mt-1 text-sm text-blue-700">
                  <p>Regularly review your active sessions and terminate any you don't recognize. If you see suspicious activity, change your password immediately.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}