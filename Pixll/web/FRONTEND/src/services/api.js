import { isNative } from './native/platform';
import { readCache, writeCache } from './offline';

// On the website the API is on the same origin (Vite proxies /api in dev).
// Inside the Android app the page is served from https://localhost, so it
// needs the real server address and sends its token as a Bearer header.
const BASE = isNative ? (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') : '';

let authToken = null;
export function setAuthToken(token) {
  authToken = token;
}

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'ERROR', details, offline = false } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.offline = offline;
  }
}

async function request(path, { method = 'GET', body, headers = {}, timeout = 15000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const isForm = body instanceof FormData;

  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        ...(isForm || body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(isNative ? { 'X-Client-Platform': 'native' } : {}),
        ...headers,
      },
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("You're offline. We'll try again when you're connected.", { offline: true });
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 401 && !path.startsWith('/api/auth/')) {
    window.dispatchEvent(new CustomEvent('medione:signed-out'));
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = data.error || {};
    throw new ApiError(error.message || data.message || 'Something went wrong. Please try again.', {
      status: res.status,
      code: error.code,
      details: error.details,
    });
  }
  return data;
}

// GETs are remembered on the device so the app still opens offline.
async function get(path, { cache = true } = {}) {
  try {
    const data = await request(path);
    if (cache) writeCache(path, data);
    return data;
  } catch (error) {
    if (error.offline && cache) {
      const saved = await readCache(path);
      if (saved) {
        window.dispatchEvent(new CustomEvent('medione:showing-saved', { detail: saved.savedAt }));
        return saved.data;
      }
    }
    throw error;
  }
}

export const api = {
  get,
  post: (path, body = {}) => request(path, { method: 'POST', body }),
  patch: (path, body = {}) => request(path, { method: 'PATCH', body }),
  delete: (path) => request(path, { method: 'DELETE' }),
  upload: (path, formData) => request(path, { method: 'POST', body: formData, timeout: 60000 }),
};
