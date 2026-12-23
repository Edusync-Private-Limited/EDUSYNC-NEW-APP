import axios, { AxiosInstance } from 'axios';
import * as Storage from '../utils/storage';

// â”€â”€â”€ Configuration â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Base URLs from app.json extras / environment
// IMPORTANT: Verify actual API base URL with backend team
const API_BASE_URL = 'https://appservlive.unicampus.in';
const TIMEOUT_MS = 30000;

// â”€â”€â”€ Token Storage Key â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const TOKEN_KEY = 'unicampus_auth_token';

// â”€â”€â”€ Navigation ref for 401 redirect (set from RootNavigator) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
let logoutCallback: (() => void) | null = null;

/**
 * Registers the global callback invoked when an HTTP 401 Unauthorized response is received.
 *
 * - **Method / Endpoint:** N/A (client interceptor configuration)
 * - **Auth & Roles:** Authenticated sessions (all roles)
 * - **Params:** `callback: () => void` (required)
 * - **Success Response:** `void`
 * - **Errors:** None
 * - **Used In:** `RootNavigator.tsx`
 *
 * @example
 * setLogoutCallback(() => useAuthStore.getState().logout());
 */
export function setLogoutCallback(callback: () => void) {
  logoutCallback = callback;
}

// â”€â”€â”€ Create Axios Instance â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// â”€â”€â”€ Request Interceptor â€” Attach Auth Token â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
apiClient.interceptors.request.use(
  async (config) => {
    try {
      const url = config.url || '';
      const isWcfService = url.includes('.svc') || url.includes('ucpay') || url.includes('campusservice');
      if (!isWcfService) {
        const token = await Storage.getItemAsync(TOKEN_KEY);
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      }
    } catch (error) {
      console.warn('[ApiClient] Failed to read token from storage:', error);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// â”€â”€â”€ Response Interceptor â€” Handle 401 Unauthorized â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      // Session expired â€” clear stored token and trigger logout
      try {
        await Storage.deleteItemAsync(TOKEN_KEY);
      } catch (e) {
        // Ignore
      }
      if (logoutCallback) {
        logoutCallback();
      }
    }
    return Promise.reject(error);
  }
);

// â”€â”€â”€ Helper: Parse API Error â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
/**
 * Extracts a user-friendly error message from an Axios or generic runtime error.
 *
 * - **Method / Endpoint:** N/A (client error helper)
 * - **Auth & Roles:** Any
 * - **Params:** `error: unknown` (required)
 * - **Success Response:** `string` — human-readable error message
 * - **Errors:** Never throws; falls back to `'Something went wrong. Please try again.'`
 * - **Used In:** `auth.ts`, `profile.ts`, `studentPortal.ts`, `teacherPortal.ts`
 *
 * @example
 * try { ... } catch (err) { throw new Error(parseApiError(err)); }
 */
export function parseApiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (typeof data === 'string' && data.trim()) {
      const match = data.match(/The exception message is '([^']+)'/i);
      if (match && match[1]) {
        return match[1];
      }
      const stripped = data.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
      if (stripped.length > 0 && stripped.length < 200) {
        return stripped;
      }
    }
    if (data?.message) return data.message;
    if (data?.error) return data.error;
    if (error.response?.status === 401) return 'Session expired. Please log in again.';
    if (error.response?.status === 403) return 'You do not have permission for this action.';
    if (error.response?.status === 404) return 'Resource not found.';
    if (error.response?.status === 500) return 'Server error. Please try again later.';
    if (error.code === 'ECONNABORTED') return 'Request timed out. Check your internet connection.';
    if (error.code === 'ERR_NETWORK') return 'No internet connection. Please try again.';
    if (error.message) return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}

// Helper: Parse double-serialized or raw WCF JSON string
/**
 * Parses raw or double-serialized WCF JSON responses and normalizes malformed empty arrays (`: ]` -> `: []`).
 *
 * - **Method / Endpoint:** N/A (client response helper)
 * - **Auth & Roles:** Any
 * - **Params:** `data: any` (required)
 * - **Success Response:** `T` — parsed JSON object/array, or original `data` if parsing fails
 * - **Errors:** Swallows `JSON.parse` errors and returns raw `data`
 * - **Used In:** `profile.ts`, `studentPortal.ts`, `teacherPortal.ts`, `transport.ts`
 *
 * @example
 * const parsed = parseWcfResponse<{ Table?: unknown[] }>(response.data);
 */
export function parseWcfResponse<T = any>(data: any): T {
  if (typeof data === 'string') {
    let clean = data.replace(/\u00a0/g, '').trim();
    // Fix WCF service quirk where empty array is formatted as ': ]' or ': ]}' instead of ': []'
    clean = clean.replace(/:\s*\]/g, ': []');

    // Handle double-escaped or escaped quotes like \"
    try {
      let parsed = JSON.parse(clean);
      if (typeof parsed === 'string') {
        try {
          parsed = JSON.parse(parsed.replace(/\u00a0/g, '').replace(/:\s*\]/g, ': []').trim());
        } catch {
          // Keep first parse if second parse fails
        }
      }
      return parsed as T;
    } catch {
      try {
        // Fix unescaped control characters inside JSON string values
        const sanitized = clean.replace(/[\r\n]/g, '\\n');
        let parsed = JSON.parse(sanitized);
        if (typeof parsed === 'string') {
          try {
            parsed = JSON.parse(parsed.trim());
          } catch {}
        }
        return parsed as T;
      } catch {
        return data as T;
      }
    }
  }
  return data as T;
}

export default apiClient;
