import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import ForgotPasswordPage from '../src/pages/public/ForgotPasswordPage.jsx';
import ResetPasswordPage from '../src/pages/public/ResetPasswordPage.jsx';
import ProfilePage from '../src/pages/user/ProfilePage.jsx';
import { applyThemeToDom } from '../src/lib/theme.js';

describe('Milestone 5 Public Auth Recovery & Profile Settings', () => {
  afterEach(() => {
    localStorage.clear();
    applyThemeToDom('dark');
    jest.restoreAllMocks();
  });

  test('ForgotPasswordPage submits email cleanly and passes jest-axe', async () => {
    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => ({
      status: 202,
      headers: {},
      config,
      data: { success: true },
    });

    const { container } = render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'trader@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send reset instructions/i }));

    expect(
      await screen.findByText(/if an account exists for that email, a password reset link/i),
    ).toBeInTheDocument();

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('ResetPasswordPage submits reset token + passphrase cleanly and passes jest-axe', async () => {
    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => ({
      status: 200,
      headers: {},
      config,
      data: { success: true },
    });

    const { container } = render(
      <MemoryRouter initialEntries={['/reset-password?token=valid_reset_token_123456']}>
        <ResetPasswordPage />
      </MemoryRouter>,
    );

    expect(screen.getByLabelText(/reset token/i)).toHaveValue('valid_reset_token_123456');
    fireEvent.change(screen.getByLabelText(/new password/i), {
      target: { value: 'NewStrongPass123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /reset password/i }));

    expect(await screen.findByText(/password updated\. you can now sign in/i)).toBeInTheDocument();

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('ProfilePage updates profile without touching localStorage for auth tokens and passes jest-axe', async () => {
    const setItemSpy = jest.spyOn(Storage.prototype, 'setItem');
    const store = createAppStore({
      auth: {
        accessToken: 'tok',
        user: {
          _id: 'u1',
          displayName: 'Alex Trader',
          username: 'alex_trader',
          email: 'alex@example.com',
          role: 'USER',
          preferences: { theme: 'dark', defaultOrderType: 'MARKET' },
        },
        bootstrapped: true,
      },
    });
    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => {
      if (config.url === '/auth/sessions') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              sessions: [
                {
                  familyId: 'fam1',
                  userAgent: 'Chrome Windows',
                  createdAt: new Date().toISOString(),
                },
              ],
            },
          },
        };
      }
      if (config.url === '/users/me' && config.method?.toLowerCase() === 'patch') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              user: { ...store.getState().auth.user, displayName: 'Alex Updated' },
            },
          },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true, data: {} } };
    };

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('Chrome Windows')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /light/i }));
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(setItemSpy).toHaveBeenCalledTimes(1);
    expect(setItemSpy).toHaveBeenCalledWith('tradex:theme', 'light');

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('ProfilePage revokes active session using backend session id and updates simulation preference', async () => {
    const store = createAppStore({
      auth: {
        accessToken: 'tok',
        user: {
          _id: 'u1',
          displayName: 'Alex Trader',
          username: 'alex_trader',
          email: 'alex@example.com',
          role: 'USER',
          preferences: { theme: 'dark', defaultOrderType: 'MARKET', afterHoursSimulation: true },
        },
        bootstrapped: true,
      },
    });
    const client = getBoundApiClient();
    const deleteUrls = [];
    let patchedPrefs = null;
    let revoked = false;

    client.defaults.adapter = async (config) => {
      if (config.url === '/auth/sessions' && config.method?.toLowerCase() === 'get') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              sessions: revoked
                ? []
                : [
                    {
                      id: 'fam-uuid-1234',
                      userAgent: 'Edge Windows',
                      createdAt: new Date().toISOString(),
                      isCurrent: false,
                    },
                  ],
            },
          },
        };
      }
      if (config.url?.startsWith('/auth/sessions/') && config.method?.toLowerCase() === 'delete') {
        deleteUrls.push(config.url);
        revoked = true;
        return { status: 204, headers: {}, config, data: '' };
      }
      if (config.url === '/market/status') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              marketStatus: {
                isOpen: false,
                session: 'CLOSED',
                simulationMode: true,
                canTradeAfterHours: true,
              },
            },
          },
        };
      }
      if (config.url === '/users/me' && config.method?.toLowerCase() === 'patch') {
        patchedPrefs = JSON.parse(config.data);
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              user: { ...store.getState().auth.user, preferences: patchedPrefs.preferences },
            },
          },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true, data: {} } };
    };

    render(
      <Provider store={store}>
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('Edge Windows')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^revoke$/i }));

    await waitFor(() => {
      expect(deleteUrls).toEqual(['/auth/sessions/fam-uuid-1234']);
      expect(screen.queryByText('Edge Windows')).not.toBeInTheDocument();
    });

    const simCheckbox = screen.getByLabelText(/paper trading simulation mode/i);
    expect(simCheckbox).toBeChecked();
    fireEvent.click(simCheckbox);
    fireEvent.click(screen.getByRole('button', { name: /save preferences/i }));

    await waitFor(() => {
      expect(patchedPrefs?.preferences?.afterHoursSimulation).toBe(false);
    });
  });
});
