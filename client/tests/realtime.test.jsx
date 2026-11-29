import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { api, getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import { AppShell } from '../src/components/AppShell.jsx';
import { ToastContainer } from '../src/components/ToastContainer.jsx';
import { setCredentials } from '../src/features/auth/authSlice.js';
import { selectLiveMarketStatus } from '../src/features/realtime/realtimeSlice.js';
import { resetSocketClientForTest, setSocketFactoryForTest } from '../src/lib/socketClient.js';
import StockDetailPage from '../src/pages/user/StockDetailPage.jsx';

jest.mock('../src/components/CandlestickChart.jsx', () => ({
  CandlestickChart: () => <div data-testid="mock-candlestick-chart" />,
}));

function createFakeSocket() {
  const handlers = new Map();
  const emitted = [];
  const ioHandlers = new Map();

  const socket = {
    connected: false,
    auth: {},
    emitted,
    io: {
      on(evt, fn) {
        ioHandlers.set(evt, fn);
      },
    },
    on(evt, fn) {
      if (!handlers.has(evt)) handlers.set(evt, []);
      handlers.get(evt).push(fn);
    },
    emit(evt, payload) {
      emitted.push({ evt, payload });
    },
    connect() {
      socket.connected = true;
      socket.trigger('connect');
    },
    disconnect() {
      socket.connected = false;
    },
    removeAllListeners() {
      handlers.clear();
      ioHandlers.clear();
    },
    trigger(evt, payload) {
      for (const fn of handlers.get(evt) || []) {
        fn(payload);
      }
    },
  };
  return socket;
}

describe('Phase 11 Frontend Socket.IO integration & offline banner', () => {
  afterEach(() => {
    resetSocketClientForTest();
    setSocketFactoryForTest(null);
  });

  test('AppShell renders accessible reconnecting, disconnected, and offline banners and clears when connected', async () => {
    const fakeSocket = createFakeSocket();
    let createdResolve;
    const socketCreated = new Promise((r) => {
      createdResolve = r;
    });
    setSocketFactoryForTest(() => {
      createdResolve(fakeSocket);
      return fakeSocket;
    });

    const store = createAppStore({
      auth: {
        accessToken: 'jwt-valid',
        user: { _id: 'u1', name: 'Alice', role: 'USER', preferences: { theme: 'dark' } },
        bootstrapped: true,
      },
    });

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<div>Dash Content</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
        <ToastContainer />
      </Provider>,
    );

    await socketCreated;
    expect(await screen.findByText(/reconnecting to live market stream/i)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();

    // Connect -> banner disappears
    act(() => {
      fakeSocket.connect();
    });
    await waitFor(() => {
      expect(screen.queryByText(/reconnecting to live market stream/i)).not.toBeInTheDocument();
    });

    // Server disconnect -> disconnected banner shown
    act(() => {
      fakeSocket.trigger('disconnect', 'io server disconnect');
    });
    expect(await screen.findByText(/real-time feed disconnected/i)).toBeInTheDocument();

    // Browser offline -> offline banner takes precedence
    act(() => {
      fireEvent(window, new Event('offline'));
    });
    expect(
      await screen.findByText(/offline — network connection unavailable/i),
    ).toBeInTheDocument();

    // Browser online + socket reconnects -> clean again
    act(() => {
      fireEvent(window, new Event('online'));
      fakeSocket.connect();
    });
    await waitFor(() => {
      expect(screen.queryByText(/offline —/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/real-time feed disconnected/i)).not.toBeInTheDocument();
    });

    // Order execution event triggers toast
    act(() => {
      fakeSocket.trigger('order:update', {
        order: {
          _id: 'o1',
          symbol: 'AAPL',
          side: 'BUY',
          quantity: 3,
          status: 'EXECUTED',
          avgFillPrice: '195.0000',
        },
      });
    });
    expect(await screen.findByText(/aapl order executed/i)).toBeInTheDocument();
  });

  test('StockDetailPage subscribes on mount, updates live quote, and unsubscribes on unmount', async () => {
    const fakeSocket = createFakeSocket();
    let createdResolve;
    const socketCreated = new Promise((r) => {
      createdResolve = r;
    });
    setSocketFactoryForTest(() => {
      createdResolve(fakeSocket);
      return fakeSocket;
    });

    const store = createAppStore({
      auth: {
        accessToken: 'jwt-valid',
        user: { _id: 'u1', name: 'Alice', role: 'USER', preferences: { theme: 'dark' } },
        bootstrapped: true,
      },
    });
    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => {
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
                  price: '190.0000',
                  change: '1.0000',
                  changePercent: '0.53',
                  source: 'SIMULATED',
                  asOf: new Date().toISOString(),
                  isStale: false,
                },
              },
            },
          },
        };
      }
      if (config.url?.includes('/history')) {
        return { status: 200, headers: {}, config, data: { success: true, data: { candles: [] } } };
      }
      if (config.url?.includes('/profile')) {
        return {
          status: 200,
          headers: {},
          config,
          data: { success: true, data: { profile: null } },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true, data: { items: [] } } };
    };

    const view = render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/stocks/AAPL']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/stocks/:symbol" element={<StockDetailPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    await socketCreated;
    act(() => {
      fakeSocket.connect();
    });

    await waitFor(() => {
      expect(
        fakeSocket.emitted.some(
          (e) => e.evt === 'stock:subscribe' && e.payload.symbols.includes('AAPL'),
        ),
      ).toBe(true);
    });

    expect(await screen.findByText('$190.00')).toBeInTheDocument();

    act(() => {
      fakeSocket.trigger('quote:update', {
        symbol: 'AAPL',
        price: '199.7500',
        change: '10.7500',
        changePercent: '5.68',
        source: 'SIMULATED',
        asOf: new Date().toISOString(),
        isStale: false,
      });
    });

    expect(await screen.findByText('$199.75')).toBeInTheDocument();

    view.unmount();
    expect(
      fakeSocket.emitted.some(
        (e) => e.evt === 'stock:unsubscribe' && e.payload.symbols.includes('AAPL'),
      ),
    ).toBe(true);
  });

  test('market:status event updates realtime slice & invalidates MarketStatus, and rotated JWT reconnects on server expiry disconnect', async () => {
    const fakeSocket = createFakeSocket();
    let createdResolve;
    const socketCreated = new Promise((r) => {
      createdResolve = r;
    });
    setSocketFactoryForTest(() => {
      createdResolve(fakeSocket);
      return fakeSocket;
    });

    const store = createAppStore({
      auth: {
        accessToken: 'jwt-initial',
        user: { _id: 'u1', name: 'Alice', role: 'USER', preferences: { theme: 'dark' } },
        bootstrapped: true,
      },
    });
    let marketStatusCalls = 0;
    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => {
      if (config.url === '/market/status') {
        marketStatusCalls += 1;
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: { marketStatus: { isOpen: false, session: 'CLOSED', simulationMode: true } },
          },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true, data: {} } };
    };

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<div>Dash Content</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    await act(async () => {
      await store.dispatch(api.endpoints.getMarketStatus.initiate());
    });
    expect(marketStatusCalls).toBe(1);

    await socketCreated;
    act(() => {
      fakeSocket.connect();
    });

    // Server broadcasts market:status -> store updated & RTK MarketStatus tag invalidated
    act(() => {
      fakeSocket.trigger('market:status', {
        status: { isOpen: true, session: 'OPEN', simulationMode: false },
      });
    });
    expect(selectLiveMarketStatus(store.getState())).toMatchObject({
      isOpen: true,
      session: 'OPEN',
    });
    await waitFor(() => {
      expect(marketStatusCalls).toBeGreaterThanOrEqual(2);
    });

    // Simulate background Axios token rotation, then prior socket expiry disconnect
    const connectSpy = jest.spyOn(fakeSocket, 'connect');
    act(() => {
      store.dispatch(
        setCredentials({
          accessToken: 'jwt-refreshed',
          user: { _id: 'u1', name: 'Alice', role: 'USER', preferences: { theme: 'dark' } },
        }),
      );
    });
    act(() => {
      fakeSocket.connected = false;
      fakeSocket.trigger('disconnect', 'io server disconnect');
    });
    expect(connectSpy).toHaveBeenCalled();
  });
});
