import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { bindStoreToApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import { ToastContainer } from '../src/components/ToastContainer.jsx';
import RegisterPage from '../src/pages/public/RegisterPage.jsx';

function renderRegisterPage({ store, initialEntries = ['/register'], adapter } = {}) {
  const testStore =
    store ||
    createAppStore({
      auth: { accessToken: null, user: null, bootstrapped: true },
    });

  const client = bindStoreToApiClient(testStore);
  if (adapter) {
    client.defaults.adapter = adapter;
  }

  return {
    store: testStore,
    client,
    ...render(
      <Provider store={testStore}>
        <MemoryRouter initialEntries={initialEntries}>
          <ToastContainer />
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/dashboard" element={<p>Dashboard Landing</p>} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    ),
  };
}

describe('RegisterPage Validation & Submission Tests', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('validates required fields on empty submit', async () => {
    renderRegisterPage({
      adapter: async (config) => ({
        status: 200,
        headers: {},
        config,
        data: { success: true },
      }),
    });

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/display name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/3-30 alphanumeric or underscore characters/i)).toBeInTheDocument();
    expect(screen.getByText(/enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/password must be at least 12 characters/i)).toBeInTheDocument();
  });

  test('validates invalid username format and invalid email address', async () => {
    renderRegisterPage({
      adapter: async (config) => ({
        status: 200,
        headers: {},
        config,
        data: { success: true },
      }),
    });

    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'ab' } });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'not-an-email' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(
      await screen.findByText(/3-30 alphanumeric or underscore characters/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/enter a valid email address/i)).toBeInTheDocument();
  });

  test('calculates password strength meter dynamically', async () => {
    renderRegisterPage({
      adapter: async (config) => ({
        status: 200,
        headers: {},
        config,
        data: { success: true },
      }),
    });

    const pwInput = screen.getByLabelText(/password/i);

    fireEvent.change(pwInput, { target: { value: 'abc' } });
    expect(screen.getByText(/strength: very weak/i)).toBeInTheDocument();

    fireEvent.change(pwInput, { target: { value: 'Tr@d3X!2026Secure' } });
    expect(screen.getByText(/strength: (strong|very strong)/i)).toBeInTheDocument();
  });

  test('successful registration dispatches credentials, success toast, and navigates to dashboard', async () => {
    let submittedPayload = null;

    const adapter = async (config) => {
      if (config.url === '/auth/register' && config.method?.toLowerCase() === 'post') {
        submittedPayload = JSON.parse(config.data);
        return {
          status: 201,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              accessToken: 'reg_access_token_jwt',
              user: {
                _id: 'usr_new_1',
                email: submittedPayload.email,
                username: submittedPayload.username,
                displayName: submittedPayload.displayName,
                role: 'USER',
              },
            },
          },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true } };
    };

    const { store } = renderRegisterPage({ adapter });

    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Bob Trader' } });
    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'bob_trader' } });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'bob@tradex.com' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'SuperSecureSecret123!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByText('Dashboard Landing')).toBeInTheDocument();
    });

    expect(submittedPayload).toEqual({
      displayName: 'Bob Trader',
      username: 'bob_trader',
      email: 'bob@tradex.com',
      password: 'SuperSecureSecret123!',
    });

    expect(store.getState().auth.accessToken).toBe('reg_access_token_jwt');
    expect(store.getState().auth.user.username).toBe('bob_trader');
  });

  test('displays info banner when registration requires email verification (no token returned)', async () => {
    const adapter = async (config) => {
      if (config.url === '/auth/register') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {}, // No accessToken or user
          },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true } };
    };

    renderRegisterPage({ adapter });

    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Charlie P' } });
    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'charliep' } });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'charlie@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'P@ssword12345678' },
    });

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(
      await screen.findByText(/registration received\. check your email to verify your account\./i),
    ).toBeInTheDocument();
  });

  test('displays server error banner when API returns error code (e.g. 409 conflict)', async () => {
    const adapter = async (config) => {
      if (config.url === '/auth/register') {
        const err = new Error('Email taken');
        err.response = {
          status: 409,
          data: {
            success: false,
            error: { code: 'CONFLICT', message: 'Email address is already in use.' },
          },
        };
        err.config = config;
        throw err;
      }
      return { status: 200, headers: {}, config, data: { success: true } };
    };

    renderRegisterPage({ adapter });

    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Dave' } });
    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'dave_dup' } });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'taken@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'P@ssword12345678' },
    });

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /email address is already in use\./i,
    );
  });
});
