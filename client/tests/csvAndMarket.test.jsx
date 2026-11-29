import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import { buildCsvContent, escapeCsvCell } from '../src/lib/csvExport.js';
import HistoryPage from '../src/pages/user/HistoryPage.jsx';
import MarketPage from '../src/pages/user/MarketPage.jsx';

describe('Milestone 4 Markets, History CSV Export & Accessibility', () => {
  test('escapeCsvCell neutralizes spreadsheet formula injection prefixes and handles quotes', () => {
    expect(escapeCsvCell('=CMD()')).toBe('"\'=CMD()"');
    expect(escapeCsvCell('+1234')).toBe('"\'+1234"');
    expect(escapeCsvCell('-500.00')).toBe('"\'-500.00"');
    expect(escapeCsvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
    expect(escapeCsvCell('Apple "Pro"')).toBe('"Apple ""Pro"""');

    const csv = buildCsvContent(['Col1', 'Col2'], [['AAPL', '=1+1']]);
    expect(csv).toBe('"Col1","Col2"\r\n"AAPL","\'=1+1"');
  });

  test('MarketPage renders US market proxies without NIFTY/SENSEX and passes jest-axe', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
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
                  symbol: 'MSFT',
                  name: 'Microsoft Corporation',
                  exchange: 'NASDAQ',
                  sector: 'Technology',
                  quote: {
                    price: '418.2000',
                    previousClose: '415.0000',
                    change: '3.2000',
                    changePercent: '0.77',
                    volume: 22000000,
                    marketCap: 3100000000000,
                    source: 'SIMULATED',
                    asOf: new Date().toISOString(),
                    isStale: false,
                  },
                },
              ],
            },
            meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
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
      return {
        status: 200,
        headers: {},
        config,
        data: {
          success: true,
          data: { stocks: [], items: [], topGainers: [], topLosers: [], trending: [] },
        },
      };
    };

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter>
          <MarketPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('MSFT')).toBeInTheDocument();
    expect(screen.getByText(/s&p 500 proxy/i)).toBeInTheDocument();
    expect(screen.queryByText(/nifty 50/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/sensex/i)).not.toBeInTheDocument();

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('HistoryPage triggers safe CSV export for trades', async () => {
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
          data: { success: true, data: { summary: { availableCash: '95000.00' } } },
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
                  quantity: 10,
                  price: '190.00',
                  notional: '1900.00',
                  executedAt: new Date().toISOString(),
                },
              ],
            },
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
          },
        };
      }
      return {
        status: 200,
        headers: {},
        config,
        data: {
          success: true,
          data: { transactions: [] },
          meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
        },
      };
    };

    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = jest.fn(() => 'blob:tradex-test');
    URL.revokeObjectURL = jest.fn();

    render(
      <Provider store={store}>
        <MemoryRouter>
          <HistoryPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('AAPL')).toBeInTheDocument();
    const exportBtn = screen.getByRole('button', { name: /export csv/i });
    expect(exportBtn).toBeEnabled();
    fireEvent.click(exportBtn);

    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:tradex-test');

    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  test('MarketPage forwards exchange filter & resets page to 1, and HistoryPage forwards DEPOSIT filter & search q', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const stockRequests = [];
    const txRequests = [];
    const tradeRequests = [];

    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => {
      if (config.url === '/stocks') {
        stockRequests.push(config.params || {});
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              stocks: [
                {
                  symbol: 'RELIANCE',
                  name: 'Reliance Industries',
                  exchange: 'NSE',
                  sector: 'Energy',
                  quote: {
                    price: '2950.00',
                    change: '10.00',
                    changePercent: '0.34',
                    source: 'SIMULATED',
                  },
                },
              ],
            },
            meta: { page: config.params?.page || 1, limit: 50, total: 100, totalPages: 2 },
          },
        };
      }
      if (config.url === '/transactions') {
        txRequests.push(config.params || {});
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: { transactions: [] },
            meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
          },
        };
      }
      if (config.url === '/trades') {
        tradeRequests.push(config.params || {});
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: { trades: [] },
            meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
          },
        };
      }
      return {
        status: 200,
        headers: {},
        config,
        data: {
          success: true,
          data: { summary: { availableCash: '100000.00' }, stocks: [], items: [] },
        },
      };
    };

    const { unmount } = render(
      <Provider store={store}>
        <MemoryRouter>
          <MarketPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('RELIANCE')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^next$/i }));
    await waitFor(() => {
      expect(stockRequests.some((p) => p.page === 2)).toBe(true);
    });
    fireEvent.change(screen.getByLabelText(/filter by exchange/i), { target: { value: 'NSE' } });
    await waitFor(() => {
      expect(stockRequests.some((p) => p.exchange === 'NSE' && p.page === 1)).toBe(true);
    });
    unmount();

    render(
      <Provider store={store}>
        <MemoryRouter>
          <HistoryPage />
        </MemoryRouter>
      </Provider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /cash ledger/i }));
    fireEvent.change(screen.getByLabelText(/filter ledger by transaction type/i), {
      target: { value: 'DEPOSIT' },
    });
    fireEvent.change(screen.getByLabelText(/search history records/i), {
      target: { value: 'initial' },
    });

    await waitFor(() => {
      expect(
        txRequests.some((p) => p.type === 'DEPOSIT' && p.q === 'initial' && p.page === 1),
      ).toBe(true);
    });
  });
});
