// Token refresh manager with proactive refresh (NextAuth-style)
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

// Refresh token if it will expire in less than 5 minutes
const REFRESH_THRESHOLD_SECONDS = 5 * 60; // 5 minutes

interface DecodedToken {
  exp: number;
  iat: number;
  [key: string]: any;
}

class TokenManager {
  private refreshPromise: Promise<void> | null = null;
  private isRefreshing = false;

  /**
   * Get current access token
   */
  getAccessToken(): string | null {
    return localStorage.getItem('access_token');
  }

  /**
   * Get current refresh token
   */
  getRefreshToken(): string | null {
    return localStorage.getItem('refresh_token');
  }

  /**
   * Decode JWT token without verification
   */
  private decodeToken(token: string): DecodedToken | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;

      const payload = JSON.parse(atob(parts[1]));
      return payload;
    } catch (error) {
      console.error('Failed to decode token:', error);
      return null;
    }
  }

  /**
   * Check if token will expire soon
   * Returns true if token expires in less than REFRESH_THRESHOLD_SECONDS
   */
  willExpireSoon(token: string): boolean {
    const decoded = this.decodeToken(token);
    if (!decoded || !decoded.exp) return true;

    const now = Math.floor(Date.now() / 1000);
    const expiresIn = decoded.exp - now;

    const willExpire = expiresIn < REFRESH_THRESHOLD_SECONDS;

    if (willExpire) {
      console.log(`⏰ Token will expire soon: ${expiresIn}s remaining (threshold: ${REFRESH_THRESHOLD_SECONDS}s)`);
    }

    return willExpire;
  }

  /**
   * Check if token is already expired
   */
  isExpired(token: string): boolean {
    const decoded = this.decodeToken(token);
    if (!decoded || !decoded.exp) return true;

    const now = Math.floor(Date.now() / 1000);
    return decoded.exp <= now;
  }

  /**
   * Get token with proactive refresh (NextAuth-style)
   * Automatically refreshes if token will expire soon
   */
  async getAccessTokenSafe(): Promise<string | null> {
    const accessToken = this.getAccessToken();

    if (!accessToken) {
      return null;
    }

    // Check if token is expired or will expire soon
    if (this.isExpired(accessToken) || this.willExpireSoon(accessToken)) {
      const reason = this.isExpired(accessToken) ? 'expired' : 'expiring soon';
      console.log(`🔄 Access token ${reason}, refreshing...`);

      // If no refresh token is available, clear stale tokens and return null
      if (!this.getRefreshToken()) {
        console.log('⚠️ No refresh token available, clearing stale access token');
        this.clearTokens();
        return null;
      }

      try {
        await this.refreshTokens();
        return this.getAccessToken();
      } catch {
        // Refresh failed — tokens are already cleared by performRefresh
        return null;
      }
    }

    return accessToken;
  }

  /**
   * Refresh tokens with race condition protection
   * Multiple calls will wait for the same refresh operation
   */
  async refreshTokens(): Promise<void> {
    // If already refreshing, wait for that operation
    if (this.refreshPromise) {
      console.log('🔄 Token refresh already in progress, waiting...');
      return this.refreshPromise;
    }

    // Start new refresh operation
    this.refreshPromise = this.performRefresh();

    try {
      await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  /**
   * Perform the actual refresh operation
   */
  private async performRefresh(): Promise<void> {
    const refreshToken = this.getRefreshToken();

    if (!refreshToken) {
      throw new Error('No refresh token available');
    }

    console.log('🔄 Refreshing tokens...');
    this.isRefreshing = true;

    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Token refresh failed');
      }

      const { tokens } = await response.json();

      // Update tokens atomically
      localStorage.setItem('access_token', tokens.accessToken);
      localStorage.setItem('refresh_token', tokens.refreshToken);

      console.log('✅ Tokens refreshed successfully');
    } catch (error) {
      console.error('❌ Token refresh failed:', error);

      // Clear tokens on failure
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');

      throw error;
    } finally {
      this.isRefreshing = false;
    }
  }

  /**
   * Check if currently refreshing
   */
  isCurrentlyRefreshing(): boolean {
    return this.isRefreshing;
  }

  /**
   * Clear all tokens (logout)
   */
  clearTokens(): void {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
  }
}

// Export singleton instance
export const tokenManager = new TokenManager();
