import { tokenManager } from './token-manager';

// Authenticated fetch utility with proactive token refresh (NextAuth-style)
export async function authenticatedFetch(url: string, options: RequestInit = {}): Promise<Response> {
  // Get token with proactive refresh (refreshes if expiring soon)
  const accessToken = await tokenManager.getAccessTokenSafe();

  if (!accessToken) {
    throw new Error('No access token available');
  }

  // Add Authorization header
  const headers = {
    ...options.headers,
    'Authorization': `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  let response = await fetch(url, {
    ...options,
    headers,
  });

  // If we get 401, try to refresh token
  if (response.status === 401) {
    const refreshToken = tokenManager.getRefreshToken();

    if (!refreshToken) {
      throw new Error('No refresh token available');
    }

    try {
      // Use centralized token refresh (prevents race conditions)
      await tokenManager.refreshTokens();

      // Retry the original request with new token
      const newAccessToken = tokenManager.getAccessToken();

      if (!newAccessToken) {
        throw new Error('Failed to get new access token');
      }

      response = await fetch(url, {
        ...options,
        headers: {
          ...options.headers,
          'Authorization': `Bearer ${newAccessToken}`,
          'Content-Type': 'application/json',
        },
      });

    } catch (error) {
      // If refresh fails, clear tokens and redirect
      tokenManager.clearTokens();
      window.location.href = '/login';
      throw error;
    }
  }

  return response;
}

// Convenience methods
export const api = {
  get: (url: string, options?: RequestInit) =>
    authenticatedFetch(url, { ...options, method: 'GET' }),

  post: (url: string, data?: any, options?: RequestInit) =>
    authenticatedFetch(url, {
      ...options,
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined
    }),

  put: (url: string, data?: any, options?: RequestInit) =>
    authenticatedFetch(url, {
      ...options,
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined
    }),

  delete: (url: string, options?: RequestInit) =>
    authenticatedFetch(url, { ...options, method: 'DELETE' }),
};