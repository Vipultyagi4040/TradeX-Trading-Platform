import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import { TerminalMarketWatch } from '../src/components/TerminalMarketWatch.jsx';
import { TerminalOrderBook } from '../src/components/TerminalOrderBook.jsx';
import { TradeTicket } from '../src/components/TradeTicket.jsx';
import HistoryPage from '../src/pages/user/HistoryPage.jsx';
import PortfolioPage from '../src/pages/user/PortfolioPage.jsx';

describe('Phase 2 Redesign Component & Page Flows', () => {
  test('TerminalMarketWatch filters instruments and calls onSelectSymbol', () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const onSelect = jest.fn();
    const catalog = [
      { symbol: 'AAPL', name: 'Apple Inc.', quote: { price: '192.50', changePercent: '1.25' } },
      { symbol: 'NVDA', name: 'NVIDIA Corp.', quote: { price: '132.60', changePercent: '-0.85' } },
    ];

    render(
      <Provider store={store}>
        <MemoryRouter>
          <TerminalMarketWatch catalog={catalog} selectedSymbol="AAPL" onSelectSymbol={onSelect} />
        </MemoryRouter>
      </Provider>,
    );

    expect(screen.getByText('AAPL')).toBeInTheDocument();
    expect(screen.getByText('NVDA')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/filter market watch symbols/i), {
      target: { value: 'NVDA' },
    });
    expect(screen.queryByText('AAPL')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('NVDA'));
    expect(onSelect).toHaveBeenCalledWith('NVDA');
  });

  test('TerminalOrderBook displays simulated depth with click-to-prefill and Recent Trades tab', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => ({
      status: 200,
      headers: {},
      config,
      data: {
        success: true,
        data: {
          trades: [
            {
              _id: 'tr1',
              symbol: 'AAPL',
              side: 'BUY',
              quantity: 4,
              price: '192.50',
              executedAt: new Date().toISOString(),
            },
          ],
        },
      },
    });

    const onSelectPrice = jest.fn();
    render(
      <Provider store={store}>
        <MemoryRouter>
          <TerminalOrderBook symbol="AAPL" price="192.50" onSelectPrice={onSelectPrice} />
        </MemoryRouter>
      </Provider>,
    );

    expect(screen.getByText('SIMULATED DEPTH')).toBeInTheDocument();
    const depthButtons = screen.getAllByTitle(/use \$/i);
    expect(depthButtons.length).toBeGreaterThanOrEqual(5);
    fireEvent.click(depthButtons[0]);
    expect(onSelectPrice).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /recent trades/i }));
    expect(await screen.findByText('$192.50')).toBeInTheDocument();
  });

  test('TradeTicket shows Stop-Loss simulator notice and supports presetLimitPrice', () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const { rerender } = render(
      <Provider store={store}>
        <MemoryRouter>
          <TradeTicket symbol="AAPL" quote={{ price: '192.50', source: 'SIMULATED' }} />
        </MemoryRouter>
      </Provider>,
    );

    fireEvent.change(screen.getByLabelText(/order type/i), { target: { value: 'STOP_LOSS' } });
    expect(screen.getByText(/simulator notice/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /select market or limit to submit/i }),
    ).toBeDisabled();

    rerender(
      <Provider store={store}>
        <MemoryRouter>
          <TradeTicket
            symbol="AAPL"
            quote={{ price: '192.50', source: 'SIMULATED' }}
            presetLimitPrice="191.25"
          />
        </MemoryRouter>
      </Provider>,
    );

    expect(screen.getByLabelText(/limit price/i)).toHaveValue('191.25');
  });

  test('PortfolioPage displays Total Returns, Capital Deployment, Holdings, and Recent Transactions', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => {
      if (config.url === '/portfolio/summary') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              summary: {
                totalValue: '101200.00',
                invested: '5000.00',
                availableCash: '96200.00',
                reservedCash: '0.00',
                unrealizedPnl: '200.00',
                realizedPnl: '1000.00',
                totalPnl: '1200.00',
                totalPnlPct: '1.20',
              },
            },
          },
        };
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
                  name: 'Apple Inc.',
                  quantity: 25,
                  lockedQuantity: 0,
                  avgCost: '200.00',
                  lastPrice: '208.00',
                  marketValue: '5200.00',
                  unrealizedPnl: '200.00',
                  unrealizedPnlPct: '4.00',
                  priceSource: 'SIMULATED',
                  isStale: false,
                },
              ],
            },
          },
        };
      }
      if (config.url === '/portfolio/allocation') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              allocation: {
                slices: [
                  { symbol: 'AAPL', name: 'Apple Inc.', value: '5200.00', percentage: '100' },
                ],
              },
            },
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
                  _id: 'tx1',
                  type: 'BUY',
                  description: 'Bought 25 AAPL',
                  amount: '-5000.00',
                  balanceAfter: '96200.00',
                  createdAt: new Date().toISOString(),
                },
              ],
            },
          },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true, data: {} } };
    };

    render(
      <Provider store={store}>
        <MemoryRouter>
          <PortfolioPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText(/total returns & p\/l/i)).toBeInTheDocument();
    expect(screen.getByText(/sector allocation/i)).toBeInTheDocument();
    expect(screen.getByText(/recent transaction history/i)).toBeInTheDocument();
    expect(screen.getByText('Bought 25 AAPL')).toBeInTheDocument();
  });

  test('HistoryPage renders summary cards, trades, and Cash Ledger tab with valid transaction type filters', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => {
      if (config.url === '/portfolio/summary') {
        return {
          status: 200,
          headers: {},
          config,
          data: { success: true, data: { summary: { availableCash: '78528.00' } } },
        };
      }
      if (config.url === '/trades') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              trades: [
                {
                  _id: 'tr1',
                  symbol: 'AAPL',
                  side: 'BUY',
                  quantity: 25,
                  price: '188.40',
                  notional: '4710.00',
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
                  _id: 'tx1',
                  sequence: 1,
                  type: 'INITIAL_CREDIT',
                  description: 'Initial virtual cash credit',
                  amount: '100000.00',
                  balanceAfter: '100000.00',
                  createdAt: new Date().toISOString(),
                },
              ],
            },
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
          },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true, data: {} } };
    };

    render(
      <Provider store={store}>
        <MemoryRouter>
          <HistoryPage />
        </MemoryRouter>
      </Provider>,
    );

    expect((await screen.findAllByText('$4,710.00')).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('$78,528.00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /cash ledger/i }));
    expect(await screen.findByText('Initial virtual cash credit')).toBeInTheDocument();
    expect(screen.getByLabelText(/filter ledger by transaction type/i)).toBeInTheDocument();
  });
});
