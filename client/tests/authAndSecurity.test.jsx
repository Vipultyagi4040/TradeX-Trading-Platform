import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import { AdminRoute } from '../src/features/auth/AdminRoute.jsx';
import { ProtectedRoute } from '../src/features/auth/ProtectedRoute.jsx';
import { createApiClient } from '../src/lib/apiClient.js';
import LoginPage from '../src/pages/public/LoginPage.jsx';
import RegisterPage from '../src/pages/public/RegisterPage.jsx';

function renderWithStore(ui, { store, initialEntries = ['/'] } = {}) {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </Provider>,
  );
}

describe('Phase 10 Auth, Guards, No Web-Storage Spy & Single-Flight Refresh', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('login form validates fields, displays server errors, and stores token in Redux memory only (no web storage)', async () => {
    const setItemSpy = jest.spyOn(Storage.prototype, 'setItem');
    const store = createAppStore({ auth: { accessToken: null, user: null, bootstrapped: true } });
    const client = getBoundApiClient();

    let loginCalls = 0;
    client.defaults.adapter = async (config) => {
      loginCalls += 1;
      const body = JSON.parse(config.data || '{}');
      if (body.email === 'fail@example.com') {
        const err = new Error('Unauthorized');
        err.response = {
          status: 401,
          data: {
            success: false,
            error: { code: 'UNAUTHENTICATED', message: 'Invalid email or password' },
          },
        };
        err.config = config;
        throw err;
      }
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: {
          success: true,
          data: {
            accessToken: 'in-memory-jwt-token',
            user: {
              _id: 'u1',
              email: body.email,
              displayName: 'Trader',
              username: 'trader',
              role: 'USER',
            },
          },
        },
      };
    };

    renderWithStore(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<p>Dashboard View</p>} />
      </Routes>,
      { store, initialEntries: ['/login'] },
    );

    // Invalid empty submit -> Zod errors
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText(/enter a valid email/i)).toBeInTheDocument();

    // Server error display
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'fail@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'SomePass12345!' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid email or password/i);

    // Valid submit -> Redux state holds token, Storage.setItem never called
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'ok@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Dashboard View')).toBeInTheDocument();
    expect(loginCalls).toBe(2);
    expect(store.getState().auth.accessToken).toBe('in-memory-jwt-token');
    expect(setItemSpy).not.toHaveBeenCalled();
  });

  test('register form validates password length & displays strength meter', async () => {
    const store = createAppStore({ auth: { accessToken: null, user: null, bootstrapped: true } });

    renderWithStore(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
      </Routes>,
      { store, initialEntries: ['/register'] },
    );

    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Alice' } });
    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'alice_1' } });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'short' } });

    expect(screen.getByText(/strength: very weak/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText(/at least 12 characters/i)).toBeInTheDocument();
  });

  test('ProtectedRoute and AdminRoute enforce authentication and role redirects', async () => {
    // 1. Unauthenticated -> /login
    const unauthStore = createAppStore({
      auth: { accessToken: null, user: null, bootstrapped: true },
    });
    renderWithStore(
      <Routes>
        <Route path="/login" element={<p>Login Redirected</p>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<p>Secret Dashboard</p>} />
        </Route>
      </Routes>,
      { store: unauthStore, initialEntries: ['/dashboard'] },
    );
    expect(screen.getByText('Login Redirected')).toBeInTheDocument();

    // 2. USER role hitting /admin -> /dashboard
    const userStore = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    renderWithStore(
      <Routes>
        <Route path="/dashboard" element={<p>User Home</p>} />
        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<p>Admin Panel</p>} />
        </Route>
      </Routes>,
      { store: userStore, initialEntries: ['/admin'] },
    );
    await waitFor(() => {
      expect(screen.getByText('User Home')).toBeInTheDocument();
    });
  });

  test('axios interceptor shares a single in-flight refresh across concurrent 401 responses', async () => {
    let activeToken = 'expired-token';
    let refreshCount = 0;

    const api = createApiClient({
      getAccessToken: () => activeToken,
      onTokenRefreshed: ({ accessToken }) => {
        activeToken = accessToken;
      },
      onAuthFailed: () => {
        activeToken = null;
      },
      adapter: async (config) => {
        if (config.url?.includes('/auth/refresh')) {
          refreshCount += 1;
          await new Promise((r) => setTimeout(r, 20));
          return {
            status: 200,
            statusText: 'OK',
            headers: {},
            config,
            data: { success: true, data: { accessToken: 'fresh-token-123' } },
          };
        }

        if (config.headers?.Authorization !== 'Bearer fresh-token-123') {
          const err = new Error('Expired');
          err.config = config;
          err.response = { status: 401, data: { success: false } };
          throw err;
        }

        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { ok: true, url: config.url },
        };
      },
    });

    const results = await Promise.all([
      api.get('/portfolio/summary'),
      api.get('/orders'),
      api.get('/watchlist'),
      api.get('/stocks'),
    ]);

    expect(refreshCount).toBe(1);
    expect(activeToken).toBe('fresh-token-123');
    expect(results.every((r) => r.data.ok)).toBe(true);
  });
});
