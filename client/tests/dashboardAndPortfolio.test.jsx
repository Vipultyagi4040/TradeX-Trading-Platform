import { fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import { AllocationDonut } from '../src/components/AllocationDonut.jsx';
import { PortfolioValueChart } from '../src/components/PortfolioValueChart.jsx';
import { computeUsBenchmarks } from '../src/lib/usMarketIndices.js';
import DashboardPage from '../src/pages/user/DashboardPage.jsx';

describe('Milestone 3 Dashboard, Portfolio, AllocationDonut & US Indices', () => {
  test('PortfolioValueChart handles flat baselines cleanly without empty/invisible line and switches timeframes', () => {
    const onRangeChange = jest.fn();
    render(
      <PortfolioValueChart
        performance={{
          points: [
            { time: 1700000000, value: '100000.00', date: 'Nov 1' },
            { time: 1700086400, value: '100000.00', date: 'Nov 2' },
          ],
          startValue: '100000.00',
          currentValue: '100000.00',
        }}
        range="1M"
        onRangeChange={onRangeChange}
      />,
    );

    expect(screen.getByText('$100,000.00')).toBeInTheDocument();
    expect(screen.getByText(/flat baseline/i)).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /portfolio equity history line chart/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '1Y' }));
    expect(onRangeChange).toHaveBeenCalledWith('1Y');
  });

  test('AllocationDonut renders clean compact legend rows without text overlap or empty-state cash duplication', () => {
    const { rerender } = render(<AllocationDonut slices={[]} compact />);
    expect(screen.getByText('100% Cash Allocation')).toBeInTheDocument();

    rerender(
      <AllocationDonut
        compact
        slices={[
          { symbol: 'AAPL', sector: 'Technology', value: '4850.00', percentage: '48.5' },
          { symbol: 'JPM', sector: 'Financials', value: '5150.00', percentage: '51.5' },
        ]}
      />,
    );
    expect(screen.getByText('AAPL')).toBeInTheDocument();
    expect(screen.getByText('$4,850.00')).toBeInTheDocument();
    expect(screen.getByText('48.5%')).toBeInTheDocument();
    expect(screen.getByText('JPM')).toBeInTheDocument();
  });

  test('computeUsBenchmarks builds US-only index proxies with live prices and sparklines', () => {
    const catalog = [
      {
        symbol: 'AAPL',
        quote: {
          price: '195.00',
          previousClose: '190.00',
          changePercent: '2.63',
          source: 'SIMULATED',
        },
      },
      {
        symbol: 'JPM',
        quote: {
          price: '220.00',
          previousClose: '218.00',
          changePercent: '0.92',
          source: 'SIMULATED',
        },
      },
    ];
    const benchmarks = computeUsBenchmarks(catalog, {
      AAPL: {
        symbol: 'AAPL',
        price: '196.00',
        previousClose: '190.00',
        changePercent: '3.16',
        source: 'SIMULATED',
      },
    });

    expect(benchmarks).toHaveLength(3);
    expect(benchmarks.map((b) => b.name)).toEqual([
      'S&P 500 Proxy',
      'NASDAQ 100 Proxy',
      'Dow Jones Proxy',
    ]);
    expect(benchmarks.every((b) => b.sparkline.length === 7 && Number(b.level) > 0)).toBe(true);
  });

  test('DashboardPage renders US benchmarks, new-user onboarding CTA when holdings empty, honest Daily P/L empty note, and zero axe violations', async () => {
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
                totalValue: '100000.00',
                invested: '0.00',
                availableCash: '100000.00',
                reservedCash: '0.00',
                totalPnl: '0.00',
                totalPnlPct: '0.00',
                realizedPnl: '0.00',
                dailyPnl: null,
                dailyPnlReason: 'No active holdings',
                isStale: false,
              },
            },
          },
        };
      }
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
                    price: '192.50',
                    previousClose: '190.00',
                    change: '2.50',
                    changePercent: '1.32',
                    source: 'SIMULATED',
                  },
                },
                {
                  symbol: 'JPM',
                  name: 'JPMorgan Chase & Co.',
                  quote: {
                    price: '224.80',
                    previousClose: '222.00',
                    change: '2.80',
                    changePercent: '1.26',
                    source: 'SIMULATED',
                  },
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
      return {
        status: 200,
        headers: {},
        config,
        data: { success: true, data: { holdings: [], items: [], orders: [], transactions: [] } },
      };
    };

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText(/buy your first us stock/i)).toBeInTheDocument();
    expect(screen.getByText(/s&p 500 proxy/i)).toBeInTheDocument();
    expect(screen.queryByText(/nifty 50/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/sensex/i)).not.toBeInTheDocument();
    expect(screen.getByText(/no active holdings/i)).toBeInTheDocument();
    expect(screen.getByText(/market closed/i)).toBeInTheDocument();

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });
});
