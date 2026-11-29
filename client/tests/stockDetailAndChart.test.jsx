import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import { TradingViewChart } from '../src/components/TradingViewChart.jsx';
import StockDetailPage from '../src/pages/user/StockDetailPage.jsx';

describe('Milestone 2 Chart, Stock Detail, and TradeTicket Flows', () => {
  test('TradingViewChart supports Candles/Line toggle, indicators, timeframe selection, and accessible table modal', async () => {
    const onRangeChange = jest.fn();
    const baseTime = Math.floor(new Date('2026-11-25T15:00:00Z').getTime() / 1000);
    const candles = [
      {
        time: baseTime - 3600,
        open: 190.0,
        high: 192.0,
        low: 189.5,
        close: 191.5,
        volume: 1200000,
      },
      { time: baseTime, open: 191.5, high: 194.2, low: 191.0, close: 193.8, volume: 2450000 },
    ];

    render(
      <TradingViewChart
        symbol="AAPL"
        candles={candles}
        range="1M"
        onRangeChange={onRangeChange}
        source="SIMULATED"
      />,
    );

    // OHLCV latest summary strip renders formatted numbers and compact volume
    expect(screen.getByText('$193.80')).toBeInTheDocument();
    expect(screen.getByText('2.45M')).toBeInTheDocument();

    // Switch chart mode from Candles to Line
    const candlesBtn = screen.getByRole('button', { name: /candlestick chart view/i });
    const lineBtn = screen.getByRole('button', { name: /area line chart view/i });
    expect(candlesBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(lineBtn);
    expect(lineBtn).toHaveAttribute('aria-pressed', 'true');

    // Toggle indicator pill
    const emaBtn = screen.getByRole('button', { name: /ema 50/i });
    expect(emaBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(emaBtn);
    expect(emaBtn).toHaveAttribute('aria-pressed', 'true');

    // Timeframe button callback
    fireEvent.click(screen.getByRole('button', { name: '1Y' }));
    expect(onRangeChange).toHaveBeenCalledWith('1Y');

    // Open OHLCV tabular modal
    fireEvent.click(screen.getByRole('button', { name: /view price history data table/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/AAPL Price History \(1M\)/i)).toBeInTheDocument();
    expect(within(dialog).getByText('$194.20')).toBeInTheDocument();
  });

  test('StockDetailPage renders real quote, holding avgCost/lastPrice, stats, watchlist toggle, and passes jest-axe', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    const watchlistCalls = [];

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
                exchange: 'NASDAQ',
                sector: 'Technology',
                isTradable: true,
                quote: {
                  price: '195.2500',
                  change: '3.2500',
                  changePercent: '1.69',
                  open: '192.1000',
                  high: '196.0000',
                  low: '191.5000',
                  previousClose: '192.0000',
                  volume: 48200000,
                  marketCap: 2980000000000,
                  source: 'SIMULATED',
                  isStale: false,
                  asOf: new Date().toISOString(),
                },
              },
            },
          },
        };
      }
      if (config.url === '/stocks/AAPL/history') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              candles: [
                {
                  time: '2026-11-24T15:00:00Z',
                  open: 190,
                  high: 193,
                  low: 189,
                  close: 192,
                  volume: 1000000,
                },
                {
                  time: '2026-11-25T15:00:00Z',
                  open: 192,
                  high: 196,
                  low: 191.5,
                  close: 195.25,
                  volume: 1200000,
                },
              ],
            },
          },
        };
      }
      if (config.url === '/stocks/AAPL/profile') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              profile: {
                exchange: 'NASDAQ',
                sector: 'Technology',
                industry: 'Consumer Electronics',
                marketCap: 2980000000000,
                description: 'Designs consumer hardware and software.',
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
                  quantity: 15,
                  lockedQuantity: 0,
                  avgCost: '188.4000',
                  lastPrice: '195.2500',
                  marketValue: '2928.75',
                  unrealizedPnl: '102.75',
                  unrealizedPnlPct: '3.64',
                },
              ],
            },
          },
        };
      }
      if (config.url === '/market/status') {
        return {
          status: 200,
          headers: {},
          config,
          data: { success: true, data: { marketStatus: { isOpen: false, session: 'CLOSED' } } },
        };
      }
      if (config.url === '/watchlist' && config.method?.toLowerCase() === 'post') {
        watchlistCalls.push(config.data);
        return { status: 201, headers: {}, config, data: { success: true, data: {} } };
      }
      if (config.url === '/watchlist') {
        return { status: 200, headers: {}, config, data: { success: true, data: { items: [] } } };
      }
      return { status: 200, headers: {}, config, data: { success: true, data: {} } };
    };

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/stocks/AAPL']}>
          <Routes>
            <Route path="/stocks/:symbol" element={<StockDetailPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByRole('heading', { name: 'AAPL' })).toBeInTheDocument();
    expect(screen.getByText('Apple Inc.')).toBeInTheDocument();
    expect(screen.getByText('$2.98T')).toBeInTheDocument();
    expect(await screen.findByText('$188.40')).toBeInTheDocument();
    expect(screen.getByText('$2,928.75')).toBeInTheDocument();
    expect(screen.getByText(/market is currently closed/i)).toBeInTheDocument();

    // Watchlist add
    const watchBtn = screen.getByRole('button', { name: /^watchlist$/i });
    fireEvent.click(watchBtn);
    await waitFor(() => {
      expect(watchlistCalls).toHaveLength(1);
    });

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });
});
