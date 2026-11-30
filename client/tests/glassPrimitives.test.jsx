import { fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Activity, Download, Search, TrendingUp } from 'lucide-react';
import {
  GlassButton,
  GlassInput,
  GlassPanel,
  GlassSelect,
  GlassTable,
  MetricCard,
  PageHeader,
  StatusBadge,
} from '../src/components/ui/index.js';

describe('Glassy UI Primitives', () => {
  test('renders PageHeader, GlassPanel, GlassButton, MetricCard, StatusBadge, GlassInput, GlassSelect, and GlassTable cleanly with jest-axe', async () => {
    const onSort = jest.fn();
    const onClick = jest.fn();

    const { container } = render(
      <div className="gd-app" data-theme="light">
        <PageHeader
          title="Portfolio Overview"
          subtitle="Paper holdings and cash allocation"
          badge={<StatusBadge status="ACTIVE" />}
          actions={
            <GlassButton variant="secondary" leftIcon={Download} onClick={onClick}>
              Export CSV
            </GlassButton>
          }
        />

        <div className="grid gap-3 md:grid-cols-2">
          <MetricCard
            title="Account Value"
            value="$104,820.50"
            icon={TrendingUp}
            delta="+4.8%"
            detail="vs prior session"
            tone="teal"
            helpText="Virtual cash plus marked positions"
          />
          <MetricCard
            label="Day Loss Limit"
            value="$4,500.00"
            icon={Activity}
            change="-120.00"
            changePercent="-1.10"
            subtext="Simulation risk limit"
          />
        </div>

        <GlassPanel
          title="Watchlist Positions"
          subtitle="Real-time simulated book"
          action={<StatusBadge status="PENDING" />}
        >
          <div className="mb-3 grid gap-3 sm:grid-cols-2">
            <GlassInput
              label="Filter symbols"
              icon={Search}
              placeholder="AAPL, MSFT..."
              helperText="Search by ticker or name"
            />
            <GlassSelect
              label="Order status"
              options={[
                { value: 'ALL', label: 'All statuses' },
                { value: 'OPEN', label: 'Open' },
              ]}
              defaultValue="ALL"
            />
          </div>

          <GlassTable
            sortKey="symbol"
            sortDirection="asc"
            onSort={onSort}
            columns={[
              { key: 'symbol', header: 'Symbol', sortable: true },
              {
                key: 'status',
                header: 'Status',
                accessor: (row) => <StatusBadge status={row.status} />,
              },
            ]}
            data={[
              { symbol: 'AAPL', status: 'FILLED' },
              { symbol: 'NVDA', status: 'CANCELLED' },
            ]}
          />
        </GlassPanel>
      </div>,
    );

    expect(screen.getByRole('heading', { name: 'Portfolio Overview' })).toBeInTheDocument();
    expect(screen.getByText('$104,820.50')).toBeInTheDocument();
    expect(screen.getByText('AAPL')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /export csv/i }));
    expect(onClick).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /^symbol/i }));
    expect(onSort).toHaveBeenCalledWith('symbol');

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('renders GlassButton variants and GlassInput error feedback accessibly', () => {
    render(
      <div>
        <GlassButton variant="buy" loading>
          Submit Buy
        </GlassButton>
        <GlassButton variant="sell">Submit Sell</GlassButton>
        <GlassInput label="Quantity" error="Must be positive" defaultValue="0" />
        <GlassTable
          columns={[{ key: 'name', header: 'Item' }]}
          data={[]}
          emptyMessage="Queue clear."
        />
      </div>,
    );

    expect(screen.getByRole('button', { name: /submit buy/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /submit sell/i })).toHaveClass(
      'bg-loss',
      'text-white',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Must be positive');
    expect(screen.getByText('Queue clear.')).toBeInTheDocument();
  });
});
