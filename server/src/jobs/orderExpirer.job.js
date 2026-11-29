import { runInTransaction } from '../config/db.js';
import { ORDER_STATUSES } from '../constants/orderStatus.js';
import { orderRepository } from '../repositories/order.repository.js';

/**
 * Expires all OPEN orders past `expiresAt` and releases reserved cash/shares atomically (PRD 20.6).
 */
export async function runOrderExpirerCycle({
  tradingService,
  nowFn = () => Date.now(),
  onOrderExpired,
} = {}) {
  const now = new Date(nowFn());
  const expiredCandidates = await orderRepository.listExpiredOpenOrders(now);
  let expiredCount = 0;

  for (const candidate of expiredCandidates) {
    const expiredOrder = await runInTransaction(async (session) => {
      const orderDoc = await orderRepository.findByIdAndUser(
        candidate._id,
        candidate.userId,
        session,
      );
      if (!orderDoc) return null;
      return tradingService.releaseReservationInTx(orderDoc, ORDER_STATUSES.EXPIRED, {}, session);
    });

    if (expiredOrder) {
      expiredCount += 1;
      if (onOrderExpired) {
        await onOrderExpired(expiredOrder);
      }
    }
  }

  return { expiredCount };
}
