import { fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { GlassyShell } from '../src/components/layout/GlassyShell.jsx';

describe('GlassyShell layout and real NavLink dock', () => {
  test('renders NavLink routes in desktop & mobile docks, handles active state, search, and notifications with jest-axe', async () => {
    const onOpenSearch = jest.fn();
    const onToggleTheme = jest.fn();

    const { container } = render(
      <MemoryRouter initialEntries={['/market']}>
        <Routes>
          <Route
            element={
              <GlassyShell
                theme="light"
                onOpenSearch={onOpenSearch}
                onToggleTheme={onToggleTheme}
                cashState={{ isLoading: false, amount: 100000 }}
                marketStatus={{ isOpen: true, label: 'Market Open', source: 'SIMULATED' }}
                user={{ displayName: 'Alex Trader', username: 'alex', role: 'USER' }}
                userInitials="AT"
              />
            }
          >
            <Route path="/market" element={<div>Markets Workspace</div>} />
            <Route path="/orders" element={<div>Orders Workspace</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Markets Workspace')).toBeInTheDocument();
    expect(screen.getByTestId('glassy-backdrop')).toHaveAttribute('data-dimmed', 'false');

    const sideNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    expect(sideNav.querySelector('[aria-current="page"]')).toHaveAttribute('href', '/market');

    const orderLinks = screen.getAllByRole('link', { name: 'Orders' });
    fireEvent.click(orderLinks[0]);
    expect(screen.getByText('Orders Workspace')).toBeInTheDocument();
    expect(sideNav.querySelector('[aria-current="page"]')).toHaveAttribute('href', '/orders');

    fireEvent.click(screen.getByRole('button', { name: /search symbols or jump to page/i }));
    expect(onOpenSearch).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /switch to dark theme/i }));
    expect(onToggleTheme).toHaveBeenCalledTimes(1);

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('renders Admin NavLink items on /admin routes cleanly', () => {
    render(
      <MemoryRouter initialEntries={['/admin/audit']}>
        <GlassyShell user={{ displayName: 'Admin', username: 'admin', role: 'ADMIN' }} dimmed>
          <div>Audit Log Screen</div>
        </GlassyShell>
      </MemoryRouter>,
    );

    expect(screen.getByText('Audit Log Screen')).toBeInTheDocument();
    expect(screen.getByTestId('glassy-bg-scrim')).toBeInTheDocument();
    const sideNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    expect(sideNav.querySelector('[aria-current="page"]')).toHaveAttribute('href', '/admin/audit');
    expect(screen.getByRole('link', { name: 'Trading App' })).toHaveAttribute('href', '/dashboard');
  });
});
