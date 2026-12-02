import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import { AppShell } from '../src/components/AppShell.jsx';
import {
  CommandPalette,
  EmptyState,
  Input,
  Select,
  Skeleton,
  SkeletonCard,
  SkeletonTable,
  SkeletonText,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from '../src/components/ui/index.js';
import HistoryPage from '../src/pages/user/HistoryPage.jsx';
import OrdersPage from '../src/pages/user/OrdersPage.jsx';
import ProfilePage from '../src/pages/user/ProfilePage.jsx';
import TerminalPage from '../src/pages/user/TerminalPage.jsx';
import WatchlistPage from '../src/pages/user/WatchlistPage.jsx';

describe('Milestone 7 Accessibility, UI Primitives, AppShell, Terminal, Watchlist & Profile Flows', () => {
  test('UI Primitives (Input, Select, Tabs, EmptyState, Skeletons) render cleanly and pass jest-axe', async () => {
    const onTabChange = jest.fn();
    const onEmptyAction = jest.fn();

    const { container } = render(
      <div>
        <Input
          label="Account Label"
          placeholder="Main"
          helperText="Nickname for account"
          required
        />
        <Input label="Invalid Input" error="Value is invalid" defaultValue="bad" />
        <Select
          label="Order Type"
          options={[
            { value: 'MARKET', label: 'Market' },
            { value: 'LIMIT', label: 'Limit' },
          ]}
          value="MARKET"
          onChange={() => {}}
        />
        <Tabs value="tab1" onChange={onTabChange}>
          <TabList>
            <Tab value="tab1" badge="3">
              Positions
            </Tab>
            <Tab value="tab2" variant="underline">
              History
            </Tab>
          </TabList>
          <TabPanel value="tab1">
            <p>Active positions panel</p>
          </TabPanel>
          <TabPanel value="tab2">
            <p>History panel</p>
          </TabPanel>
        </Tabs>
        <EmptyState
          title="No open orders"
          description="Place an order to see it listed here."
          actionLabel="Explore Markets"
          onAction={onEmptyAction}
        />
        <Skeleton className="h-4 w-20" />
        <SkeletonText lines={2} />
        <SkeletonCard />
        <SkeletonTable rows={2} cols={2} />
      </div>,
    );

    expect(screen.getByText('Active positions panel')).toBeInTheDocument();
    expect(screen.getByText('Value is invalid')).toHaveAttribute('role', 'alert');

    fireEvent.click(screen.getByRole('tab', { name: /history/i }));
    expect(onTabChange).toHaveBeenCalledWith('tab2');

    fireEvent.click(screen.getByRole('button', { name: /explore markets/i }));
    expect(onEmptyAction).toHaveBeenCalledTimes(1);

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('CommandPalette keyboard navigation (ArrowDown, ArrowUp, Enter, Escape) and AppShell drawer/logout modal pass jest-axe', async () => {
    const store = createAppStore({
      auth: {
        accessToken: 'tok',
        user: {
          _id: 'u1',
          displayName: 'Sam Trader',
          username: 'sam_t',
          role: 'USER',
          preferences: { theme: 'dark' },
        },
        bootstrapped: true,
      },
    });
    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => {
      if (config.url === '/stocks') {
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
                  quote: { price: '190.00', changePercent: '1.15', source: 'SIMULATED' },
                },
              ],
            },
          },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true, data: {} } };
    };

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<div>Dashboard Workspace Body</div>} />
              <Route path="/login" element={<div>Login View</div>} />
              <Route path="/stocks/:symbol" element={<div>Stock AAPL Route</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    expect(screen.getByText('Dashboard Workspace Body')).toBeInTheDocument();

    // Floating side & mobile docks use real NavLink routes and highlight the active route
    const workspaceNav = screen.getByRole('navigation', { name: /workspace navigation/i });
    expect(workspaceNav).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /mobile navigation/i })).toBeInTheDocument();
    const activeDashboardLink = workspaceNav.querySelector('[aria-current="page"]');
    expect(activeDashboardLink).toHaveAttribute('href', '/dashboard');

    // Notifications modal opens cleanly
    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));
    expect(screen.getByRole('dialog', { name: /workspace notices/i })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /workspace notices/i })).not.toBeInTheDocument();

    // Ctrl+K shortcut opens CommandPalette and Escape closes it
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    fireEvent.keyDown(document, { key: 'ArrowUp' });
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('CommandPalette navigates with Enter and supports explicit close', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'ADMIN' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => ({
      status: 200,
      headers: {},
      config,
      data: {
        success: true,
        data: {
          stocks: [{ symbol: 'MSFT', name: 'Microsoft Corp.', quote: { price: '420.00' } }],
        },
      },
    });
    const onClose = jest.fn();

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/market']}>
          <Routes>
            <Route
              path="/market"
              element={<CommandPalette isOpen={true} onClose={onClose} isAdmin={true} />}
            />
            <Route path="/stocks/MSFT" element={<div>MSFT Target</div>} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('MSFT')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('MSFT Target')).toBeInTheDocument();
  });

  test('TerminalPage switches dock tabs, cancels open order, and passes jest-axe', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    let cancelledOrderId = null;

    client.defaults.adapter = async (config) => {
      if (config.url === '/stocks') {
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
                  quote: {
                    price: '190.00',
                    change: '1.20',
                    changePercent: '0.64',
                    source: 'SIMULATED',
                  },
                },
              ],
            },
          },
        };
      }
      if (config.url === '/stocks/AAPL') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              stock: {
                symbol: 'AAPL',
                name: 'Apple Inc.',
                isTradable: true,
                quote: {
                  price: '190.00',
                  change: '1.20',
                  changePercent: '0.64',
                  source: 'SIMULATED',
                },
              },
            },
          },
        };
      }
      if (config.url?.includes('/history')) {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              candles: [
                { time: '2026-01-01', open: 185, high: 192, low: 184, close: 190, volume: 1000000 },
              ],
            },
          },
        };
      }
      if (config.url === '/orders' && config.method?.toLowerCase() === 'get') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              orders: [
                {
                  _id: 'ord_open_1',
                  symbol: 'AAPL',
                  side: 'BUY',
                  type: 'LIMIT',
                  timeInForce: 'GTC',
                  quantity: 5,
                  limitPrice: '185.00',
                  status: 'OPEN',
                },
              ],
            },
          },
        };
      }
      if (config.url === '/orders/ord_open_1' && config.method?.toLowerCase() === 'delete') {
        cancelledOrderId = 'ord_open_1';
        return { status: 200, headers: {}, config, data: { success: true, data: {} } };
      }
      if (config.url === '/portfolio/holdings') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              holdings: [
                {
                  symbol: 'AAPL',
                  quantity: 10,
                  avgCost: '180.00',
                  marketValue: '1900.00',
                  unrealizedPnl: '100.00',
                  unrealizedPnlPct: '5.55',
                },
              ],
            },
          },
        };
      }
      return {
        status: 200,
        headers: {},
        config,
        data: {
          success: true,
          data: { summary: { availableCash: '90000.00' }, session: 'OPEN', trades: [] },
        },
      };
    };

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/terminal?symbol=AAPL']}>
          <TerminalPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText(/open orders \(1\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(cancelledOrderId).toBe('ord_open_1');
    });

    fireEvent.click(screen.getByRole('button', { name: /positions \(1\)/i }));
    expect(screen.getByText('$1,900.00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /aapl orders/i }));
    expect(screen.getByText('(LIMIT)')).toBeInTheDocument();

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('WatchlistPage adds symbol, rolls back failed optimistic delete, and passes jest-axe', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    let addedSymbol = null;

    client.defaults.adapter = async (config) => {
      if (config.url === '/watchlist' && config.method?.toLowerCase() === 'get') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              items: [
                {
                  symbol: 'RELIANCE',
                  name: 'Reliance Industries Limited',
                  exchange: 'NSE',
                  addedAt: new Date().toISOString(),
                  quote: {
                    price: '36.40',
                    change: '0.80',
                    changePercent: '2.25',
                    source: 'SIMULATED',
                  },
                },
                {
                  symbol: 'NVDA',
                  name: 'NVIDIA Corporation',
                  exchange: 'NASDAQ',
                  addedAt: new Date().toISOString(),
                  quote: {
                    price: '132.40',
                    change: '2.10',
                    changePercent: '1.61',
                    source: 'SIMULATED',
                  },
                },
              ],
            },
          },
        };
      }
      if (config.url === '/watchlist' && config.method?.toLowerCase() === 'post') {
        addedSymbol = JSON.parse(config.data).symbol;
        return { status: 201, headers: {}, config, data: { success: true, data: {} } };
      }
      if (config.url === '/watchlist/NVDA' && config.method?.toLowerCase() === 'delete') {
        const err = new Error('Server error');
        err.response = { status: 500, data: { message: 'Temporary error' } };
        throw err;
      }
      return { status: 200, headers: {}, config, data: { success: true, data: {} } };
    };

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter>
          <WatchlistPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('NVDA')).toBeInTheDocument();
    expect(screen.getByText('RELIANCE')).toBeInTheDocument();
    expect(screen.getByText('NSE')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/add stock symbol/i), { target: { value: 'MSFT' } });
    fireEvent.click(screen.getByRole('button', { name: /^add$/i }));

    await waitFor(() => {
      expect(addedSymbol).toBe('MSFT');
    });

    // Trigger failed remove -> rolls back so NVDA remains visible
    fireEvent.click(screen.getByRole('button', { name: /remove nvda/i }));
    await waitFor(() => {
      expect(screen.getByText('NVDA')).toBeInTheDocument();
    });

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('ProfilePage saves display name, preferences, password, and revokes sessions', async () => {
    const store = createAppStore({
      auth: {
        accessToken: 'tok',
        user: {
          _id: 'u1',
          displayName: 'Alex Trader',
          username: 'alex_t',
          email: 'alex@example.com',
          role: 'USER',
          preferences: { theme: 'dark', defaultOrderType: 'MARKET' },
        },
        bootstrapped: true,
      },
    });
    const client = getBoundApiClient();
    const calls = [];

    client.defaults.adapter = async (config) => {
      calls.push(`${config.method?.toUpperCase()} ${config.url}`);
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
                  userAgent: 'Edge Windows',
                  createdAt: new Date().toISOString(),
                },
              ],
            },
          },
        };
      }
      return {
        status: 200,
        headers: {},
        config,
        data: { success: true, data: { user: store.getState().auth.user } },
      };
    };

    render(
      <Provider store={store}>
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('Edge Windows')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Alex Updated' } });
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));

    fireEvent.click(screen.getByRole('button', { name: /save preferences/i }));

    fireEvent.change(screen.getByLabelText(/current password/i), {
      target: { value: 'CurrentPass123!' },
    });
    fireEvent.change(screen.getByLabelText(/new password/i), {
      target: { value: 'NextStrongPass123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    fireEvent.click(screen.getByRole('button', { name: /^revoke$/i }));

    await waitFor(() => {
      expect(calls).toContain('PATCH /users/me');
      expect(calls).toContain('POST /auth/change-password');
      expect(calls).toContain('DELETE /auth/sessions/fam1');
    });
  });

  test('OrdersPage Completed tab and HistoryPage Side / Deposit / Withdrawal filters work cleanly', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    const orderStatuses = [];
    const tradeSides = [];

    client.defaults.adapter = async (config) => {
      if (config.url === '/orders') {
        orderStatuses.push(config.params?.status || '');
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              orders: [
                {
                  _id: 'ord_comp_1',
                  symbol: 'RELIANCE',
                  side: 'BUY',
                  type: 'MARKET',
                  quantity: 30,
                  avgFillPrice: '34.2000',
                  status: 'EXECUTED',
                  createdAt: new Date().toISOString(),
                },
              ],
            },
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
          },
        };
      }
      if (config.url === '/trades') {
        tradeSides.push(config.params?.side || '');
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              trades: [
                {
                  _id: 'tr_buy_1',
                  symbol: 'RELIANCE',
                  side: 'BUY',
                  quantity: 30,
                  price: '34.20',
                  notional: '1026.00',
                  executedAt: new Date().toISOString(),
                },
              ],
            },
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
          },
        };
      }
      if (config.url === '/transactions') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              transactions: [
                {
                  _id: 'tx_dep_1',
                  sequence: 2,
                  type: 'ADMIN_ADJUSTMENT',
                  amount: '15000.00',
                  balanceAfter: '115000.00',
                  description: 'Simulated cash deposit — Brokerage top-up',
                  createdAt: new Date().toISOString(),
                },
                {
                  _id: 'tx_wd_1',
                  sequence: 9,
                  type: 'ADMIN_ADJUSTMENT',
                  amount: '-5000.00',
                  balanceAfter: '104044.00',
                  description: 'Simulated cash withdrawal — Bank transfer',
                  createdAt: new Date().toISOString(),
                },
              ],
            },
            meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
          },
        };
      }
      return {
        status: 200,
        headers: {},
        config,
        data: { success: true, data: { summary: { availableCash: '102165.00' } } },
      };
    };

    const { unmount } = render(
      <Provider store={store}>
        <MemoryRouter>
          <OrdersPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('RELIANCE')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^completed$/i }));
    await waitFor(() => {
      expect(orderStatuses).toContain('EXECUTED');
    });
    unmount();

    render(
      <Provider store={store}>
        <MemoryRouter>
          <HistoryPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('RELIANCE')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/filter trades by side/i), {
      target: { value: 'SELL' },
    });
    await waitFor(() => {
      expect(tradeSides).toContain('SELL');
    });

    fireEvent.click(screen.getByRole('button', { name: /cash ledger/i }));
    expect(await screen.findByText(/brokerage top-up/i)).toBeInTheDocument();
    expect(screen.getByText(/bank transfer/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/filter ledger by transaction type/i), {
      target: { value: 'WITHDRAWAL' },
    });
    expect(screen.queryByText(/brokerage top-up/i)).not.toBeInTheDocument();
    expect(screen.getByText(/bank transfer/i)).toBeInTheDocument();
  });
});
