import { render, screen, waitFor } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import LandingPage from '../src/pages/public/LandingPage.jsx';
import LoginPage from '../src/pages/public/LoginPage.jsx';
import DashboardPage from '../src/pages/user/DashboardPage.jsx';
import OrdersPage from '../src/pages/user/OrdersPage.jsx';

describe('Phase 10 Dashboard Render States & jest-axe Accessibility Compliance', () => {
  test('DashboardPage displays loading skeleton then renders server portfolio metrics with no axe violations', async () => {
    const store = createAppStore({
      auth: {
        accessToken: 'tok',
        user: { _id: 'u1', displayName: 'Sam', role: 'USER' },
        bootstrapped: true,
      },
    });
    const client = getBoundApiClient();

    client.defaults.adapter = async (config) => {
      if (config.url === '/portfolio/summary') {
        await new Promise((r) => setTimeout(r, 20));
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              summary: {
                totalValue: '100448.77',
                availableCash: '95648.77',
                reservedCash: '1500.00',
                totalPnl: '448.77',
                totalPnlPct: '0.45',
                realizedPnl: '74.69',
                dailyPnl: '448.77',
                dailyPnlPct: '0.45',
                dailyPnlReason: null,
                isStale: false,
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
          data: { success: true, data: { holdings: [] } },
        };
      }
      if (config.url === '/orders') {
        return { status: 200, headers: {}, config, data: { success: true, data: { orders: [] } } };
      }
      if (config.url === '/watchlist') {
        return { status: 200, headers: {}, config, data: { success: true, data: { items: [] } } };
      }
      return {
        status: 200,
        headers: {},
        config,
        data: { success: true, data: { session: 'OPEN' } },
      };
    };

    const { container } = render(
      <Provider store={store}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </Provider>,
    );

    expect(
      screen.getByRole('status', { name: /loading portfolio dashboard/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText('$100,448.77')).toBeInTheDocument();
    expect(screen.getByText('$95,648.77')).toBeInTheDocument();

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  test('LandingPage, LoginPage, and OrdersPage pass jest-axe accessibility checks', async () => {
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
        data: { orders: [] },
        meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
      },
    });

    const pages = [
      <LandingPage key="landing" />,
      <LoginPage key="login" />,
      <OrdersPage key="orders" />,
    ];

    for (const page of pages) {
      const { container, unmount } = render(
        <Provider store={store}>
          <MemoryRouter>{page}</MemoryRouter>
        </Provider>,
      );
      await waitFor(async () => {
        const audit = await axe(container);
        expect(audit).toHaveNoViolations();
      });
      unmount();
    }
  });
});
