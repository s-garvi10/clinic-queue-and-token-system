const BASE = '/api';
const KEY = 'clinic-session';

export const getSession = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
};

export const setSession = (session) => localStorage.setItem(KEY, JSON.stringify(session));
export const clearSession = () => localStorage.removeItem(KEY);

export class ApiError extends Error {
  constructor(message, status, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

const send = async (path, { method = 'GET', body, auth = true } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  const token = getSession()?.accessToken;
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { res, json };
};

let pending = null;

const refreshSession = () => {
  if (!pending) {
    pending = fetch(`${BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: getSession()?.refreshToken }),
    })
      .then(async (res) => {
        if (!res.ok) return false;
        const json = await res.json();
        setSession({ ...getSession(), ...json.data });
        return true;
      })
      .catch(() => false)
      .finally(() => {
        pending = null;
      });
  }
  return pending;
};

const request = async (path, options = {}) => {
  let { res, json } = await send(path, options);

  if (res.status === 401 && options.auth !== false && getSession()?.refreshToken) {
    if (await refreshSession()) {
      ({ res, json } = await send(path, options));
    } else {
      clearSession();
      window.dispatchEvent(new Event('session-expired'));
    }
  }

  if (!res.ok) {
    throw new ApiError(json?.message || 'Something went wrong', res.status, json?.errors);
  }
  return json.data;
};

export const api = {
  get: (path, options) => request(path, options),
  post: (path, body, options) => request(path, { method: 'POST', body, ...options }),
  put: (path, body, options) => request(path, { method: 'PUT', body, ...options }),
  patch: (path, body, options) => request(path, { method: 'PATCH', body, ...options }),
};
