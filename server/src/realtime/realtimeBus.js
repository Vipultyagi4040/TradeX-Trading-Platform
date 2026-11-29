/**
 * Lightweight event bridge allowing services and background jobs to emit
 * user-scoped and symbol-scoped realtime updates without hard-coupling to Socket.IO.
 */
export function createRealtimeBus() {
  let target = null;

  return {
    attachGateway(gateway) {
      target = gateway;
    },
    detachGateway() {
      target = null;
    },
    emitQuoteUpdate(symbol, quote) {
      return target?.emitQuoteUpdate(symbol, quote);
    },
    emitOrderUpdate(userId, order) {
      return target?.emitOrderUpdate(userId, order);
    },
    emitPortfolioUpdate(userId, summary) {
      return target?.emitPortfolioUpdate(userId, summary);
    },
    emitMarketStatus(status) {
      return target?.emitMarketStatus(status);
    },
    emitSystemNotice(userIdOrNull, notice) {
      return target?.emitSystemNotice(userIdOrNull, notice);
    },
    disconnectUser(userId, reason) {
      return target?.disconnectUser(userId, reason);
    },
  };
}
