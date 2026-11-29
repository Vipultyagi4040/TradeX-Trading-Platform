import { bindStoreToApiClient, getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import { createApiClient } from '../src/lib/apiClient.js';

describe('apiClient & bindStoreToApiClient Deep Behavioral Tests', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('attaches Bearer token from getAccessToken and leaves existing Authorization header intact', async () => {
    let capturedHeaders = null;

    const client = createApiClient({
      getAccessToken: () => 'my-access-token',
      adapter: async (config) => {
        capturedHeaders = config.headers;
        return { status: 200, headers: {}, config, data: { ok: true } };
      },
    });

    await client.get('/test');
    expect(capturedHeaders.Authorization).toBe('Bearer my-access-token');

    // If request already has custom Authorization header, do not overwrite
    await client.get('/test-custom', {
      headers: { Authorization: 'Custom-Auth-Scheme' },
    });
    expect(capturedHeaders.Authorization).toBe('Custom-Auth-Scheme');
  });

  test('does not attempt refresh for SKIP_REFRESH_PATHS or non-401 errors', async () => {
    let refreshAttempted = false;

    const client = createApiClient({
      adapter: async (config) => {
        if (config.url?.includes('/auth/refresh')) {
          refreshAttempted = true;
          return { status: 200, headers: {}, config, data: { success: true } };
        }
        const err = new Error('Unauthorized');
        err.config = config;
        err.response = { status: 401, data: { success: false } };
        throw err;
      },
    });

    const skipPaths = ['/auth/login', '/auth/register', '/auth/logout'];
    for (const path of skipPaths) {
      refreshAttempted = false;
      await expect(client.post(path)).rejects.toThrow();
      expect(refreshAttempted).toBe(false);
    }

    // Direct call to /auth/refresh that fails with 401 should not trigger infinite refresh
    refreshAttempted = false;
    const directRefreshClient = createApiClient({
      adapter: async (config) => {
        const err = new Error('Refresh failed');
        err.config = config;
        err.response = { status: 401, data: { success: false } };
        throw err;
      },
    });
    await expect(directRefreshClient.post('/auth/refresh')).rejects.toThrow();

    // Non-401 error
    const non401Client = createApiClient({
      adapter: async (config) => {
        const err = new Error('Internal Server Error');
        err.config = config;
        err.response = { status: 500, data: { success: false } };
        throw err;
      },
    });
    await expect(non401Client.get('/orders')).rejects.toThrow();
  });

  test('single-flight refresh mutex: multiple concurrent 401s trigger exactly one refresh call and retry all requests', async () => {
    let refreshCount = 0;
    let currentToken = 'stale-token';

    const client = createApiClient({
      getAccessToken: () => currentToken,
      onTokenRefreshed: (payload) => {
        currentToken = payload.accessToken;
      },
      adapter: async (config) => {
        if (config.url?.includes('/auth/refresh')) {
          refreshCount += 1;
          // Simulate latency
          await new Promise((r) => setTimeout(r, 25));
          return {
            status: 200,
            headers: {},
            config,
            data: {
              success: true,
              data: {
                accessToken: 'fresh-refreshed-token',
                user: { _id: 'u1', username: 'trader' },
              },
            },
          };
        }

        // Check if token was updated
        if (config.headers?.Authorization !== 'Bearer fresh-refreshed-token') {
          const err = new Error('Token expired');
          err.config = config;
          err.response = { status: 401, data: { message: 'Token expired' } };
          throw err;
        }

        return {
          status: 200,
          headers: {},
          config,
          data: { success: true, url: config.url },
        };
      },
    });

    const [res1, res2, res3] = await Promise.all([
      client.get('/users/me'),
      client.get('/portfolio/summary'),
      client.get('/watchlist'),
    ]);

    expect(refreshCount).toBe(1);
    expect(currentToken).toBe('fresh-refreshed-token');
    expect(res1.data.url).toBe('/users/me');
    expect(res2.data.url).toBe('/portfolio/summary');
    expect(res3.data.url).toBe('/watchlist');
  });

  test('when refresh fails, calls onAuthFailed and cleanly resets inFlightRefresh', async () => {
    let authFailedCalled = false;
    let refreshCalls = 0;

    const client = createApiClient({
      onAuthFailed: () => {
        authFailedCalled = true;
      },
      adapter: async (config) => {
        if (config.url?.includes('/auth/refresh')) {
          refreshCalls += 1;
          const err = new Error('Refresh token revoked');
          err.config = config;
          err.response = { status: 401, data: { message: 'Revoked' } };
          throw err;
        }

        const err = new Error('Unauthorized');
        err.config = config;
        err.response = { status: 401, data: { message: 'Unauthorized' } };
        throw err;
      },
    });

    await expect(client.get('/orders')).rejects.toThrow();
    expect(authFailedCalled).toBe(true);
    expect(refreshCalls).toBe(1);

    // Next 401 initiates a new refresh attempt (inFlightRefresh was reset)
    await expect(client.get('/stocks')).rejects.toThrow();
    expect(refreshCalls).toBe(2);
  });

  test('when refresh returns empty accessToken, rejects original request', async () => {
    const client = createApiClient({
      adapter: async (config) => {
        if (config.url?.includes('/auth/refresh')) {
          return {
            status: 200,
            headers: {},
            config,
            data: { success: true, data: { accessToken: null } },
          };
        }
        const err = new Error('Unauthorized');
        err.config = config;
        err.response = { status: 401 };
        throw err;
      },
    });

    await expect(client.get('/orders')).rejects.toThrow();
  });

  test('bindStoreToApiClient correctly dispatches setCredentials and clearCredentials on store', async () => {
    const store = createAppStore({
      auth: { accessToken: 'initial-token', user: { _id: 'u1' }, bootstrapped: true },
    });

    const bound = bindStoreToApiClient(store);
    expect(bound).toBeDefined();

    // Verify bound client is returned by getBoundApiClient
    expect(getBoundApiClient()).toBe(bound);

    // Test onTokenRefreshed callback dispatching setCredentials
    bound.defaults.adapter = async (config) => {
      if (config.url?.includes('/auth/refresh')) {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: { accessToken: 'new-store-token', user: { _id: 'u1', username: 'refreshed' } },
          },
        };
      }
      if (config.headers?.Authorization !== 'Bearer new-store-token') {
        const err = new Error('Expired');
        err.config = config;
        err.response = { status: 401, data: {} };
        throw err;
      }
      return { status: 200, headers: {}, config, data: { ok: true } };
    };

    await bound.get('/orders');
    expect(store.getState().auth.accessToken).toBe('new-store-token');
    expect(store.getState().auth.user.username).toBe('refreshed');

    // Test onAuthFailed callback dispatching clearCredentials
    bound.defaults.adapter = async (config) => {
      if (config.url?.includes('/auth/refresh')) {
        const err = new Error('Token revoked');
        err.config = config;
        err.response = { status: 401, data: {} };
        throw err;
      }
      const err = new Error('Expired');
      err.config = config;
      err.response = { status: 401, data: {} };
      throw err;
    };

    await expect(bound.get('/orders')).rejects.toThrow();
    expect(store.getState().auth.accessToken).toBeNull();
    expect(store.getState().auth.user).toBeNull();
  });
});
