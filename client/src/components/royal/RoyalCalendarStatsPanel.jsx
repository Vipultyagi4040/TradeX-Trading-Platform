import { formatPercent } from '../../lib/formatters.js';

const WINDOW_DAYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

function formatMonthTitle() {
  try {
    return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date());
  } catch {
    return 'Current Session';
  }
}

export function RoyalCalendarStatsPanel({
  totalTrades,
  tradesChangePct,
  executionTime,
  winRatePct,
  winRateDeltaPct,
  connectedBroker,
  isLoading,
  isError,
}) {
  return (
    <div className="rv-card rv-cal rv-a" style={{ '--d': '1.75s' }}>
      <h2>{formatMonthTitle()}</h2>
      <div className="rv-sub">Start date–Now (monthly)</div>

      <div className="rv-days" aria-hidden="true">
        {WINDOW_DAYS.map((day) => {
          let cls;
          if (day === 1) cls = 's';
          else if (day <= 7) cls = 'r';
          return (
            <span key={day} className={cls}>
              {day}
            </span>
          );
        })}
      </div>

      {isLoading ? (
        <div
          role="status"
          aria-label="Loading execution statistics"
          style={{ color: '#8b8988', fontSize: '13px', padding: '16px 0' }}
        >
          Loading execution metrics…
        </div>
      ) : null}

      {!isLoading && isError ? (
        <div role="alert" style={{ color: '#f03b2a', fontSize: '13px', padding: '16px 0' }}>
          Execution stats unavailable.
        </div>
      ) : null}

      {!isLoading && !isError ? (
        <>
          <div className="rv-row">
            <span>Total trades</span>
            <b>
              {totalTrades}{' '}
              {tradesChangePct !== null && tradesChangePct !== undefined ? (
                <em
                  className={Number(tradesChangePct) >= 0 ? 'rv-up' : 'rv-dn'}
                  style={{ fontStyle: 'normal' }}
                >
                  {formatPercent(tradesChangePct)}
                </em>
              ) : null}
            </b>
          </div>

          <div className="rv-row">
            <span>Avg. execution</span>
            <b>{executionTime}</b>
          </div>

          <div className="rv-row">
            <span>Win rate</span>
            <b>
              {winRatePct}{' '}
              {winRateDeltaPct !== null && winRateDeltaPct !== undefined ? (
                <em
                  className={Number(winRateDeltaPct) >= 0 ? 'rv-up' : 'rv-dn'}
                  style={{ fontStyle: 'normal' }}
                >
                  {formatPercent(winRateDeltaPct)}
                </em>
              ) : null}
            </b>
          </div>

          <div className="rv-row">
            <span>Connected broker</span>
            <b>{connectedBroker}</b>
          </div>
        </>
      ) : null}
    </div>
  );
}
