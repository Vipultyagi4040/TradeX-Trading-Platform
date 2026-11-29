import axios from 'axios';
import { clientEnv } from './env.js';

const SKIP_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

function shouldAttemptRefresh(error) {
  const status = error?.response?.status;
  const original = error?.config;
  if (status !== 401 || !original || original._retry) {
    return false;
  }
  const url = String(original.url || '');
  return !SKIP_REFRESH_PATHS.some((path) => url.includes(path));
}

/**
 * Creates an Axios client configured for TradeX API with:
 * - Cookie credentials enabled (`withCredentials: true`)
 * - CSRF custom header (`X-Requested-With: XMLHttpRequest`)
 * - In-memory Bearer token attachment (never web storage)
 * - Single-flight silent refresh token retry on 401
 */
export function createApiClient({
  baseURL = clientEnv.VITE_API_URL,
  getAccessToken,
  onTokenRefreshed,
  onAuthFailed,
  adapter,
} = {}) {
  const client = axios.create({
    baseURL,
    withCredentials: true,
    timeout: 15_000,
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    ...(adapter ? { adapter } : {}),
  });

  let inFlightRefresh = null;

  client.interceptors.request.use((config) => {
    const token = getAccessToken?.();
    if (token && !config.headers?.Authorization) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  client.interceptors.response.use(
    (response) => response,
    async (error) => {
      if (!shouldAttemptRefresh(error)) {
        return Promise.reject(error);
      }

      const originalRequest = error.config;
      originalRequest._retry = true;

      if (!inFlightRefresh) {
        inFlightRefresh = client
          .post('/auth/refresh')
          .then((res) => {
            const payload = res?.data?.data || {};
            onTokenRefreshed?.(payload);
            return payload.accessToken;
          })
          .catch((refreshErr) => {
            onAuthFailed?.();
            throw refreshErr;
          })
          .finally(() => {
            inFlightRefresh = null;
          });
      }

      const newToken = await inFlightRefresh;
      if (!newToken) {
        return Promise.reject(error);
      }

      originalRequest.headers = originalRequest.headers || {};
      originalRequest.headers.Authorization = `Bearer ${newToken}`;
      return client(originalRequest);
    },
  );

  return client;
}
