import { applyLocalBalanceChange } from '@/repositories/balanceRepository';

// Map an expense payment_method to a balance bucket.
// 'cash' reduces the Cash balance; every other method (upi, bank_transfer,
// card, bank, other) reduces the shared Bank balance.
export function balanceBucket(paymentMethod) {
  return paymentMethod === 'cash' ? 'cash' : 'bank';
}

// Queue an idempotent family balance delta locally; the sync API enforces admin access.
export async function applyBalanceDelta(familyGroupId, { bank = 0, cash = 0, income_date = undefined } = {}) {
  if (!familyGroupId) return;
  if (bank === 0 && cash === 0) return;
  return applyLocalBalanceChange(familyGroupId, { mode: 'delta', bank, cash, income_date });
}

// Set the Bank and Cash balances to absolute values (used by "Manage Balance"
// to configure the initial / current balances).
export async function setFamilyBalances(familyGroupId, bankBalance, cashBalance) {
  return applyLocalBalanceChange(familyGroupId, {
    mode: 'set',
    bank_balance: Number(bankBalance) || 0,
    cash_balance: Number(cashBalance) || 0,
  });
}