import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import RoyalLandingPage from '../src/pages/public/RoyalLandingPage.jsx';
import FundsPage from '../src/pages/user/FundsPage.jsx';
import ReferralPage from '../src/pages/user/ReferralPage.jsx';

describe('Royal Violet Landing, Live Dashboard & Placeholder Routes', () => {
  const originalInnerWidth = window.innerWidth;
  const originalInnerHeight = window.innerHeight;
  const originalMatchMedia = window.matchMedia;
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  const originalPlay = HTMLMediaElement.prototype.play;
  const originalPause = HTMLMediaElement.prototype.pause;

  beforeAll(() => {
    HTMLCanvasElement.prototype.getContext = jest.fn(() => null);
    HTMLMediaElement.prototype.play = jest.fn().mockResolvedValue(undefined);
    HTMLMediaElement.prototype.pause = jest.fn();
  });

  afterAll(() => {
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    HTMLMediaElement.prototype.play = originalPlay;
    HTMLMediaElement.prototype.pause = originalPause;
  });

  afterEach(() => {
    window.innerWidth = originalInnerWidth;
    window.innerHeight = originalInnerHeight;
    window.matchMedia = originalMatchMedia;
  });

  test('renders TradeX branding cleanly with zero Zapline/crypto text, local assets, wired links, and passes jest-axe', async () => {
    window.innerWidth = 1440;
    window.innerHeight = 900;

    const store = createAppStore();
    const { container } = render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/royal']}>
          <RoyalLandingPage />
        </MemoryRouter>
      </Provider>,
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });

    const root = screen.getByTestId('royal-violet-root');
    expect(root).not.toHaveClass('rv-m');

    expect(screen.getByTestId('royal-stars-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('royal-rim-canvas')).toBeInTheDocument();
    const video = screen.getByTestId('royal-bg-video');
    expect(video).toHaveAttribute('src', '/assets/royal-violet-bg.mp4');

    const glowImg = container.querySelector('img.rv-glow');
    expect(glowImg).toHaveAttribute('src', '/assets/dashboard-glow.png');
    expect(glowImg).toHaveAttribute('alt', '');

    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent(/TradeX Trade Smarter,\s*Faster, Safer\./i);

    const htmlText = container.textContent || '';
    expect(htmlText).not.toMatch(/zapline|snipes|0x3f4|on-chain|defi/i);

    const getStartedLinks = screen.getAllByRole('link', { name: 'Get Started' });
    expect(getStartedLinks).toHaveLength(2);
    getStartedLinks.forEach((lnk) => expect(lnk).toHaveAttribute('href', '/register'));

    expect(screen.getByRole('link', { name: 'Learn More' })).toHaveAttribute('href', '#features');
    expect(screen.getByRole('link', { name: 'Positions' })).toHaveAttribute('href', '/positions');
    expect(screen.getByRole('link', { name: 'Funds' })).toHaveAttribute('href', '/funds');
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/profile');

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  test('applies mobile layout and skips desktop video below 900px, and honors reduced-motion + drawer toggle', async () => {
    window.innerWidth = 375;
    window.innerHeight = 812;
    window.matchMedia = () => ({
      matches: true,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    });

    const store = createAppStore();
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/royal']}>
          <RoyalLandingPage />
        </MemoryRouter>
      </Provider>,
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });

    const root = screen.getByTestId('royal-violet-root');
    expect(root).toHaveClass('rv-m');
    expect(root).toHaveClass('rv-rm');
    expect(screen.queryByTestId('royal-bg-video')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /open navigation menu/i }));
    const dialog = screen.getByRole('dialog', { name: /mobile navigation menu/i });
    expect(within(dialog).getByRole('link', { name: 'Features' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('renders loading skeleton then live server portfolio, trades, and broker stats when authenticated', async () => {
    window.innerWidth = 1440;
    window.innerHeight = 900;

    const store = createAppStore({
      auth: {
        accessToken: 'live-token',
        user: { _id: 'user9999', displayName: 'Aarav M.', role: 'USER' },
        bootstrapped: true,
      },
    });

    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => {
      if (config.url === '/portfolio/summary') {
        await new Promise((r) => setTimeout(r, 25));
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              summary: {
                totalValue: '112345.67',
                dailyPnlPct: '3.21',
                unrealizedPnlPct: '5.40',
                totalPnlPct: '12.35',
                positionsCount: 4,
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
                { symbol: 'RELIANCE', unrealizedPnl: '120.00' },
                { symbol: 'TCS', unrealizedPnl: '80.00' },
                { symbol: 'INFY', unrealizedPnl: '40.00' },
                { symbol: 'HDFCBANK', unrealizedPnl: '-15.00' },
              ],
            },
          },
        };
      }
      if (config.url === '/portfolio/performance') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              performance: {
                changePct: '12.35',
                points: [
                  { timestamp: '2026-01-01T00:00:00.000Z', totalValue: '100000.00' },
                  { timestamp: '2026-01-15T00:00:00.000Z', totalValue: '112345.67' },
                ],
              },
            },
          },
        };
      }
      if (config.url === '/trades') {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: { trades: [] },
            meta: { total: 29 },
          },
        };
      }
      return {
        status: 200,
        headers: {},
        config,
        data: { success: true, data: { session: 'OPEN' } },
      };
    };

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/royal']}>
          <RoyalLandingPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(screen.getByRole('status', { name: /loading portfolio value/i })).toBeInTheDocument();

    expect(await screen.findByText('$112,345.67')).toBeInTheDocument();
    expect(screen.getByText('+3.21%')).toBeInTheDocument();
    expect(screen.getByText('75.0%')).toBeInTheDocument();
    expect(screen.getByText('TradeX · NSE/BSE (OPEN)')).toBeInTheDocument();
    expect(screen.getByText('29')).toBeInTheDocument();
  });

  test('surfaces error banner and retry button if backend API fails for authenticated user', async () => {
    window.innerWidth = 1440;
    window.innerHeight = 900;

    const store = createAppStore({
      auth: {
        accessToken: 'live-token',
        user: { _id: 'user9999', displayName: 'Aarav M.', role: 'USER' },
        bootstrapped: true,
      },
    });

    const client = getBoundApiClient();
    client.defaults.adapter = async (config) => {
      throw Object.assign(new Error('Service unavailable'), {
        response: {
          status: 500,
          config,
          data: { success: false, error: { message: 'Service unavailable' } },
        },
      });
    };

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/royal']}>
          <RoyalLandingPage />
        </MemoryRouter>
      </Provider>,
    );

    const alerts = await screen.findAllByRole('alert');
    expect(alerts.length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Retry' }).length).toBeGreaterThan(0);
  });

  test('renders FundsPage and ReferralPage cleanly with jest-axe', async () => {
    const store = createAppStore({
      auth: {
        accessToken: 'tok',
        user: { _id: 'abc123456', displayName: 'Vikram', role: 'USER' },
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
          summary: {
            availableCash: '85000.00',
            reservedCash: '2500.00',
            totalValue: '101200.00',
          },
        },
      },
    });

    const { container: fundsContainer } = render(
      <Provider store={store}>
        <MemoryRouter>
          <FundsPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(await screen.findByText('$85,000.00')).toBeInTheDocument();
    expect(screen.getByText('$2,500.00')).toBeInTheDocument();
    const fundsAudit = await axe(fundsContainer);
    expect(fundsAudit).toHaveNoViolations();

    const { container: refContainer } = render(
      <Provider store={store}>
        <MemoryRouter>
          <ReferralPage />
        </MemoryRouter>
      </Provider>,
    );
    expect(screen.getByRole('heading', { name: /trader referrals/i })).toBeInTheDocument();
    expect(screen.getByText(/TRDX-123456/i)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /copy link/i }));
    });
    expect(screen.getByRole('button', { name: /copied invite link/i })).toBeInTheDocument();
    expect(await axe(refContainer)).toHaveNoViolations();
  });
});
