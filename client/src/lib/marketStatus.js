/**
 * Extracts normalized market status from API payload so topbar, dashboard, screener,
 * stock details, and terminal share one single source of truth.
 */
export function extractMarketStatus(marketStatusData) {
  const payload = marketStatusData?.data?.marketStatus || marketStatusData?.data;
  if (!payload || typeof payload !== 'object') {
    return {
      isOpen: null,
      session: 'UNKNOWN',
      label: 'Checking status',
      source: 'SIMULATED',
      asOf: null,
      simulationMode: false,
      canTradeAfterHours: false,
    };
  }

  const rawSession = payload.session ? String(payload.session).toUpperCase() : '';
  const hasBoolean = typeof payload.isOpen === 'boolean';
  const isOpen = hasBoolean ? payload.isOpen : rawSession === 'OPEN';
  const session = rawSession || (isOpen ? 'OPEN' : 'CLOSED');
  const simulationMode = Boolean(payload.simulationMode);
  const canTradeAfterHours = Boolean(payload.canTradeAfterHours ?? simulationMode);

  return {
    isOpen,
    session,
    label: isOpen ? 'Market Open' : 'Market Closed',
    source: payload.source || 'SIMULATED',
    asOf: payload.asOf || null,
    simulationMode,
    canTradeAfterHours,
  };
}
