import { API_URL } from '@/config/api';
import { tokenStore } from '@/lib/token-store';

export const API_BASE = `${API_URL}/api/v1`;
const TIMEOUT_MS = 10000;

export type UserRole = 'family' | 'elder';

export type User = {
  id: string;
  role: UserRole;
  display_name: string;
  email: string | null;
  /** Kilit ekranında hatırlatma ayrıntıları gösterilsin mi (Aşama 5). */
  lock_screen_details?: boolean;
};

export type TokenResponse = {
  access_token: string;
  refresh_token: string;
  token_type: 'bearer';
  expires_in: number;
  user: User;
};

/** API'den dönen hata. `message` kullanıcıya gösterilebilecek Türkçe metindir. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const NETWORK_MESSAGE = 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.';

function messageFrom(status: number, body: unknown): string {
  const detail = (body as { detail?: unknown } | undefined)?.detail;
  if (typeof detail === 'string') return detail;
  if (status === 422) return 'Lütfen bilgileri kontrol edin.';
  if (status >= 500) return 'Sunucuda bir sorun oluştu. Lütfen biraz sonra tekrar deneyin.';
  return 'Bir sorun oluştu. Lütfen tekrar deneyin.';
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** false: Authorization başlığı eklenmez (giriş, kayıt vb.). Varsayılan: true */
  auth?: boolean;
};

async function rawFetch(path: string, options: RequestOptions, accessToken?: string | null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  try {
    return await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(0, NETWORK_MESSAGE);
  } finally {
    clearTimeout(timer);
  }
}

async function parse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  if (!response.ok) throw new ApiError(response.status, messageFrom(response.status, body), body);
  return body as T;
}

// --- Token yenileme (aynı anda birden fazla istek 401 alırsa tek bir yenileme yapılır) ---

let refreshInFlight: Promise<boolean> | null = null;
let onSessionExpired: (() => void) | null = null;

/** Oturum yenilenemediğinde (ör. başka cihazdan iptal) çağrılır; AuthProvider kaydeder. */
export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

export async function refreshSession(): Promise<TokenResponse | null> {
  const refreshToken = await tokenStore.getRefreshToken();
  if (!refreshToken) return null;
  const response = await rawFetch('/auth/refresh', {
    method: 'POST',
    body: { refresh_token: refreshToken },
  });
  if (response.status === 401) {
    await tokenStore.clear();
    return null;
  }
  const tokens = await parse<TokenResponse>(response);
  await tokenStore.save(tokens);
  return tokens;
}

async function refreshOnce(): Promise<boolean> {
  refreshInFlight ??= refreshSession()
    .then((tokens) => tokens !== null)
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

/** JSON API isteği. Access token süresi dolmuşsa bir kez yenileyip tekrar dener. */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const useAuth = options.auth ?? true;
  let response = await rawFetch(path, options, useAuth ? tokenStore.getAccessToken() : null);

  if (useAuth && response.status === 401) {
    const refreshed = await refreshOnce().catch(() => false);
    if (!refreshed) {
      onSessionExpired?.();
      throw new ApiError(401, 'Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.');
    }
    response = await rawFetch(path, options, tokenStore.getAccessToken());
  }
  return parse<T>(response);
}
