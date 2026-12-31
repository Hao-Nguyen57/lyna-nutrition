import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const SUPABASE_PUBLISHABLE_KEY =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ?? '';

/** Temporary account-scoped browser storage prefix (strictly separate from Guest Mode LocalStorage) */
export const ACCOUNT_SESSION_CACHE_PREFIX = 'lyna_v06_account_cache_';

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

/**
 * Returns the exact root URL of the current SPA deployment (e.g.
 * `https://ultracolostrum.com/cong-cu-dinh-duong/` or `http://localhost:5173/`)
 * without sub-routes, because LiteSpeed static subpath hosting returns 404 on unknown subpaths.
 */
export function getAppAuthRedirectUrl(): string {
  if (typeof window === 'undefined') {
    return 'http://localhost:5173/';
  }
  const { origin, pathname } = window.location;
  const cleanPath = pathname.endsWith('/')
    ? pathname
    : pathname.includes('.')
      ? pathname.slice(0, pathname.lastIndexOf('/') + 1)
      : `${pathname}/`;
  return `${origin}${cleanPath}`;
}

export function getActiveCustomerSessionKey(userId: string): string {
  return `${ACCOUNT_SESSION_CACHE_PREFIX}active_customer_${userId}`;
}

export function loadRememberedActiveCustomerId(userId: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    return window.sessionStorage.getItem(getActiveCustomerSessionKey(userId));
  } catch {
    return null;
  }
}

export function saveRememberedActiveCustomerId(userId: string, customerId: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    const key = getActiveCustomerSessionKey(userId);
    if (customerId) {
      window.sessionStorage.setItem(key, customerId);
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage unavailability
  }
}

/**
 * Wipes all temporary account-scoped browser caches on sign-out while leaving
 * Guest Mode's legacy `lyna_nutrition_*` LocalStorage data completely untouched.
 */
export function clearAccountSessionCaches(): void {
  try {
    if (typeof window === 'undefined') return;
    if (window.sessionStorage) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i);
        if (k && k.startsWith(ACCOUNT_SESSION_CACHE_PREFIX)) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => window.sessionStorage.removeItem(k));
    }
    if (window.localStorage) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(ACCOUNT_SESSION_CACHE_PREFIX)) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    }
  } catch {
    // Ignore storage unavailability
  }
}
