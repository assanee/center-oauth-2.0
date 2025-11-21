/**
 * OAuth State Manager
 * Manages OAuth 2.0 state parameter for security and data persistence
 *
 * Features:
 * - CSRF protection (random state value)
 * - Return URL preservation
 * - Custom data storage (e.g., page, tab, filters)
 * - Automatic expiration (15 minutes)
 */

export interface OAuthStateData {
  // Security
  nonce: string;
  timestamp: number;

  // Navigation
  returnUrl?: string;
  page?: string;
  tab?: string;

  // Custom data (extensible)
  metadata?: Record<string, any>;
}

export class StateManager {
  private static readonly STATE_KEY_PREFIX = 'oauth_state_';
  private static readonly EXPIRATION_MS = 15 * 60 * 1000; // 15 minutes

  /**
   * Generate state parameter with encoded data
   */
  static generateState(data: Partial<OAuthStateData> = {}): string {
    const nonce = this.generateNonce();
    const timestamp = Date.now();

    const stateData: OAuthStateData = {
      nonce,
      timestamp,
      ...data,
    };

    // Encode state data
    const stateString = JSON.stringify(stateData);
    const state = btoa(stateString)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');

    // Store in localStorage for validation later
    if (typeof window !== 'undefined') {
      localStorage.setItem(
        `${this.STATE_KEY_PREFIX}${nonce}`,
        JSON.stringify(stateData)
      );

      // Clean up old states
      this.cleanupExpiredStates();
    }

    return state;
  }

  /**
   * Validate and decode state parameter
   * Returns null if invalid or expired
   */
  static validateState(state: string | null): OAuthStateData | null {
    if (!state || typeof window === 'undefined') {
      return null;
    }

    try {
      // Decode state
      const stateString = atob(
        state
          .replace(/-/g, '+')
          .replace(/_/g, '/')
      );
      const stateData: OAuthStateData = JSON.parse(stateString);

      // Check if state exists in localStorage
      const storedState = localStorage.getItem(
        `${this.STATE_KEY_PREFIX}${stateData.nonce}`
      );

      if (!storedState) {
        console.error('State not found in storage - possible CSRF attack');
        return null;
      }

      // Verify state matches
      const storedData: OAuthStateData = JSON.parse(storedState);
      if (storedData.nonce !== stateData.nonce) {
        console.error('State nonce mismatch - possible CSRF attack');
        return null;
      }

      // Check expiration
      const age = Date.now() - stateData.timestamp;
      if (age > this.EXPIRATION_MS) {
        console.error('State expired');
        this.removeState(stateData.nonce);
        return null;
      }

      // Valid state
      return stateData;
    } catch (error) {
      console.error('Failed to validate state:', error);
      return null;
    }
  }

  /**
   * Remove state from storage after use
   */
  static removeState(nonce: string): void {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(`${this.STATE_KEY_PREFIX}${nonce}`);
    }
  }

  /**
   * Clean up expired states from localStorage
   */
  static cleanupExpiredStates(): void {
    if (typeof window === 'undefined') return;

    const now = Date.now();
    const keys = Object.keys(localStorage);

    keys
      .filter(key => key.startsWith(this.STATE_KEY_PREFIX))
      .forEach(key => {
        try {
          const stateData: OAuthStateData = JSON.parse(localStorage.getItem(key) || '{}');
          const age = now - stateData.timestamp;

          if (age > this.EXPIRATION_MS) {
            localStorage.removeItem(key);
          }
        } catch (error) {
          // Invalid state data, remove it
          localStorage.removeItem(key);
        }
      });
  }

  /**
   * Generate cryptographically secure random nonce
   */
  private static generateNonce(): string {
    const array = new Uint8Array(16);
    crypto.getRandomValues(array);
    return btoa(String.fromCharCode.apply(null, Array.from(array)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  }
}

// Convenience functions
export const generateOAuthState = StateManager.generateState.bind(StateManager);
export const validateOAuthState = StateManager.validateState.bind(StateManager);
export const removeOAuthState = StateManager.removeState.bind(StateManager);
export const cleanupOAuthStates = StateManager.cleanupExpiredStates.bind(StateManager);