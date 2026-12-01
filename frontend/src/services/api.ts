import { Capacitor } from '@capacitor/core';

const BACKEND_URL_KEY = 'sideb_backend_url';

export function getBackendUrl(): string {
  try {
    return (localStorage.getItem(BACKEND_URL_KEY) ?? '').trim().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function setBackendUrl(url: string): string {
  const normalized = url.trim().replace(/\/+$/, '');
  try {
    if (normalized) {
      localStorage.setItem(BACKEND_URL_KEY, normalized);
    } else {
      localStorage.removeItem(BACKEND_URL_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return normalized;
}

function resolveApiBase(): string {
  const configured = getBackendUrl();
  if (configured) {
    return configured.endsWith('/api/v1') ? configured : `${configured}/api/v1`;
  }
  if (Capacitor.isNativePlatform()) {
    throw new ApiUnavailableError(
      'Backend URL not configured. Set your server URL (e.g. http://192.168.1.x:3000) in Settings.',
    );
  }
  return '/api/v1';
}

export class ApiUnavailableError extends Error {
  constructor(message = 'Backend server is currently unreachable') {
    super(message);
    this.name = 'ApiUnavailableError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const apiBase = resolveApiBase();

  try {
    const response = await fetch(`${apiBase}${path}`, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    });

    const contentType = response.headers.get('content-type') ?? '';
    const text = await response.text();
    const looksLikeHtml =
      contentType.includes('text/html') || text.trimStart().startsWith('<');

    if (looksLikeHtml) {
      throw new ApiUnavailableError(
        'No backend API at this address (received web page instead of JSON). Set Backend URL in Settings.',
      );
    }

    if (!response.ok) {
      let message = text || `Request failed (${response.status})`;
      if (text) {
        try {
          const errorBody: unknown = JSON.parse(text);
          if (
            typeof errorBody === 'object' &&
            errorBody !== null &&
            'message' in errorBody &&
            typeof errorBody.message === 'string'
          ) {
            message = errorBody.message;
          }
        } catch {
          message = text;
        }
      }
      throw new Error(message);
    }

    if (response.status === 204 || !text.trim()) {
      return undefined as T;
    }

    return JSON.parse(text) as T;
  } catch (err) {
    if (err instanceof TypeError) {
      throw new ApiUnavailableError();
    }
    throw err;
  }
}

export const apiClient = {
  getHealth: () => request<{ status: 'ok' }>('/health'),
  getAuthMe: () => request<{ authenticated: boolean; user?: { id: string; username: string; email: string } }>('/auth/me'),
  login: (email: string, password: string) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (username: string, email: string, password: string) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify({ username, email, password }) }),
  logout: () => request('/auth/logout', { method: 'POST' }),

  getProviderConnections: () =>
    request<Array<{ provider: string; connected: boolean; accountLabel?: string }>>('/providers/connections'),
  getProviderConnectUrl: (provider: 'apple' | 'echo') =>
    request<{ url?: string; developerToken?: string }>(`/providers/${provider}/connect`),
  disconnectProvider: (provider: 'apple' | 'echo') =>
    request(`/providers/${provider}/disconnect`, { method: 'DELETE' }),

  syncPreferences: (prefs: Record<string, unknown>) =>
    request('/preferences', { method: 'PATCH', body: JSON.stringify(prefs) }),
  recordPlaybackHistory: (payload: { trackId: string; provider: string; durationPlayed: number }) =>
    request('/playback/history', { method: 'POST', body: JSON.stringify(payload) }),
};
