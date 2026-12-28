import { getCachedUser } from '@/offline/sessionStore';
import { getPendingQueue, getLocalRecord, enqueueChange } from '@/repositories/localRepository';
import { randomUUID } from '@/lib/uuid';

function balanceBucket(paymentMethod) {
  return paymentMethod === 'cash' ? 'cash' : 'bank';
}

export async function getFamilyBalance(familyId) {
  const group = await getLocalRecord('family_group', familyId);
  if (!group) return null;
  const result = { ...group, income: [...(group.income || [])] };
  const queue = await getPendingQueue();
  for (const operation of queue) {
    if (operation.entity === 'family_balance' && operation.payload?.family_group_id === familyId) {
      const { mode, bank = 0, cash = 0, bank_balance: bankSet, cash_balance: cashSet } = operation.payload;
      if (operation.payload.income_date && !result.income.some(i => i.id === operation.entity_id)) {
        result.income.push({ id: operation.entity_id, date: operation.payload.income_date, cents: Math.round((bank + cash) * 100), user_id: operation.payload.user_id });
      }
      if (mode === 'set') {
        result.bank_balance = Number(bankSet) || 0;
        result.cash_balance = Number(cashSet) || 0;
      } else {
        result.bank_balance = (Number(result.bank_balance) || 0) + Number(bank || 0);
        result.cash_balance = (Number(result.cash_balance) || 0) + Number(cash || 0);
      }
    }
    if (operation.entity === 'expense' && operation.payload?.family_group_id === familyId) {
      const expense = operation.payload;
      const base = expense._sync_base;
      if (base && !base.deleted_at && base.sync_status !== 'pending') {
        const baseField = balanceBucket(base.payment_method) === 'cash' ? 'cash_balance' : 'bank_balance';
        result[baseField] = Number(result[baseField]) + Number(base.amount || 0);
      }
      if (operation.action !== 'delete' && !expense.deleted_at) {
        const currentField = balanceBucket(expense.payment_method) === 'cash' ? 'cash_balance' : 'bank_balance';
        result[currentField] = Number(result[currentField]) - Number(expense.amount || 0);
      }
    }
  }
  return result;
}

export async function applyLocalBalanceChange(familyId, change) {
  const user = await getCachedUser();
  if (!familyId || !user?.id) throw new Error('Family and authenticated user are required');
  const current = await getFamilyBalance(familyId);
  if (!current) throw new Error('Family balance is not available on this device yet');
  const nextBank = change.mode === 'set'
    ? Number(change.bank_balance)
    : Number(current.bank_balance || 0) + Number(change.bank || 0);
  const nextCash = change.mode === 'set'
    ? Number(change.cash_balance)
    : Number(current.cash_balance || 0) + Number(change.cash || 0);
  if (!Number.isFinite(nextBank) || !Number.isFinite(nextCash) || nextBank < 0 || nextCash < 0) {
    throw new Error('Balance cannot be negative');
  }
  const operationId = randomUUID();
  const data = { ...change, family_group_id: familyId, operation_id: operationId };
  const operation = {
    id: operationId,
    family_group_id: familyId,
    user_id: user.id,
    mode: change.mode,
    bank: change.bank,
    cash: change.cash,
    bank_balance: change.bank_balance,
    cash_balance: change.cash_balance,
    updated_at: new Date().toISOString(),
    version: 1,
  };
  await enqueueChange('family_balance', change.mode, { ...operation, ...data });
  const { synchronizeFamily } = await import('@/offline/syncEngine');
  synchronizeFamily(familyId).catch((error) => {
    window.dispatchEvent(new CustomEvent('fampocket:sync-state', {
      detail: { status: 'failed', error: error?.message || 'Sync failed' },
    }));
  });
  return getFamilyBalance(familyId);
}
