import { AUDIT_ACTIONS } from '../constants/orderStatus.js';
import { ACTOR_ROLES } from '../constants/roles.js';
import { Portfolio } from '../models/index.js';
import { transactionRepository } from '../repositories/transaction.repository.js';
import { cmpMoney, formatCash, sumMoney } from '../utils/money.js';

/**
 * Reconciles `portfolios.cash` against `Σ transactions.amount` (PRD Section 17.7 & 20.8).
 * Any mismatch creates a `RECONCILIATION_MISMATCH` audit entry.
 */
export async function runReconciliation({ userId, auditService } = {}) {
  const filter = userId ? { userId } : {};
  const portfolios = await Portfolio.find(filter).lean();
  const mismatches = [];

  for (const p of portfolios) {
    const txs = await transactionRepository.findAllForUserAsc(p.userId);
    const ledgerSum = formatCash(sumMoney(txs.map((t) => t.amount.toString())));
    const portfolioCash = formatCash(p.cash.toString());

    if (cmpMoney(ledgerSum, portfolioCash) !== 0) {
      const mismatch = {
        userId: p.userId.toString(),
        portfolioCash,
        ledgerSum,
      };
      mismatches.push(mismatch);

      if (auditService) {
        await auditService.record({
          actorRole: ACTOR_ROLES.SYSTEM,
          action: AUDIT_ACTIONS.RECONCILIATION_MISMATCH,
          targetType: 'Portfolio',
          targetId: p.userId.toString(),
          metadata: mismatch,
        });
      }
    }
  }

  return {
    checked: portfolios.length,
    mismatches,
    ok: mismatches.length === 0,
  };
}
