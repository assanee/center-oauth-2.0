interface TokenInfo {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
}

interface DecodedToken {
  exp: number;
  iat: number;
  sub: string;
  client_id: string;
  scope: string;
  [key: string]: any;
}

class TokenManager {
  private static instance: TokenManager;
  private refreshPromise: Promise<boolean> | null = null;

  static getInstance(): TokenManager {
    if (!TokenManager.instance) {
      TokenManager.instance = new TokenManager();
    }
    return TokenManager.instance;
  }

  // Decode JWT token without verification (client-side only)
  private decodeToken(token: string): DecodedToken | null {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch (error) {
      console.error('Error decoding token:', error);
      return null;
    }
  }

  // Check if token is expired or will expire soon (within 5 minutes)
  isTokenExpired(token: string): boolean {
    const decoded = this.decodeToken(token);
    if (!decoded) return true;

    const currentTime = Math.floor(Date.now() / 1000);
    const bufferTime = 5 * 60; // 5 minutes buffer
    return decoded.exp <= (currentTime + bufferTime);
  }

  // Get stored access token
  getAccessToken(): string | null {
    return localStorage.getItem('access_token');
  }

  // Get stored refresh token
  getRefreshToken(): string | null {
    return localStorage.getItem('refresh_token');
  }

  // Store tokens
  setTokens(tokenInfo: TokenInfo): void {
    localStorage.setItem('access_token', tokenInfo.access_token);
    if (tokenInfo.refresh_token) {
      localStorage.setItem('refresh_token', tokenInfo.refresh_token);
    }

    // Store expiration time if provided
    if (tokenInfo.expires_in) {
      const expirationTime = Date.now() + (tokenInfo.expires_in * 1000);
      localStorage.setItem('token_expires_at', expirationTime.toString());
    }
  }

  // Clear all tokens
  clearTokens(): void {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('token_expires_at');
    localStorage.removeItem('user');
  }

  // Refresh access token using refresh token
  async refreshAccessToken(): Promise<boolean> {
    // Prevent multiple simultaneous refresh requests
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = this._performRefresh();
    const result = await this.refreshPromise;
    this.refreshPromise = null;
    return result;
  }

  private async _performRefresh(): Promise<boolean> {
    const refreshToken = this.getRefreshToken();

    if (!refreshToken) {
      console.log('No refresh token available');
      return false;
    }

    try {
      const response = await fetch(`${process.env.API_BASE_URL}/oauth/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: process.env.CLIENT_ID,
          client_secret: process.env.CLIENT_SECRET,
        }),
      });

      if (!response.ok) {
        console.error('Token refresh failed:', response.status);
        this.clearTokens();
        return false;
      }

      const tokenData = await response.json();
      this.setTokens(tokenData);

      console.log('Token refreshed successfully');
      return true;
    } catch (error) {
      console.error('Error refreshing token:', error);
      this.clearTokens();
      return false;
    }
  }

  // Get valid access token (refresh if needed)
  async getValidAccessToken(): Promise<string | null> {
    const accessToken = this.getAccessToken();

    if (!accessToken) {
      return null;
    }

    // Check if token is expired or will expire soon
    if (this.isTokenExpired(accessToken)) {
      console.log('Access token is expired, attempting to refresh...');
      const refreshed = await this.refreshAccessToken();

      if (!refreshed) {
        console.log('Failed to refresh token');
        return null;
      }

      return this.getAccessToken();
    }

    return accessToken;
  }

  // Make authenticated API call with automatic token refresh
  async authenticatedFetch(url: string, options: RequestInit = {}): Promise<Response> {
    const token = await this.getValidAccessToken();

    if (!token) {
      throw new Error('No valid access token available');
    }

    const authenticatedOptions: RequestInit = {
      ...options,
      headers: {
        ...options.headers,
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    };

    const response = await fetch(url, authenticatedOptions);

    // If we get 401, try to refresh token once more
    if (response.status === 401) {
      console.log('Received 401, attempting token refresh...');
      const refreshed = await this.refreshAccessToken();

      if (refreshed) {
        const newToken = this.getAccessToken();
        if (newToken) {
          // Retry the request with new token
          authenticatedOptions.headers = {
            ...authenticatedOptions.headers,
            'Authorization': `Bearer ${newToken}`,
          };
          return fetch(url, authenticatedOptions);
        }
      }

      // If refresh failed, clear tokens and throw error
      this.clearTokens();
      throw new Error('Authentication failed');
    }

    return response;
  }

  // Get token information for debugging
  getTokenInfo(): any {
    const accessToken = this.getAccessToken();
    const refreshToken = this.getRefreshToken();

    if (!accessToken) {
      return { error: 'No access token found' };
    }

    const decodedAccess = this.decodeToken(accessToken);
    const decodedRefresh = refreshToken ? this.decodeToken(refreshToken) : null;

    return {
      access_token: {
        preview: `${accessToken.substring(0, 50)}...`,
        length: accessToken.length,
        decoded: decodedAccess,
        expired: this.isTokenExpired(accessToken),
        expires_at: decodedAccess ? new Date(decodedAccess.exp * 1000).toISOString() : null,
      },
      refresh_token: refreshToken ? {
        preview: `${refreshToken.substring(0, 50)}...`,
        length: refreshToken.length,
        decoded: decodedRefresh,
        expires_at: decodedRefresh ? new Date(decodedRefresh.exp * 1000).toISOString() : null,
      } : null,
    };
  }

  // Check if access token has session_id for current session detection
  hasSessionId(): boolean {
    const accessToken = this.getAccessToken();
    if (!accessToken) return false;

    const decoded = this.decodeToken(accessToken);
    return decoded ? !!decoded.session_id : false;
  }

  // Get session_id from current access token
  getSessionId(): string | null {
    const accessToken = this.getAccessToken();
    if (!accessToken) return null;

    const decoded = this.decodeToken(accessToken);
    return decoded?.session_id || null;
  }
}

export default TokenManager.getInstance();