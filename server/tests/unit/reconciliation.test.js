import {
  AUDIT_ACTIONS,
  TRANSACTION_REF_TYPES,
  TRANSACTION_TYPES,
} from '../../src/constants/orderStatus.js';
import { runReconciliation } from '../../src/jobs/reconciliation.job.js';
import { Portfolio } from '../../src/models/index.js';
import { transactionRepository } from '../../src/repositories/transaction.repository.js';
import { startTestDb, stopTestDb } from '../setup/testDb.js';

describe('Reconciliation job mismatch detection unit test', () => {
  beforeAll(async () => {
    await startTestDb('tradex_recon_test');
  });

  afterAll(async () => {
    await stopTestDb();
  });

  test('detects mismatch between portfolio cash and ledger sum and audits event', async () => {
    const userId = '65f000000000000000000001';
    await Portfolio.create({
      userId,
      cash: '1000.00',
      reservedCash: '0.00',
      startingCash: '1000.00',
    });

    // Only $800 in transactions -> $200 discrepancy
    await transactionRepository.appendEntry({
      userId,
      type: TRANSACTION_TYPES.ADMIN_ADJUSTMENT,
      amount: '800.00',
      balanceAfter: '800.00',
      reservedAfter: '0.00',
      refType: TRANSACTION_REF_TYPES.ADMIN,
      refId: '000000000000000000000001',
      description: 'Initial deposit',
    });

    const recordedAudits = [];
    const auditService = {
      record: async (entry) => recordedAudits.push(entry),
    };

    const result = await runReconciliation({ userId, auditService });
    expect(result.ok).toBe(false);
    expect(result.checked).toBe(1);
    expect(result.mismatches.length).toBe(1);
    expect(result.mismatches[0]).toEqual({
      userId,
      portfolioCash: '1000.00',
      ledgerSum: '800.00',
    });

    expect(recordedAudits.length).toBe(1);
    expect(recordedAudits[0].action).toBe(AUDIT_ACTIONS.RECONCILIATION_MISMATCH);
    expect(recordedAudits[0].targetId).toBe(userId);

    // Without auditService
    const noAuditResult = await runReconciliation({ userId });
    expect(noAuditResult.ok).toBe(false);

    // Matching portfolio and ledger (checked without userId filter)
    await transactionRepository.appendEntry({
      userId,
      type: TRANSACTION_TYPES.ADMIN_ADJUSTMENT,
      amount: '200.00',
      balanceAfter: '1000.00',
      reservedAfter: '0.00',
      refType: TRANSACTION_REF_TYPES.ADMIN,
      refId: '000000000000000000000002',
      description: 'Second deposit',
    });

    const matchingResult = await runReconciliation();
    expect(matchingResult.ok).toBe(true);
    expect(matchingResult.mismatches.length).toBe(0);
  });
});
