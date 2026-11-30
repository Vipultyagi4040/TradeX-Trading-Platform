import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { createAppStore } from '../src/app/store.js';
import { GlassyDashboard } from '../src/components/ui/index.js';
import GlassyPreviewPage from '../src/pages/public/GlassyPreviewPage.jsx';

describe('GlassyDashboard component & /glassy preview route', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/glassy#command');
    document.documentElement.className = '';
    delete document.documentElement.dataset.theme;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    window.history.replaceState(null, '', '/');
    document.documentElement.className = '';
    delete document.documentElement.dataset.theme;
  });

  test('renders Command Center, supports period/activity filtering, and passes jest-axe', async () => {
    const { container } = render(<GlassyDashboard workspaceName="TradeX" panelFrost={18} />);

    expect(screen.getByRole('heading', { name: 'Command Center' })).toBeInTheDocument();
    expect(screen.getByText('TradeX')).toBeInTheDocument();
    expect(screen.getAllByText('$47,200').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: '7 days' }));
    expect(screen.getAllByText('$11,600').length).toBeGreaterThanOrEqual(1);

    const searchInput = screen.getByRole('searchbox', { name: 'Search activity' });
    fireEvent.change(searchInput, { target: { value: 'Stripe' } });
    expect(screen.getByText('Refund sent to review')).toBeInTheDocument();
    expect(screen.queryByText('Order records validated')).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'zzzzz' } });
    expect(screen.getByRole('status')).toHaveTextContent('No matching activity.');

    fireEvent.change(searchInput, { target: { value: '' } });
    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('navigates across Trends, Metrics, Operations and exports CSV cleanly', async () => {
    const createObjectUrlSpy = jest.fn(() => 'blob:atlas-csv');
    const revokeObjectUrlSpy = jest.fn();
    globalThis.URL.createObjectURL = createObjectUrlSpy;
    globalThis.URL.revokeObjectURL = revokeObjectUrlSpy;
    const anchorClickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    window.matchMedia = () => ({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      addEventListener() {},
      removeEventListener() {},
    });

    render(<GlassyDashboard />);

    fireEvent.click(screen.getByRole('button', { name: /view trends/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Trends' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /export csv/i }));
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /desktop, 56% of visitors/i }));
    expect(screen.getByText('4,673')).toBeInTheDocument();

    const metricsLinks = screen.getAllByRole('link', { name: 'Metrics' });
    fireEvent.click(metricsLinks[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Metrics' })).toBeInTheDocument();
    });

    const opsLinks = screen.getAllByRole('link', { name: 'Premium Operations' });
    fireEvent.click(opsLinks[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Premium Operations' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /refund approval/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /mark reviewed/i }));

    fireEvent.change(screen.getByRole('combobox', { name: 'Filter operations lanes' }), {
      target: { value: 'Needs review' },
    });
    expect(screen.queryByRole('button', { name: /refund approval/i })).not.toBeInTheDocument();
  });

  test('supports quick-search dialog, notification bell, and theme sync via @/ alias', async () => {
    window.matchMedia = () => ({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      addEventListener() {},
      removeEventListener() {},
    });

    document.documentElement.dataset.theme = 'dark';
    const { container } = render(
      <Provider store={createAppStore()}>
        <MemoryRouter initialEntries={['/glassy']}>
          <GlassyPreviewPage />
        </MemoryRouter>
      </Provider>,
    );

    const appRoot = container.querySelector('.gd-app');
    expect(appRoot).toHaveAttribute('data-theme', 'dark');

    fireEvent.click(screen.getByRole('button', { name: /switch to light theme/i }));
    expect(appRoot).toHaveAttribute('data-theme', 'light');

    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));

    fireEvent.click(screen.getByRole('button', { name: /search atlas views/i }));
    const quickSearchInput = screen.getByRole('searchbox', { name: 'Find a dashboard view' });
    fireEvent.change(quickSearchInput, { target: { value: 'device' } });
    fireEvent.click(screen.getByRole('button', { name: /metrics track orders/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Metrics' })).toBeInTheDocument();
    });
  });
});
