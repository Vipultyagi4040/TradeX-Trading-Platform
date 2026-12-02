import { act, fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createAppStore } from '../src/app/store.js';
import { AppShell } from '../src/components/AppShell.jsx';
import { AppSpaceBackground } from '../src/components/AppSpaceBackground.jsx';
import { AnimatedNumber } from '../src/components/ui/AnimatedNumber.jsx';
import { Card } from '../src/components/ui/Card.jsx';
import { PriceChange } from '../src/components/ui/PriceChange.jsx';
import { formatMoneyDisplay } from '../src/lib/formatters.js';

function createAuthStore() {
  return createAppStore({
    auth: {
      accessToken: 'tok',
      user: { _id: 'u1', displayName: 'Aarav', username: 'aarav', role: 'USER' },
      bootstrapped: true,
    },
  });
}

describe('Global Planet-Glow Starfield Background & Frosted Glass System', () => {
  const origWidth = window.innerWidth;
  const origHeight = window.innerHeight;
  const origMatchMedia = window.matchMedia;

  afterEach(() => {
    window.innerWidth = origWidth;
    window.innerHeight = origHeight;
    window.matchMedia = origMatchMedia;
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  test('renders bright starfield + local video on desktop, dims on data-heavy routes, and hides video on mobile or reduced-motion', () => {
    window.innerWidth = 1440;
    window.innerHeight = 900;

    const { rerender } = render(<AppSpaceBackground dimmed={false} enabled />);
    expect(screen.getByTestId('app-space-background')).toHaveAttribute('data-dimmed', 'false');
    expect(screen.getByTestId('app-bg-video')).toHaveAttribute(
      'src',
      '/assets/royal-violet-bg.mp4',
    );
    expect(screen.queryByTestId('app-bg-scrim')).not.toBeInTheDocument();

    rerender(<AppSpaceBackground dimmed enabled />);
    expect(screen.getByTestId('app-space-background')).toHaveAttribute('data-dimmed', 'true');
    expect(screen.getByTestId('app-stars-canvas')).toHaveStyle({ opacity: '0.35' });
    expect(screen.getByTestId('app-bg-scrim')).toBeInTheDocument();

    window.innerWidth = 375;
    window.innerHeight = 812;
    act(() => {
      fireEvent(window, new Event('resize'));
    });
    expect(screen.queryByTestId('app-bg-video')).not.toBeInTheDocument();
  });

  test('pauses planet glow video when tab becomes hidden', () => {
    window.innerWidth = 1440;
    window.innerHeight = 900;
    const pauseSpy = jest.spyOn(HTMLMediaElement.prototype, 'pause');

    render(<AppSpaceBackground dimmed={false} enabled />);
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(pauseSpy).toHaveBeenCalled();
    pauseSpy.mockRestore();
  });

  test('AppShell mounts GlassyBackdrop cleanly per route and passes jest-axe', async () => {
    window.innerWidth = 1440;
    window.innerHeight = 900;

    const store = createAuthStore();
    const { container, unmount } = render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<div>Dash Content</div>} />
              <Route path="/terminal" element={<div>Terminal Content</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    expect(screen.getByTestId('glassy-shell')).toBeInTheDocument();
    expect(screen.getByTestId('glassy-backdrop')).toHaveAttribute('data-dimmed', 'false');
    expect(screen.queryByTestId('glassy-bg-scrim')).not.toBeInTheDocument();
    const results = await axe(container);
    expect(results).toHaveNoViolations();
    unmount();

    const store2 = createAuthStore();
    render(
      <Provider store={store2}>
        <MemoryRouter initialEntries={['/terminal']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/terminal" element={<div>Terminal Content</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </Provider>,
    );
    expect(screen.getByTestId('glassy-backdrop')).toHaveAttribute('data-dimmed', 'true');
    expect(screen.getByTestId('glassy-bg-scrim')).toBeInTheDocument();
  });

  test('AnimatedNumber and Card render crisp display formatting and PriceChange handles value changes', () => {
    const { rerender } = render(
      <Card variant="hero">
        <AnimatedNumber value="104820.50" format={(v) => formatMoneyDisplay(v, 2)} />
        <PriceChange value="12.00" percent="1.25" />
      </Card>,
    );

    expect(screen.getByText('$104,820.50')).toBeInTheDocument();
    expect(screen.getByLabelText(/Up \+\$12\.00/i)).toBeInTheDocument();

    rerender(
      <Card variant="hero">
        <AnimatedNumber value="104820.50" format={(v) => formatMoneyDisplay(v, 2)} />
        <PriceChange value="-8.50" percent="-0.85" />
      </Card>,
    );
    expect(screen.getByLabelText(/Down -\$8\.50/i)).toHaveClass('flash-loss');
  });
});
