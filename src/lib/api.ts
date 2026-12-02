/** Thin client for the api/ routes. The admin password is kept in this browser after login. */
const KEY = 'adspace.adminKey';

export const getAdminKey = () => {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
};
export const setAdminKey = (k: string) => {
  try {
    if (k) localStorage.setItem(KEY, k);
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Listener = () => void;
const authListeners = new Set<Listener>();
export const onAuthRequired = (l: Listener) => {
  authListeners.add(l);
  return () => {
    authListeners.delete(l);
  };
};

export async function api<T>(path: string, init: RequestInit & { admin?: boolean } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && typeof init.body === 'string') headers.set('Content-Type', 'application/json');
  if (init.admin !== false) headers.set('x-admin-key', getAdminKey());
  const res = await fetch(path, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && init.admin !== false) authListeners.forEach((l) => l());
    throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export type ServerConfig = { auth: boolean; storage: 'redis' | 'memory'; blob: boolean; onVercel: boolean };
export const fetchConfig = () => api<ServerConfig>('/api/config', { admin: false });
