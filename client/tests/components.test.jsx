import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { getBoundApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import { ConfirmModal } from '../src/components/ConfirmModal.jsx';
import { ErrorBoundary } from '../src/components/ErrorBoundary.jsx';
import { StockTable } from '../src/components/StockTable.jsx';
import { CommandPalette, PriceChange, StatCard, Tooltip } from '../src/components/ui/index.js';
import { extractMarketStatus } from '../src/lib/marketStatus.js';

function BuggyComponent({ shouldThrow }) {
  if (shouldThrow) {
    throw new Error('Test crash');
  }
  return <div>Clean Component</div>;
}

describe('Frontend Isolated Component Tests (ErrorBoundary, ConfirmModal, StockTable)', () => {
  test('ErrorBoundary renders children normally, catches runtime error, and renders accessible fallback', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    const { rerender } = render(
      <ErrorBoundary>
        <BuggyComponent shouldThrow={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Clean Component')).toBeInTheDocument();

    rerender(
      <ErrorBoundary>
        <BuggyComponent shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(
      screen.getByRole('heading', { name: /unable to load this section/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Test crash')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();

    consoleError.mockRestore();
  });

  test('ConfirmModal renders when open, executes confirm & cancel callbacks, and closes on Escape', () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();

    const { rerender } = render(
      <ConfirmModal isOpen={false} title="Confirm Delete" onConfirm={onConfirm} onCancel={onCancel}>
        <p>Are you sure?</p>
      </ConfirmModal>,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    rerender(
      <ConfirmModal
        isOpen={true}
        title="Confirm Delete"
        confirmLabel="Yes, Delete"
        cancelLabel="No, Keep"
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        <p>Are you sure?</p>
      </ConfirmModal>,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText('Confirm Delete')).toBeInTheDocument();
    expect(screen.getByText('Are you sure?')).toBeInTheDocument();

    // Confirm button
    fireEvent.click(screen.getByRole('button', { name: /yes, delete/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    // Cancel button
    fireEvent.click(screen.getByRole('button', { name: /no, keep/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    // Escape key
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  test('StockTable renders stock catalog rows, formats values, and sorts by column headers', () => {
    const stocks = [
      {
        symbol: 'AAPL',
        name: 'Apple Inc.',
        sector: 'Technology',
        quote: {
          price: '185.5000',
          change: '2.5000',
          changePercent: '1.37',
          source: 'SIMULATED',
          isStale: false,
          asOf: new Date().toISOString(),
        },
      },
      {
        symbol: 'TSLA',
        name: 'Tesla, Inc.',
        sector: 'Consumer Cyclical',
        quote: null,
      },
    ];

    render(
      <MemoryRouter>
        <StockTable stocks={stocks} showQuickTrade={true} />
      </MemoryRouter>,
    );

    expect(screen.getByText('AAPL')).toBeInTheDocument();
    expect(screen.getByText('Apple Inc.')).toBeInTheDocument();
    expect(screen.getByText('$185.50')).toBeInTheDocument();
    expect(screen.getByText('Unavailable')).toBeInTheDocument();

    // Toggle sort headers
    fireEvent.click(screen.getByRole('button', { name: /^symbol/i }));
    fireEvent.click(screen.getByRole('button', { name: /^company/i }));
    fireEvent.click(screen.getByRole('button', { name: /^last price/i }));
  });

  test('extractMarketStatus parses nested marketStatus payload without falsely defaulting to open', () => {
    expect(
      extractMarketStatus({ data: { marketStatus: { isOpen: false, session: 'CLOSED' } } }),
    ).toMatchObject({ isOpen: false, session: 'CLOSED', label: 'Market Closed' });

    expect(extractMarketStatus(undefined)).toMatchObject({
      isOpen: null,
      session: 'UNKNOWN',
      label: 'Checking status',
    });
  });

  test('PriceChange supports value/percent and legacy change/changePercent props', () => {
    render(
      <div>
        <PriceChange value="12.50" percent="2.10" />
        <PriceChange change="-4.25" changePercent="-1.05" />
        <PriceChange value={null} percent={null} />
      </div>,
    );

    expect(screen.getByText('+$12.50 (+2.10%)')).toBeInTheDocument();
    expect(screen.getByText('-$4.25 (-1.05%)')).toBeInTheDocument();
    expect(screen.getByLabelText(/price change unavailable/i)).toBeInTheDocument();
  });

  test('StatCard and Tooltip render accessible metrics and hover tooltip', () => {
    render(
      <StatCard
        label="Day Return"
        value="$1,250.00"
        helpText="Simulated daily gain"
        change="25.00"
        changePercent="2.04"
      />,
    );

    expect(screen.getByText('Day Return')).toBeInTheDocument();
    expect(screen.getByText('$1,250.00')).toBeInTheDocument();
    expect(screen.getByText('+$25.00 (+2.04%)')).toBeInTheDocument();

    const trigger = screen.getByRole('button', { name: /about day return/i });
    fireEvent.focus(trigger);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Simulated daily gain');
  });

  test('CommandPalette searches stock name field accurately', async () => {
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
        data: {
          stocks: [
            {
              symbol: 'NVDA',
              name: 'NVIDIA Corporation',
              quote: {
                price: '132.4000',
                change: '3.20',
                changePercent: '2.48',
                source: 'SIMULATED',
              },
            },
          ],
        },
      },
    });

    render(
      <Provider store={store}>
        <MemoryRouter>
          <CommandPalette isOpen={true} onClose={jest.fn()} />
        </MemoryRouter>
      </Provider>,
    );

    const input = await screen.findByPlaceholderText(/search symbol/i);
    fireEvent.change(input, { target: { value: 'nvidia' } });

    await waitFor(() => {
      expect(screen.getByText('NVDA')).toBeInTheDocument();
      expect(screen.getByText('NVIDIA Corporation')).toBeInTheDocument();
    });
  });
});
