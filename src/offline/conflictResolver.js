import { fampocket } from '@/api/famPocketClient';
import { getPendingQueue, clearPendingQueueItem } from '@/repositories/localRepository';
import { enqueueExpenseChange, upsertLocalExpense } from '@/repositories/expenseRepository';
import { storageScope } from './sessionStore';

export async function reviewConflict(familyId) {
  const scope = storageScope();
  const item = (await getPendingQueue()).find(entry =>
    entry.entity === 'expense' && entry.last_error === 'Expense changed on another device');
  if (!item) throw Error('Changes have already been refreshed.');
  const snapshot = await fampocket.sync.snapshot();
  const remote = snapshot.expenses.find(row => row.id === item.entity_id);
  if (!remote || familyId !== snapshot.family.id || scope !== storageScope()) throw Error('Refresh this family before resolving changes.');
  return { item, remote, scope };
}

export async function resolveConflict({ item, remote, scope }, useLocal) {
  if (scope !== storageScope() || !(await getPendingQueue()).some(entry => entry.id === item.id))
    throw Error('Changes have already been refreshed.');
  if (useLocal) {
    if (remote.deleted_at) throw Error('This expense has been removed. Review the deletion before adding another entry.');
    const updated = { ...item.payload, _sync_base: { ...remote, sync_status: 'synced' },
      updated_at: new Date().toISOString(), version: Number(remote.version) + 1, sync_status: 'pending' };
    await enqueueExpenseChange(item.action, updated);
    await upsertLocalExpense(updated);
  } else {
    await upsertLocalExpense({ ...remote, sync_status: 'synced' }, { force: true });
    await clearPendingQueueItem(item);
  }
  window.dispatchEvent(new CustomEvent('fampocket:local-data-updated', { detail: { familyId: remote.family_group_id } }));
}
