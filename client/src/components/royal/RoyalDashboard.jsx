import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  getBoundApiClient,
  useGetMarketStatusQuery,
  useGetPortfolioHoldingsQuery,
  useGetPortfolioPerformanceQuery,
  useGetPortfolioSummaryQuery,
  useGetTradesQuery,
} from '../../app/api.js';
import { clearCredentials } from '../../features/auth/authSlice.js';
import { addToast } from '../../features/ui/toastSlice.js';
import { extractMarketStatus } from '../../lib/marketStatus.js';
import { RoyalCalendarStatsPanel } from './RoyalCalendarStatsPanel.jsx';
import { RoyalPortfolioChart } from './RoyalPortfolioChart.jsx';
import { RoyalSidebar } from './RoyalSidebar.jsx';
import { RoyalStatCards } from './RoyalStatCards.jsx';
import { RoyalTopbar } from './RoyalTopbar.jsx';

const GUEST_PREVIEW_POINTS = [
  { date: 'Day 1', totalValue: '98200.00' },
  { date: 'Day 3', totalValue: '99150.00' },
  { date: 'Day 6', totalValue: '98840.00' },
  { date: 'Day 9', totalValue: '100420.00' },
  { date: 'Day 12', totalValue: '99980.00' },
  { date: 'Day 15', totalValue: '102140.00' },
  { date: 'Day 18', totalValue: '103650.00' },
  { date: 'Today', totalValue: '104820.50' },
];

function computeHoldingsWinRate(holdings, totalTrades) {
  if (Array.isArray(holdings) && holdings.length > 0) {
    const winners = holdings.filter((h) => Number(h.unrealizedPnl) > 0).length;
    const pct = ((winners / holdings.length) * 100).toFixed(1);
    return `${pct}%`;
  }
  return totalTrades > 0 ? 'Settled' : '—';
}

function extractPortfolioStats(summary, holdings) {
  return {
    portfolioValue: summary.totalValue ?? '100000.00',
    dayChangePct: summary.dailyPnlPct ?? summary.totalPnlPct ?? '0.00',
    activePositions: summary.positionsCount ?? holdings.length ?? 0,
    positionsChangePct: summary.unrealizedPnlPct ?? summary.totalPnlPct ?? '0.00',
  };
}

function extractExecutionStats({ summary, holdings, perf, totalTrades, market }) {
  const sessionLabel = market.session || 'SIM';
  return {
    points: perf?.points,
    totalTrades: totalTrades.toLocaleString('en-US'),
    tradesChangePct: perf?.changePct ?? summary.totalPnlPct ?? '0.00',
    executionTime: market.session === 'OPEN' ? '14 ms · Live Sim' : 'Queued Sim',
    winRatePct: computeHoldingsWinRate(holdings, totalTrades),
    winRateDeltaPct: null,
    connectedBroker: `TradeX · NSE/BSE (${sessionLabel})`,
    marketSession: market.session,
  };
}

function unwrapField(res, field, fallback) {
  const payload = res?.data;
  return payload && payload[field] !== undefined ? payload[field] : fallback;
}

function buildLiveMetrics({ summaryData, holdingsData, perfData, tradesData, marketData }) {
  const summary = unwrapField(summaryData, 'summary', {});
  const holdings = unwrapField(holdingsData, 'holdings', []);
  const trades = unwrapField(tradesData, 'trades', []);
  const totalTrades = tradesData?.meta?.total ?? trades.length;
  const market = extractMarketStatus(marketData);

  return {
    ...extractPortfolioStats(summary, holdings),
    ...extractExecutionStats({
      summary,
      holdings,
      perf: unwrapField(perfData, 'performance', null),
      totalTrades,
      market,
    }),
  };
}

function buildGuestMetrics() {
  return {
    portfolioValue: '104820.50',
    dayChangePct: '1.84',
    activePositions: '6',
    positionsChangePct: '4.82',
    points: GUEST_PREVIEW_POINTS,
    totalTrades: '148',
    tradesChangePct: '4.82',
    executionTime: '18 ms · Sim',
    winRatePct: '66.7%',
    winRateDeltaPct: '2.40',
    connectedBroker: 'TradeX · NSE & BSE Paper',
    marketSession: 'PREVIEW',
  };
}

export function RoyalDashboard({ reducedMotion = false }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [range, setRange] = useState('1M');
  const { accessToken, user } = useSelector((state) => state.auth || {});
  const isAuthenticated = Boolean(accessToken);

  const summaryQ = useGetPortfolioSummaryQuery(undefined, { skip: !isAuthenticated });
  const holdingsQ = useGetPortfolioHoldingsQuery(undefined, { skip: !isAuthenticated });
  const perfQ = useGetPortfolioPerformanceQuery(range, { skip: !isAuthenticated });
  const tradesQ = useGetTradesQuery({ page: 1, limit: 50 }, { skip: !isAuthenticated });
  const marketQ = useGetMarketStatusQuery(undefined, { skip: !isAuthenticated });

  const metrics = isAuthenticated
    ? buildLiveMetrics({
        summaryData: summaryQ.data,
        holdingsData: holdingsQ.data,
        perfData: perfQ.data,
        tradesData: tradesQ.data,
        marketData: marketQ.data,
      })
    : buildGuestMetrics();

  const handleRetryAll = () => {
    summaryQ.refetch();
    holdingsQ.refetch();
    perfQ.refetch();
    tradesQ.refetch();
    marketQ.refetch();
  };

  const handleDisconnect = async () => {
    try {
      await getBoundApiClient().post('/auth/logout');
    } catch {
      // Clear local session regardless of network response
    }
    dispatch(clearCredentials());
    dispatch(addToast({ type: 'info', title: 'Disconnected', message: 'Signed out safely.' }));
    navigate('/login');
  };

  const statsLoading = isAuthenticated && (summaryQ.isLoading || holdingsQ.isLoading);
  const statsError = isAuthenticated && (summaryQ.isError || holdingsQ.isError);
  const sideLoading = isAuthenticated && (tradesQ.isLoading || marketQ.isLoading);
  const sideError = isAuthenticated && tradesQ.isError && marketQ.isError;

  return (
    <>
      <img
        className="rv-glow rv-a"
        style={{ '--d': '1s' }}
        alt=""
        src="/assets/dashboard-glow.png"
      />

      <section
        id="dashboard-preview"
        aria-label="Trading performance dashboard"
        className="rv-dash rv-a"
        style={{ '--d': '1.05s' }}
      >
        <RoyalSidebar isAuthenticated={isAuthenticated} onDisconnect={handleDisconnect} />

        <div className="rv-main">
          <RoyalTopbar
            user={user}
            isAuthenticated={isAuthenticated}
            marketSession={metrics.marketSession}
          />

          <RoyalStatCards
            portfolioValue={metrics.portfolioValue}
            dayChangePct={metrics.dayChangePct}
            activePositions={metrics.activePositions}
            positionsChangePct={metrics.positionsChangePct}
            isLoading={statsLoading}
            isError={statsError}
            isPreview={!isAuthenticated}
            onRetry={handleRetryAll}
          />

          <RoyalPortfolioChart
            points={metrics.points}
            fallbackValue={metrics.portfolioValue}
            range={range}
            onRangeChange={isAuthenticated ? setRange : undefined}
            isLoading={isAuthenticated && perfQ.isLoading}
            isError={isAuthenticated && perfQ.isError}
            reducedMotion={reducedMotion}
            onRetry={() => perfQ.refetch()}
          />

          <RoyalCalendarStatsPanel
            totalTrades={metrics.totalTrades}
            tradesChangePct={metrics.tradesChangePct}
            executionTime={metrics.executionTime}
            winRatePct={metrics.winRatePct}
            winRateDeltaPct={metrics.winRateDeltaPct}
            connectedBroker={metrics.connectedBroker}
            isLoading={sideLoading}
            isError={sideError}
          />
        </div>
      </section>
    </>
  );
}
