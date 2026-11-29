import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { createAppStore } from '../src/app/store.js';
import { AppShell } from '../src/components/AppShell.jsx';
import { TradeTicket } from '../src/components/TradeTicket.jsx';
import { Button } from '../src/components/ui/Button.jsx';
import { PriceChange } from '../src/components/ui/PriceChange.jsx';
import {
  applyThemeToDom,
  resolveInitialTheme,
  saveThemePreference,
  THEME_STORAGE_KEY,
} from '../src/lib/theme.js';
import LandingPage from '../src/pages/public/LandingPage.jsx';

function mockMatchMedia({ prefersLight = false, prefersDark = false } = {}) {
  window.matchMedia = (query) => ({
    matches: (query.includes('light') && prefersLight) || (query.includes('dark') && prefersDark),
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false;
    },
  });
}

describe('Theme System, Navbar Toggle, Profit/Loss Indicators & Buy/Sell Button Styling', () => {
  afterEach(() => {
    localStorage.clear();
    applyThemeToDom('dark');
    mockMatchMedia();
    jest.restoreAllMocks();
  });

  test('defaults to dark theme when no preference is stored and system has no light preference', () => {
    mockMatchMedia({ prefersLight: false, prefersDark: true });
    expect(resolveInitialTheme()).toBe('dark');
  });

  test('defaults to system prefers-color-scheme on first visit when localStorage is empty', () => {
    mockMatchMedia({ prefersLight: true });
    expect(resolveInitialTheme()).toBe('light');
  });

  test('persists user theme choice in localStorage and applies both [data-theme] and .light/.dark classes', () => {
    mockMatchMedia({ prefersLight: true });
    saveThemePreference('dark');

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.classList.contains('light')).toBe(false);
    expect(resolveInitialTheme()).toBe('dark');

    saveThemePreference('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  test('LandingPage navbar toggle switches theme and persists to localStorage', () => {
    mockMatchMedia({ prefersLight: false });
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    const toggleBtn = screen.getByRole('button', { name: /switch to light theme/i });
    fireEvent.click(toggleBtn);

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(screen.getByRole('button', { name: /switch to dark theme/i })).toBeInTheDocument();
  });

  test('AppShell navbar toggle updates DOM theme and saves to localStorage', () => {
    mockMatchMedia({ prefersLight: false });
    const store = createAppStore({
      auth: {
        accessToken: 'tok',
        user: { _id: 'u1', displayName: 'Trader', username: 'trader', role: 'USER' },
        bootstrapped: true,
      },
    });

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <AppShell />
        </MemoryRouter>
      </Provider>,
    );

    const toggleBtn = screen.getByRole('button', { name: /switch to light theme/i });
    fireEvent.click(toggleBtn);

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(screen.getByRole('button', { name: /switch to dark theme/i })).toBeInTheDocument();
  });

  test('PriceChange renders ▲ in green for profits and ▼ in red for losses', () => {
    render(
      <div>
        <PriceChange value="15.00" percent="3.20" />
        <PriceChange value="-8.50" percent="-1.40" />
      </div>,
    );

    const arrowsUp = screen.getByText('▲');
    const arrowsDown = screen.getByText('▼');
    expect(arrowsUp).toHaveClass('text-gain');
    expect(arrowsDown).toHaveClass('text-loss');
    expect(screen.getByLabelText(/up \+\$15\.00 \(\+3\.20%\)/i)).toHaveClass('text-gain-text');
    expect(screen.getByLabelText(/down -\$8\.50 \(-1\.40%\)/i)).toHaveClass('text-loss-text');
  });

  test('Buy buttons use accent color (--accent / bg-brand) and Sell buttons use loss color (--loss / bg-loss) with white text', () => {
    const store = createAppStore({
      auth: { accessToken: 'tok', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });

    render(
      <Provider store={store}>
        <MemoryRouter>
          <Button variant="buy">Buy Action</Button>
          <Button variant="sell">Sell Action</Button>
          <TradeTicket symbol="AAPL" quote={{ price: '190.00', source: 'SIMULATED' }} />
        </MemoryRouter>
      </Provider>,
    );

    const buyBtn = screen.getByRole('button', { name: 'Buy Action' });
    const sellBtn = screen.getByRole('button', { name: 'Sell Action' });
    expect(buyBtn).toHaveClass('bg-brand', 'text-white');
    expect(sellBtn).toHaveClass('bg-loss', 'text-white');

    const buyTab = screen.getByRole('tab', { name: 'BUY' });
    expect(buyTab).toHaveClass('bg-brand', 'text-white');

    const ticketSubmit = screen.getByRole('button', { name: /review buy order/i });
    expect(ticketSubmit).toHaveClass('bg-brand', 'text-white');

    const sellTab = screen.getByRole('tab', { name: 'SELL' });
    fireEvent.click(sellTab);
    expect(sellTab).toHaveClass('bg-loss', 'text-white');
    expect(screen.getByRole('button', { name: /review sell order/i })).toHaveClass(
      'bg-loss',
      'text-white',
    );
  });
});
