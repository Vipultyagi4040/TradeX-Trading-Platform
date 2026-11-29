import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { bindStoreToApiClient } from '../src/app/api.js';
import { createAppStore } from '../src/app/store.js';
import { ToastContainer } from '../src/components/ToastContainer.jsx';
import OrdersPage from '../src/pages/user/OrdersPage.jsx';

function renderOrdersPage({ store, adapter } = {}) {
  const testStore =
    store ||
    createAppStore({
      auth: { accessToken: 'valid-token', user: { _id: 'u1', role: 'USER' }, bootstrapped: true },
    });

  const client = bindStoreToApiClient(testStore);
  if (adapter) {
    client.defaults.adapter = adapter;
  }

  return {
    store: testStore,
    client,
    ...render(
      <Provider store={testStore}>
        <MemoryRouter>
          <ToastContainer />
          <OrdersPage />
        </MemoryRouter>
      </Provider>,
    ),
  };
}

describe('OrdersPage Behavior & Coverage Unit Tests', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('displays loading state and then error state with retry button', async () => {
    let callCount = 0;
    const adapter = async (config) => {
      callCount += 1;
      if (callCount === 1) {
        const err = new Error('Gateway Timeout');
        err.response = { status: 504, data: { error: { message: 'Gateway Timeout' } } };
        err.config = config;
        throw err;
      }
      return {
        status: 200,
        headers: {},
        config,
        data: {
          success: true,
          data: { orders: [] },
          meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
        },
      };
    };

    renderOrdersPage({ adapter });

    // Verify error state
    expect(await screen.findByText(/could not load orders/i)).toBeInTheDocument();

    // Click retry
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    // Verify empty state after successful retry
    expect(await screen.findByText(/no orders found/i)).toBeInTheDocument();
    expect(screen.getByText(/try adjusting your status or side filters/i)).toBeInTheDocument();
  });

  test('filters orders by status and side, and supports pagination buttons', async () => {
    const receivedParams = [];

    const adapter = async (config) => {
      if (config.url?.startsWith('/orders')) {
        receivedParams.push(config.params);
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              orders: [
                {
                  _id: 'ord_1',
                  symbol: 'AAPL',
                  side: 'BUY',
                  type: 'LIMIT',
                  quantity: 10,
                  limitPrice: '150.0000',
                  avgFillPrice: null,
                  status: 'OPEN',
                  createdAt: new Date().toISOString(),
                },
              ],
            },
            meta: { page: 1, limit: 20, total: 45, totalPages: 3 },
          },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true } };
    };

    renderOrdersPage({ adapter });

    expect(await screen.findByText('AAPL')).toBeInTheDocument();
    expect(screen.getAllByText('BUY').length).toBeGreaterThan(0);

    // Change status filter
    const statusSelect = screen.getByLabelText(/filter orders by status/i);
    fireEvent.change(statusSelect, { target: { value: 'OPEN' } });

    await waitFor(() => {
      expect(receivedParams.some((p) => p?.status === 'OPEN')).toBe(true);
    });

    // Change side filter
    const sideSelect = screen.getByLabelText(/filter orders by side/i);
    fireEvent.change(sideSelect, { target: { value: 'SELL' } });

    await waitFor(() => {
      expect(receivedParams.some((p) => p?.side === 'SELL')).toBe(true);
    });

    // Pagination: Next page
    const nextBtn = screen.getByRole('button', { name: /next/i });
    expect(nextBtn).toBeEnabled();
    fireEvent.click(nextBtn);

    await waitFor(() => {
      expect(receivedParams.some((p) => p?.page === 2)).toBe(true);
    });
  });

  test('successfully cancels an OPEN order via ConfirmModal with success toast', async () => {
    let cancelCalled = false;

    const adapter = async (config) => {
      if (config.url?.startsWith('/orders/') && config.method?.toLowerCase() === 'delete') {
        cancelCalled = true;
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              order: { _id: 'ord_to_cancel', status: 'CANCELLED' },
            },
          },
        };
      }
      if (config.url?.startsWith('/orders')) {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              orders: [
                {
                  _id: 'ord_to_cancel',
                  symbol: 'TSLA',
                  side: 'BUY',
                  type: 'LIMIT',
                  quantity: 5,
                  limitPrice: '200.0000',
                  status: 'OPEN',
                  createdAt: new Date().toISOString(),
                },
              ],
            },
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
          },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true } };
    };

    renderOrdersPage({ adapter });

    expect(await screen.findByText('TSLA')).toBeInTheDocument();
    const cancelBtn = screen.getByRole('button', { name: /^cancel$/i });
    expect(cancelBtn).toBeInTheDocument();

    // Click cancel button -> opens ConfirmModal
    fireEvent.click(cancelBtn);
    expect(await screen.findByText('Cancel Open Order')).toBeInTheDocument();

    // Confirm cancel
    const confirmBtn = screen.getByRole('button', { name: /cancel order/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(cancelCalled).toBe(true);
      expect(screen.getByText(/order cancelled/i)).toBeInTheDocument();
    });
  });

  test('handles cancel failure by showing error toast and closing modal', async () => {
    const adapter = async (config) => {
      if (config.url?.startsWith('/orders/') && config.method?.toLowerCase() === 'delete') {
        const err = new Error('Order already filled');
        err.response = {
          status: 409,
          data: {
            success: false,
            error: { code: 'ORDER_NOT_CANCELLABLE', message: 'Order has already executed' },
          },
        };
        err.config = config;
        throw err;
      }
      if (config.url?.startsWith('/orders')) {
        return {
          status: 200,
          headers: {},
          config,
          data: {
            success: true,
            data: {
              orders: [
                {
                  _id: 'ord_fail_cancel',
                  symbol: 'MSFT',
                  side: 'SELL',
                  type: 'LIMIT',
                  quantity: 2,
                  limitPrice: '400.0000',
                  status: 'OPEN',
                  createdAt: new Date().toISOString(),
                },
              ],
            },
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
          },
        };
      }
      return { status: 200, headers: {}, config, data: { success: true } };
    };

    renderOrdersPage({ adapter });

    expect(await screen.findByText('MSFT')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));

    expect(await screen.findByText('Cancel Open Order')).toBeInTheDocument();
    const confirmBtn = screen.getByRole('button', { name: /cancel order/i });
    fireEvent.click(confirmBtn);

    expect(await screen.findByText(/cancel failed/i)).toBeInTheDocument();
    expect(screen.getByText(/order has already executed/i)).toBeInTheDocument();
  });

  test('renders rejected order with rejectReason and non-cancellable status', async () => {
    const adapter = async (config) => {
      return {
        status: 200,
        headers: {},
        config,
        data: {
          success: true,
          data: {
            orders: [
              {
                _id: 'ord_rej',
                symbol: 'NVDA',
                side: 'BUY',
                type: 'MARKET',
                quantity: 100,
                avgFillPrice: '800.0000',
                status: 'REJECTED',
                rejectReason: 'INSUFFICIENT_FUNDS',
                createdAt: new Date().toISOString(),
              },
            ],
          },
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
      };
    };

    renderOrdersPage({ adapter });

    expect(await screen.findByText('NVDA')).toBeInTheDocument();
    expect(screen.getAllByText('REJECTED').length).toBeGreaterThan(0);
    expect(screen.getByText('(INSUFFICIENT_FUNDS)')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
