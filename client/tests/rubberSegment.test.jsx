import { fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { LayoutGrid, Table2 } from 'lucide-react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import { RubberSegment } from '../src/components/ui/index.js';
import DashboardPage from '../src/pages/user/DashboardPage.jsx';
import MarketPage from '../src/pages/user/MarketPage.jsx';
import WatchlistPage from '../src/pages/user/WatchlistPage.jsx';

describe('RubberSegment UI Component & Integration', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('renders uncontrolled slots, supports click + keyboard arrow navigation, and passes jest-axe', async () => {
    const onChange = jest.fn();
    const { container } = render(
      <RubberSegment
        aria-label="Time horizon"
        items={['Day', 'Week', 'Month', 'Year']}
        defaultValue="Week"
        onChange={onChange}
      />,
    );

    const group = screen.getByRole('radiogroup', { name: /time horizon/i });
    expect(group).toBeInTheDocument();
    expect(group.style.getPropertyValue('--rs-track')).toBe('var(--glass-bg-subtle)');
    expect(group.style.getPropertyValue('--rs-thumb')).toBe('var(--accent)');
    expect(group.style.getPropertyValue('--rs-ink')).toBe('var(--text)');
    expect(group.style.getPropertyValue('--rs-ink-active')).toBe('var(--on-solid)');

    const dayRadio = screen.getByRole('radio', { name: 'Day' });
    const weekRadio = screen.getByRole('radio', { name: 'Week' });
    const monthRadio = screen.getByRole('radio', { name: 'Month' });
    const yearRadio = screen.getByRole('radio', { name: 'Year' });

    expect(weekRadio).toHaveAttribute('aria-checked', 'true');
    expect(weekRadio).toHaveAttribute('tabindex', '0');
    expect(monthRadio).toHaveAttribute('aria-checked', 'false');
    expect(monthRadio).toHaveAttribute('tabindex', '-1');

    fireEvent.click(monthRadio);
    expect(monthRadio).toHaveAttribute('aria-checked', 'true');
    expect(weekRadio).toHaveAttribute('aria-checked', 'false');
    expect(onChange).toHaveBeenCalledWith('Month', 2);

    fireEvent.keyDown(monthRadio, { key: 'ArrowRight' });
    expect(yearRadio).toHaveAttribute('aria-checked', 'true');
    expect(onChange).toHaveBeenLastCalledWith('Year', 3);

    fireEvent.keyDown(yearRadio, { key: 'Home' });
    expect(dayRadio).toHaveAttribute('aria-checked', 'true');
    expect(onChange).toHaveBeenLastCalledWith('Day', 0);

    fireEvent.keyDown(dayRadio, { key: 'End' });
    expect(yearRadio).toHaveAttribute('aria-checked', 'true');
    expect(onChange).toHaveBeenLastCalledWith('Year', 3);

    fireEvent.keyDown(yearRadio, { key: 'ArrowLeft' });
    expect(monthRadio).toHaveAttribute('aria-checked', 'true');
    expect(onChange).toHaveBeenLastCalledWith('Month', 2);

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('supports controlled values, icon slots, disabled mode, and pointer tap + drag release', () => {
    const onChange = jest.fn();
    const items = [
      {
        value: 'grid',
        label: 'Grid',
        icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        value: 'table',
        label: 'Table',
        icon: <Table2 className="h-3.5 w-3.5" aria-hidden="true" />,
      },
    ];

    const { rerender } = render(
      <RubberSegment
        aria-label="View selector"
        items={items}
        value="grid"
        onChange={onChange}
        size="lg"
        radius={12}
        inset={3}
        equalSlots={false}
      />,
    );

    const gridRadio = screen.getByRole('radio', { name: 'Grid' });
    const tableRadio = screen.getByRole('radio', { name: 'Table' });
    expect(gridRadio).toHaveAttribute('aria-checked', 'true');

    fireEvent.pointerDown(tableRadio, { button: 0, pointerId: 1, clientX: 50 });
    fireEvent.pointerUp(tableRadio, { button: 0, pointerId: 1, clientX: 50 });
    expect(onChange).toHaveBeenCalledWith('table', 1);

    fireEvent.pointerDown(gridRadio, { button: 0, pointerId: 2, clientX: 10 });
    fireEvent.pointerMove(gridRadio, { button: 0, pointerId: 2, clientX: 22 });
    fireEvent.pointerCancel(gridRadio, { pointerId: 2 });

    rerender(
      <RubberSegment
        aria-label="View selector"
        items={items}
        value="table"
        onChange={onChange}
        disabled
      />,
    );

    const group = screen.getByRole('radiogroup', { name: /view selector/i });
    expect(group).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('radio', { name: 'Grid' })).toBeDisabled();

    fireEvent.click(screen.getByRole('radio', { name: 'Grid' }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  test('WatchlistPage, MarketPage, and DashboardPage switchers render and update via RubberSegment', async () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });
    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => {
      if (config.url === '/watchlist') {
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
                  exchange: 'NASDAQ',
                  quote: {
                    price: '195.00',
                    change: '2.00',
                    changePercent: '1.04',
                    source: 'SIMULATED',
                  },
                },
              ],
            },
          },
        };
      }
      if (config.url?.startsWith('/market/movers')) {
        const type = config.params?.type || (config.url.includes('losers') ? 'losers' : 'gainers');
        const list =
          type === 'losers'
            ? [{ symbol: 'INTC', name: 'Intel', quote: { price: '22.00', changePercent: '-2.10' } }]
            : [
                {
                  symbol: 'NVDA',
                  name: 'NVIDIA',
                  quote: { price: '140.00', changePercent: '3.20' },
                },
              ];
        return {
          status: 200,
          headers: {},
          config,
          data: { success: true, data: { movers: list } },
        };
      }
      if (config.url === '/market/overview') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              topGainers: [
                {
                  symbol: 'NVDA',
                  name: 'NVIDIA',
                  quote: { price: '140.00', changePercent: '3.20' },
                },
              ],
              topLosers: [
                {
                  symbol: 'INTC',
                  name: 'Intel',
                  quote: { price: '22.00', changePercent: '-2.10' },
                },
              ],
              trending: [
                {
                  symbol: 'TSLA',
                  name: 'Tesla',
                  quote: { price: '260.00', changePercent: '1.10' },
                },
              ],
              active: [
                {
                  symbol: 'TSLA',
                  name: 'Tesla',
                  quote: { price: '260.00', changePercent: '1.10' },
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
          data: {
            summary: { availableCash: '100000.00', totalValue: '100000.00' },
            stocks: [
              {
                symbol: 'MSFT',
                name: 'Microsoft Corp.',
                quote: { price: '420.00', changePercent: '0.80', source: 'SIMULATED' },
              },
            ],
            holdings: [],
            orders: [],
            transactions: [],
            items: [],
            movers: [],
            marketStatus: { isOpen: false, session: 'CLOSED' },
          },
        },
      };
    };

    const { unmount: unmountWatchlist } = render(
      <Provider store={store}>
        <MemoryRouter>
          <WatchlistPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('AAPL')).toBeInTheDocument();
    expect(
      screen.getByRole('radiogroup', { name: /watchlist layout switcher/i }),
    ).toBeInTheDocument();
    const tableRadio = screen.getByRole('radio', { name: 'Table' });
    fireEvent.click(tableRadio);
    expect(tableRadio).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('columnheader', { name: /stock \/ exchange/i })).toBeInTheDocument();
    unmountWatchlist();

    const { unmount: unmountMarket } = render(
      <Provider store={store}>
        <MemoryRouter>
          <MarketPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('NVDA')).toBeInTheDocument();
    const marketMoversGroup = screen.getByRole('radiogroup', { name: /market mover tabs/i });
    expect(marketMoversGroup).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Top Losers' }));
    expect(await screen.findByText('INTC')).toBeInTheDocument();
    unmountMarket();

    render(
      <Provider store={store}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(
      await screen.findByRole('radiogroup', { name: /market mover categories/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Trending' }));
    expect(await screen.findByText('TSLA')).toBeInTheDocument();
  });
});
