const API_BASE = '/api/v1';

export class ApiUnavailableError extends Error {
  constructor(message = 'Backend server is currently unreachable') {
    super(message);
    this.name = 'ApiUnavailableError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    });

    if (!response.ok) {
      const text = await response.text();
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

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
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
  getProviderConnectUrl: (provider: 'spotify' | 'apple') =>
    request<{ url?: string; developerToken?: string }>(`/providers/${provider}/connect`),
  disconnectProvider: (provider: 'spotify' | 'apple') =>
    request(`/providers/${provider}/disconnect`, { method: 'DELETE' }),

  syncPreferences: (prefs: Record<string, unknown>) =>
    request('/preferences', { method: 'PATCH', body: JSON.stringify(prefs) }),
  recordPlaybackHistory: (payload: { trackId: string; provider: string; durationPlayed: number }) =>
    request('/playback/history', { method: 'POST', body: JSON.stringify(payload) }),
};

