/**
 * The one way this app talks to the Django API.
 *
 * Every call attaches the signed-in user's Firebase ID token, so the server
 * decides what the caller may see rather than the client asking nicely. The
 * token is cached until a minute before it expires and refreshed through the
 * Firebase SDK, which means a long session never gets a surprise 401.
 *
 * Errors always arrive in the shape `{ error: { code, message, fields? } }`
 * (see backend/accounts/errors.py) and are thrown as `ApiError`, so screens
 * can show `error.message` without parsing anything.
 */

import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { auth } from './firebase';

/** How long before expiry a cached ID token is considered stale. */
const TOKEN_REFRESH_MARGIN_MS = 60_000;

/** Requests that take longer than this are almost certainly a dead network. */
const DEFAULT_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string[] | string>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string[] | string>
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }

  /** True when retrying later could plausibly succeed. */
  get isTransient(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }

  /** True when the server rejected who we are, not what we asked for. */
  get isAuthFailure(): boolean {
    return this.status === 401;
  }
}

/**
 * Where the API lives.
 *
 * `EXPO_PUBLIC_API_URL` wins when set. Otherwise a device running Expo Go
 * cannot reach `localhost` — that resolves to the phone — so the dev server's
 * own LAN address is borrowed from the Expo manifest, which is how the bundle
 * got to the phone in the first place.
 */
function resolveBaseUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  const port = process.env.EXPO_PUBLIC_API_PORT?.trim() || '8000';

  if (Platform.OS === 'web') return `http://localhost:${port}`;

  // Expo Go's manifest shape has moved between SDKs, so both the current
  // `expoConfig.hostUri` and the older `manifest2` path are tried.
  const legacyHostUri = (Constants as unknown as Record<string, any>).manifest2?.extra?.expoGo
    ?.developer?.hostUri;
  const hostUri = Constants.expoConfig?.hostUri ?? legacyHostUri ?? '';
  const host = String(hostUri).split(':')[0];
  if (host) return `http://${host}:${port}`;

  // Android emulator maps the host machine to 10.0.2.2; iOS simulator shares
  // the host's loopback.
  return Platform.OS === 'android' ? `http://10.0.2.2:${port}` : `http://localhost:${port}`;
}

export const API_BASE_URL = resolveBaseUrl();

let cachedToken: { value: string; expiresAt: number } | null = null;

/** Drop the cached token. Call on sign-out so the next user starts clean. */
export function clearAuthTokenCache(): void {
  cachedToken = null;
}

async function currentIdToken(forceRefresh = false): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) {
    cachedToken = null;
    return null;
  }
  const now = Date.now();
  if (!forceRefresh && cachedToken && cachedToken.expiresAt - TOKEN_REFRESH_MARGIN_MS > now) {
    return cachedToken.value;
  }
  const result = await user.getIdTokenResult(forceRefresh);
  cachedToken = {
    value: result.token,
    expiresAt: new Date(result.expirationTime).getTime(),
  };
  return result.token;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  /** JSON body. Omit for GET/DELETE. */
  body?: unknown;
  /** Appended as a query string; `undefined` and `null` values are dropped. */
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Send without a token. Only `/api/health/` and public menus allow this. */
  anonymous?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const base = `${API_BASE_URL}/${path.replace(/^\/+/, '')}`;
  if (!query) return base;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.append(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${base}${base.includes('?') ? '&' : '?'}${qs}` : base;
}

async function parseError(response: Response): Promise<ApiError> {
  let code = 'error';
  let message = `Request failed (${response.status}).`;
  let fields: Record<string, string[] | string> | undefined;
  try {
    const payload = (await response.json()) as {
      error?: { code?: string; message?: string; fields?: Record<string, string[] | string> };
      detail?: string;
    };
    if (payload.error) {
      code = payload.error.code ?? code;
      message = payload.error.message ?? message;
      fields = payload.error.fields;
    } else if (payload.detail) {
      message = payload.detail;
    }
  } catch {
    // A non-JSON body (a proxy error page, say) leaves the defaults in place.
  }
  return new ApiError(response.status, code, message, fields);
}

/**
 * Perform one API call.
 *
 * A 401 is retried exactly once with a force-refreshed token: the common cause
 * is a token that expired while the phone was asleep, and refreshing is
 * cheaper than bouncing the user to the login screen.
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, anonymous = false, signal, timeoutMs } = options;

  const send = async (forceRefresh: boolean): Promise<Response> => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    if (!anonymous) {
      const token = await currentIdToken(forceRefresh);
      if (!token) {
        throw new ApiError(401, 'unauthenticated', 'You are signed out. Sign in again.');
      }
      headers.Authorization = `Bearer ${token}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs ?? DEFAULT_TIMEOUT_MS);
    const onOuterAbort = () => controller.abort();
    signal?.addEventListener('abort', onOuterAbort);

    try {
      return await fetch(buildUrl(path, query), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      const aborted =
        typeof error === 'object' && error && 'name' in error && error.name === 'AbortError';
      throw new ApiError(
        0,
        aborted ? 'timeout' : 'network',
        aborted
          ? 'The server took too long to answer. Try again.'
          : 'Could not reach the server. Check your connection.'
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onOuterAbort);
    }
  };

  let response = await send(false);
  if (response.status === 401 && !anonymous) {
    cachedToken = null;
    response = await send(true);
  }

  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;

  const text = await response.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export const api = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),
  delete: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'DELETE' }),
};

/** Paginated collection shape used by every list endpoint (DRF LimitOffset). */
export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** True when the API is reachable at all. Used by the dev screen and sync. */
export async function pingApi(): Promise<boolean> {
  try {
    await apiRequest<{ status: string }>('/api/health/', {
      anonymous: true,
      timeoutMs: 4000,
    });
    return true;
  } catch {
    return false;
  }
}
