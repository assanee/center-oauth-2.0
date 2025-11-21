# 🔄 Proactive Token Refresh (NextAuth-style)

## Overview

ระบบ Token Refresh ได้รับการอัพเกรดเป็น **Proactive Refresh** แบบ NextAuth.js แทนการรอให้เกิด 401 error

## 🎯 How It Works

### **Before (Reactive Refresh)**

```mermaid
graph LR
    A["1. API Request with expired token"] --> B["2. ❌ 401 Unauthorized"]
    B --> C["3. 🔄 Refresh token"]
    C --> D["4. ✅ Retry request"]
```

### **After (Proactive Refresh)**

```mermaid
graph LR
    A["1. Check token expiry BEFORE request"] --> B["2. 🔄 Refresh if < 5 min remaining"]
    B --> C["3. ✅ API Request with fresh token"]
    C --> D["4. ✅ Success (no 401 error!)"]
```

## 📊 Key Features

### 1. **Automatic Background Refresh**
- Token refreshes 5 minutes before expiry
- No failed requests
- Seamless user experience

### 2. **Race Condition Protection**
- Multiple concurrent requests share same refresh operation
- Prevents duplicate refresh API calls
- Thread-safe token updates

### 3. **Hybrid Fallback**
- Proactive refresh (primary)
- Reactive 401 refresh (fallback)
- Best of both worlds

## 🔧 Implementation Details

### **TokenManager (`token-manager.ts`)**

```typescript
class TokenManager {
  /**
   * Get token with proactive refresh
   * Automatically refreshes if token will expire in < 5 minutes
   */
  async getAccessTokenSafe(): Promise<string | null> {
    const token = this.getAccessToken();

    if (this.willExpireSoon(token)) {
      await this.refreshTokens();
      return this.getAccessToken();
    }

    return token;
  }

  /**
   * Check if token expires in < 5 minutes
   */
  willExpireSoon(token: string): boolean {
    const decoded = this.decodeToken(token);
    const now = Math.floor(Date.now() / 1000);
    const expiresIn = decoded.exp - now;

    return expiresIn < 300; // 5 minutes
  }
}
```

### **authenticatedFetch (`api.ts`)**

```typescript
export async function authenticatedFetch(url: string, options: RequestInit = {}) {
  // ✨ Proactive refresh before request
  const accessToken = await tokenManager.getAccessTokenSafe();

  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`
    }
  });

  // Still handle 401 as fallback
  if (response.status === 401) {
    await tokenManager.refreshTokens();
    // Retry...
  }

  return response;
}
```

### **AuthContext (`auth-context.tsx`)**

```typescript
const checkAuthStatus = async () => {
  // ✨ Proactive refresh before checking user info
  const accessToken = await tokenManager.getAccessTokenSafe();

  const response = await fetch('/oauth/userinfo', {
    headers: { 'Authorization': `Bearer ${accessToken}` }
  });

  // No 401 error expected!
}
```

## 📈 Performance Impact

### **Before (Reactive)**

```mermaid
gantt
    title Reactive Refresh Timeline
    dateFormat HH:mm:ss
    axisFormat %H:%M:%S

    section Requests
    Login                    :milestone, 15:00:00, 0s
    Request 1 ✅ 200 OK      :15:10:00, 1s
    Request 2 ❌ 401         :15:16:00, 1s
    Refresh Token 🔄         :15:16:01, 500ms
    Retry Request 2 ✅       :15:16:02, 1s
    Request 3 ✅ 200 OK      :15:20:00, 1s
```

### **After (Proactive)**

```mermaid
gantt
    title Proactive Refresh Timeline
    dateFormat HH:mm:ss
    axisFormat %H:%M:%S

    section Requests
    Login                        :milestone, 15:00:00, 0s
    Request 1 ✅ 200 OK          :15:10:00, 1s
    Request 2 🔄 Proactive       :15:11:00, 50ms
    Request 2 ✅ 200 OK          :15:11:01, 1s
    Request 3 ✅ 200 OK          :15:16:00, 1s
    Request 4 ✅ 200 OK          :15:20:00, 1s
```

**Benefits:**
- ⚡ No failed requests (better UX)
- 🎯 Predictable refresh timing
- 📉 Reduced latency (no retry overhead)

## 🧪 Testing

### **Test Case 1: Normal Flow**
```bash
1. Login
2. Make API calls every 5 minutes
Expected: Smooth refresh at 10-minute mark (5 min before 15-min expiry)
```

### **Test Case 2: Multiple Tabs**
```bash
1. Open 3 tabs
2. Wait for token to approach expiry
3. Click buttons in all tabs simultaneously
Expected: Single refresh operation, all tabs succeed
```

### **Test Case 3: Token Already Expired**
```bash
1. Login
2. Manually set expired token
3. Make API call
Expected: Immediate refresh → Success
```

### **Test Case 4: Refresh Failure**
```bash
1. Login
2. Disconnect from internet
3. Wait for token to expire
4. Make API call
Expected: Redirect to login
```

## 🎛️ Configuration

### **Adjust Refresh Threshold**

```typescript
// token-manager.ts
const REFRESH_THRESHOLD_SECONDS = 5 * 60; // 5 minutes (default)

// Change to 2 minutes for more aggressive refresh:
const REFRESH_THRESHOLD_SECONDS = 2 * 60;

// Change to 10 minutes for banking apps:
const REFRESH_THRESHOLD_SECONDS = 10 * 60;
```

### **Disable Proactive Refresh**

```typescript
// Use reactive refresh only (fallback to 401-based)
const accessToken = tokenManager.getAccessToken(); // Instead of getAccessTokenSafe()
```

## 📊 Comparison with Other Approaches

| Approach | Timing | Complexity | Performance | User Experience |
|----------|--------|------------|-------------|-----------------|
| **Reactive (401)** | On error | Low | Good | 401 errors visible |
| **Proactive (ours)** | Before expiry | Medium | Better | Seamless |
| **Background Timer** | Scheduled | High | Best | Seamless |

## 🌍 Industry Examples

### **NextAuth.js**
```typescript
// Checks on page navigation
if (willExpireSoon(token)) {
  token = await refreshToken(token);
}
```

### **Auth0 SDK**
```typescript
// Checks on token access
getTokenSilently() {
  if (this.willExpireSoon()) {
    return this.refreshToken();
  }
  return this.cachedToken;
}
```

### **Firebase Auth**
```typescript
// Background timer
setTimeout(() => {
  this.refreshToken();
}, expiresIn - 300000);
```

## 🔒 Security Considerations

### **Token Storage**
- Access token: `localStorage` (short-lived, 15 min)
- Refresh token: `localStorage` (long-lived, 30 days)
- Consider `httpOnly` cookies for production

### **Refresh Token Rotation**
- ✅ Every refresh returns NEW refresh token
- ✅ Old refresh token is invalidated
- ✅ Prevents replay attacks

### **Session Validation**
- Backend validates session on refresh
- Session must be active and not expired
- Session ID embedded in JWT payload

## 📝 Migration Guide

### **From Reactive to Proactive**

**Step 1:** Update imports
```typescript
import { tokenManager } from '@/utils/token-manager';
```

**Step 2:** Replace token access
```typescript
// Before
const token = localStorage.getItem('access_token');

// After
const token = await tokenManager.getAccessTokenSafe();
```

**Step 3:** Test thoroughly
- Check console logs for "⏰ Token will expire soon"
- Verify no 401 errors during normal operation
- Test multiple tabs

## 🐛 Troubleshooting

### **Issue: Token still getting 401**
**Solution:** Check if proactive refresh is being called
```typescript
// Should see this log every ~10 minutes:
console.log('🔄 Access token expiring soon, proactive refresh...');
```

### **Issue: Too many refresh calls**
**Solution:** Verify race condition protection is working
```typescript
// Should see this when concurrent requests happen:
console.log('🔄 Token refresh already in progress, waiting...');
```

### **Issue: Refresh loop**
**Solution:** Check if refresh token is being rotated
```typescript
// Each refresh should return NEW refresh token
localStorage.setItem('refresh_token', tokens.refreshToken);
```

## ✅ Checklist

- [x] TokenManager with proactive refresh
- [x] Race condition protection
- [x] authenticatedFetch integration
- [x] auth-context integration
- [x] Fallback to reactive refresh (401)
- [x] Console logging for debugging
- [x] Multiple tab support
- [x] Error handling

## 🚀 Next Steps (Optional)

### **1. Add Metrics**
```typescript
class TokenManager {
  private metrics = {
    proactiveRefreshes: 0,
    reactiveRefreshes: 0,
    failures: 0
  };

  logMetrics() {
    console.log('Token Refresh Metrics:', this.metrics);
  }
}
```

### **2. Add Event Listeners**
```typescript
tokenManager.on('refresh', (type) => {
  console.log(`Token refreshed: ${type}`);
  // Update UI, send analytics, etc.
});
```

### **3. Move to httpOnly Cookies**
```typescript
// Backend: Set token in httpOnly cookie
res.cookie('access_token', token, {
  httpOnly: true,
  secure: true,
  sameSite: 'strict'
});

// Frontend: No need to manage tokens manually
// Cookies sent automatically
```

## 📚 References

- [NextAuth.js JWT Session](https://next-auth.js.org/configuration/options#jwt)
- [OAuth 2.0 RFC 6749](https://datatracker.ietf.org/doc/html/rfc6749)
- [Auth0 Token Refresh](https://auth0.com/docs/secure/tokens/refresh-tokens)
- [JWT Best Practices](https://datatracker.ietf.org/doc/html/rfc8725)

---

**Implementation Date:** 2025-10-01
**Status:** ✅ Production Ready
**Pattern:** NextAuth-style Proactive Refresh
