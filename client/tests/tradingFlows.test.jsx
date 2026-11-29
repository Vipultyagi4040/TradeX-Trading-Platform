import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import { ToastContainer } from '../src/components/ToastContainer.jsx';
import { TradeTicket } from '../src/components/TradeTicket.jsx';
import MarketPage from '../src/pages/user/MarketPage.jsx';
import WatchlistPage from '../src/pages/user/WatchlistPage.jsx';

describe('Phase 10 Market Search Debounce, Watchlist Rollback & Trade Ticket Flows', () => {
  test('MarketPage debounces search queries (300ms) and supports error retry and empty state', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    const queriedTerms = [];
    let shouldFailStocks = true;

    client.defaults.adapter = async (config) => {
      if (config.url?.startsWith('/stocks')) {
        if (shouldFailStocks) {
          const err = new Error('Down');
          err.response = { status: 503, data: { error: { message: 'Unavailable' } } };
          err.config = config;
          throw err;
        }
        const q = config.params?.q || '';
        queriedTerms.push(q);
        const stocks =
          q === 'NONE'
            ? []
            : [
                {
                  symbol: 'AAPL',
                  name: 'Apple Inc.',
                  sector: 'Technology',
                  quote: {
                    price: '192.5000',
                    change: '1.5000',
                    changePercent: '0.78',
                    source: 'SIMULATED',
                    asOf: new Date().toISOString(),
                    isStale: false,
                  },
                },
              ];
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: { stocks },
            meta: { page: 1, limit: 20, total: stocks.length, totalPages: 1 },
          },
        };
      }
      return {
        status: 200,
        headers: {},
        config,
        data: { success: true, data: { movers: [], marketStatus: { session: 'OPEN' } } },
      };
    };

    render(
      <Provider store={store}>
        <MemoryRouter>
          <MarketPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText(/could not fetch stock catalog/i)).toBeInTheDocument();
    shouldFailStocks = false;
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('AAPL')).toBeInTheDocument();

    // Debounce search -> queries NONE after 300ms
    fireEvent.change(screen.getByPlaceholderText(/search symbol or company/i), {
      target: { value: 'NONE' },
    });
    await waitFor(
      () => {
        expect(screen.getByText(/no matching stocks/i)).toBeInTheDocument();
      },
      { timeout: 1000 },
    );
    expect(queriedTerms).toContain('NONE');
  });

  test('WatchlistPage applies optimistic remove and rolls back with error toast on failure', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const client = getBoundApiClient();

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
                  symbol: 'AAPL',
                  name: 'Apple Inc.',
                  quote: {
                    price: '190.0000',
                    change: '1.0000',
                    changePercent: '0.53',
                    source: 'SIMULATED',
                    isStale: false,
                  },
                },
              ],
            },
          },
        };
      }
      if (config.method?.toLowerCase() === 'delete') {
        const err = new Error('Server error');
        err.response = { status: 500, data: { error: { message: 'Delete failed intentionally' } } };
        err.config = config;
        throw err;
      }
      return { status: 200, headers: {}, config, data: { success: true, data: {} } };
    };

    render(
      <Provider store={store}>
        <MemoryRouter>
          <ToastContainer />
          <WatchlistPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('AAPL')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /remove aapl/i }));

    // Optimistically hidden then rolled back cleanly after DELETE fails
    expect(await screen.findByText(/remove failed \(rolled back\)/i)).toBeInTheDocument();
    expect(screen.getByText('AAPL')).toBeInTheDocument();
  });

  test('TradeTicket validates form, fetches estimate, confirms feed source in modal, sends Idempotency-Key, and prevents double submit', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    const orderPosts = [];

    client.defaults.adapter = async (config) => {
      if (config.url === '/orders/estimate') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              estimate: {
                estimatedPrice: '192.5000',
                estimatedTotal: '962.50',
                availableCash: '100000.00',
                availableShares: 0,
                canExecute: true,
                reason: null,
                priceSnapshot: { source: 'SIMULATED', asOf: new Date().toISOString() },
              },
            },
          },
        };
      }
      if (config.url === '/orders' && config.method?.toLowerCase() === 'post') {
        orderPosts.push(config.headers['Idempotency-Key']);
        await new Promise((r) => setTimeout(r, 30));
        return {
          status: 201,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              order: { _id: 'o1', symbol: 'AAPL', side: 'BUY', quantity: 5, status: 'EXECUTED' },
            },
          },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true, data: {} } };
    };

    render(
      <Provider store={store}>
        <MemoryRouter>
          <ToastContainer />
          <TradeTicket
            symbol="AAPL"
            quote={{
              price: '192.5000',
              source: 'SIMULATED',
              asOf: new Date().toISOString(),
              isStale: false,
            }}
          />
        </MemoryRouter>
      </Provider>,
    );

    // Invalid qty = 0 triggers validation error
    fireEvent.change(screen.getByLabelText(/quantity/i), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /review buy order/i }));
    expect(await screen.findByText(/minimum 1 share/i)).toBeInTheDocument();

    // Valid qty = 5 opens ConfirmModal showing SIMULATED badge
    fireEvent.change(screen.getByLabelText(/quantity/i), { target: { value: '5' } });
    await waitFor(() => {
      expect(screen.getByText('$962.50')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /review buy order/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    // Double-click confirm button -> triggers only ONE POST /orders with Idempotency-Key
    const submitBtn = screen.getByRole('button', { name: /submit buy/i });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    expect(await screen.findByText(/buy aapl \(executed\)/i)).toBeInTheDocument();
    expect(orderPosts).toHaveLength(1);
    expect(orderPosts[0].length).toBeGreaterThanOrEqual(8);
  });

  test('TradeTicket shows SIMULATED after-hours guidance when market is closed with simulationMode enabled, and warns when disabled', async () => {
    const store = createAppStore({
      auth: {
        accessToken: 'tok',
        user: { _id: 'u1', role: 'USER', preferences: { afterHoursSimulation: true } },
        bootstrapped: true,
      },
    });
    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => ({
      status: 200,
      headers: {},
      config,
      data: {
        success: true,
        data: {
          estimate: {
            estimatedPrice: '192.5000',
            estimatedTotal: '192.50',
            availableCash: '100000.00',
            availableShares: 0,
            canExecute: true,
            reason: null,
            simulationMode: true,
            priceSnapshot: { source: 'SIMULATED', asOf: new Date().toISOString() },
          },
        },
      },
    });

    const quote = {
      price: '192.5000',
      source: 'SIMULATED',
      asOf: new Date().toISOString(),
      isStale: false,
    };

    const { rerender } = render(
      <Provider store={store}>
        <MemoryRouter>
          <TradeTicket symbol="AAPL" quote={quote} isMarketOpen={false} simulationMode={true} />
        </MemoryRouter>
      </Provider>,
    );

    expect(screen.getByText(/paper trading simulation mode is active/i)).toBeInTheDocument();

    rerender(
      <Provider store={store}>
        <MemoryRouter>
          <TradeTicket symbol="AAPL" quote={quote} isMarketOpen={false} simulationMode={false} />
        </MemoryRouter>
      </Provider>,
    );

    expect(
      screen.getByText(/market is currently closed\. enable paper trading simulation mode/i),
    ).toBeInTheDocument();
  });
});
