import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import AdminAuditPage from '../src/pages/admin/AdminAuditPage.jsx';
import AdminDashboardPage from '../src/pages/admin/AdminDashboardPage.jsx';
import AdminOrdersPage from '../src/pages/admin/AdminOrdersPage.jsx';
import AdminStocksPage from '../src/pages/admin/AdminStocksPage.jsx';
import AdminUsersPage from '../src/pages/admin/AdminUsersPage.jsx';

describe('Milestone 6 & 7 Admin Overview, Users, Stocks, Orders, Settings & Audit Pages', () => {
  test('AdminDashboardPage renders metrics, symbols, alerts and passes jest-axe', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'a1', role: 'ADMIN' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => {
      if (config.url === '/admin/stats') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              stats: {
                users: { total: 42, active: 40, suspended: 2, newLast7d: 5 },
                orders: { executed: 120, open: 8, last24h: 19 },
                provider: { name: 'mock', status: { session: 'CLOSED' } },
                topSymbols: [{ symbol: 'AAPL', orderCount: 35, totalShares: 420 }],
              },
            },
          },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true, data: { flags: [] } } };
    };

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter>
          <AdminDashboardPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('AAPL')).toBeInTheDocument();
    expect(screen.getByText(/no active alerts/i)).toBeInTheDocument();

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('AdminAuditPage updates full platform settings payload and passes jest-axe', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'a1', role: 'ADMIN' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    let patchBody = null;
    let settingsGets = 0;

    client.defaults.adapter = async (config) => {
      if (config.url === '/admin/settings' && config.method?.toLowerCase() === 'get') {
        settingsGets += 1;
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              settings: {
                startingCash: '100000.00',
                commission: '0.00',
                marketHoursOverride: settingsGets > 1 ? 'always_open' : 'default',
                orderMaxGtcDays: 30,
                staleQuoteSeconds: 60,
                registrationEnabled: true,
                suspiciousNotionalThreshold: '50000.00',
              },
            },
          },
        };
      }
      if (config.url === '/admin/settings' && config.method?.toLowerCase() === 'patch') {
        patchBody = JSON.parse(config.data);
        return {
          status: 200,
          headers: {},
          config,
          data: { success: true, data: { settings: patchBody } },
        };
      }
      return {
        status: 200,
        headers: {},
        config,
        data: {
          success: true,
          data: { auditLogs: [] },
          meta: { page: 1, limit: 50, total: 0, totalPages: 1 },
        },
      };
    };

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter>
          <AdminAuditPage />
        </MemoryRouter>
      </Provider>,
    );

    const hoursSelect = await screen.findByLabelText(/market hours mode/i);
    fireEvent.change(hoursSelect, { target: { value: 'always_open' } });
    fireEvent.change(screen.getByLabelText(/admin password/i), {
      target: { value: 'AdminSecret123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save settings/i }));

    await waitFor(() => {
      expect(patchBody).toMatchObject({
        marketHoursOverride: 'always_open',
        startingCash: '100000.00',
        commission: '0.00',
        orderMaxGtcDays: 30,
        staleQuoteSeconds: 60,
        registrationEnabled: true,
        suspiciousNotionalThreshold: '50000.00',
        password: 'AdminSecret123!',
      });
      expect(settingsGets).toBeGreaterThanOrEqual(2);
      expect(screen.getByLabelText(/admin password/i)).toHaveValue('');
    });

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('AdminUsersPage suspends user, revokes sessions, and passes jest-axe', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'a1', role: 'ADMIN' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    let statusPatch = null;
    let revokeCalled = false;

    client.defaults.adapter = async (config) => {
      if (config.url === '/admin/users' && config.method?.toLowerCase() === 'get') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              users: [
                {
                  _id: 'u2',
                  displayName: 'Jane Trader',
                  username: 'jane_t',
                  email: 'jane@example.com',
                  role: 'USER',
                  status: 'ACTIVE',
                },
              ],
            },
            meta: { page: 1, limit: 25, total: 1, totalPages: 1 },
          },
        };
      }
      if (config.url === '/admin/users/u2/status') {
        statusPatch = JSON.parse(config.data);
        return { status: 200, headers: {}, config, data: { success: true, data: {} } };
      }
      if (config.url === '/admin/users/u2/revoke-sessions') {
        revokeCalled = true;
        return { status: 200, headers: {}, config, data: { success: true, data: {} } };
      }
      return { status: 200, headers: {}, config, data: { success: true, data: {} } };
    };

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter>
          <AdminUsersPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('Jane Trader')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /suspend/i }));
    fireEvent.change(screen.getByLabelText(/audit reason/i), {
      target: { value: 'Suspicious wash activity' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^confirm$/i }));

    await waitFor(() => {
      expect(statusPatch).toEqual({ status: 'SUSPENDED', reason: 'Suspicious wash activity' });
    });

    fireEvent.click(screen.getByRole('button', { name: /force logout/i }));
    await waitFor(() => {
      expect(revokeCalled).toBe(true);
    });

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('AdminStocksPage creates stock, halts symbol, and passes jest-axe', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'a1', role: 'ADMIN' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    let createdStock = null;
    let toggledHalt = null;

    client.defaults.adapter = async (config) => {
      if (config.url === '/admin/stocks' && config.method?.toLowerCase() === 'get') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              stocks: [
                {
                  symbol: 'AAPL',
                  name: 'Apple Inc.',
                  exchange: 'NASDAQ',
                  sector: 'Technology',
                  isTradable: true,
                },
              ],
            },
          },
        };
      }
      if (config.url === '/admin/stocks' && config.method?.toLowerCase() === 'post') {
        createdStock = JSON.parse(config.data);
        return {
          status: 201,
          headers: {},
          config,
          data: { success: true, data: { stock: createdStock } },
        };
      }
      if (config.url === '/admin/stocks/AAPL/trading') {
        toggledHalt = JSON.parse(config.data);
        return {
          status: 200,
          headers: {},
          config,
          data: { success: true, data: { cancelledOrdersCount: 0 } },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true, data: {} } };
    };

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter>
          <AdminStocksPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('AAPL')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^symbol$/i), { target: { value: 'PLTR' } });
    fireEvent.change(screen.getByLabelText(/company name/i), {
      target: { value: 'Palantir Technologies Inc.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add stock/i }));

    await waitFor(() => {
      expect(createdStock).toMatchObject({
        symbol: 'PLTR',
        name: 'Palantir Technologies Inc.',
        exchange: 'NASDAQ',
        sector: 'Technology',
      });
    });

    fireEvent.click(screen.getByRole('button', { name: /halt trading/i }));
    fireEvent.change(screen.getByLabelText(/audit reason/i), {
      target: { value: 'Scheduled volatility halt' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^confirm$/i }));

    await waitFor(() => {
      expect(toggledHalt).toEqual({
        isTradable: false,
        reason: 'Scheduled volatility halt',
      });
    });

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('AdminOrdersPage filters orders and passes jest-axe', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'a1', role: 'ADMIN' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    let seenOpenStatusFilter = false;
    client.defaults.adapter = async (config) => {
      if (config.params?.status === 'OPEN') {
        seenOpenStatusFilter = true;
      }
      return {
        status: 200,
        headers: {},
        config,
        data: {
          success: true,
          data: {
            orders: [
              {
                _id: 'ord1',
                userId: 'u1',
                symbol: 'NVDA',
                side: 'BUY',
                quantity: 5,
                type: 'LIMIT',
                limitPrice: '130.00',
                status: 'OPEN',
                createdAt: new Date().toISOString(),
              },
            ],
          },
          meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
        },
      };
    };

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter>
          <AdminOrdersPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('NVDA')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/filter orders by status/i), {
      target: { value: 'OPEN' },
    });
    await waitFor(() => {
      expect(seenOpenStatusFilter).toBe(true);
    });
    expect(screen.getByDisplayValue('OPEN')).toBeInTheDocument();

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });
});
