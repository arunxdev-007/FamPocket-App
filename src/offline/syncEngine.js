import { storageScope } from '@/offline/sessionStore';
import { fampocket } from '@/api/famPocketClient';
import { getDatabase, isNativeDatabase } from '@/offline/database';
import { isOnline } from '@/offline/networkStatus';
import { getCachedUser } from '@/offline/sessionStore';
import { listLocalExpenses, upsertLocalExpense } from '@/repositories/expenseRepository';
import {
  clearPendingQueueItem,
  failPendingQueueItem,
  getPendingQueue,
  getLocalRecord,
  listLocalRecords,
  removeLocalRecord,
  replaceLocalRecords,
  saveLocalRecord,
} from '@/repositories/localRepository';

const running = new Map();
const retryTimers = new Map();
function scheduleRetry(scope, familyId, attempts) {
  clearTimeout(retryTimers.get(scope));
  const delay = Math.min(300000, 2000 * 2 ** Math.min(attempts, 8));
  retryTimers.set(scope, setTimeout(() => {
    retryTimers.delete(scope);
    getCachedUser().then(user => {
      if (!document.hidden && user && storageScope() === scope) return synchronizeFamily(familyId);
    }).catch(() => {});
  }, delay));
}

async function getCursor() {
  if (!isNativeDatabase()) return localStorage.getItem(`fampocket_${storageScope()}_sync_cursor`) || '';
  const db = await getDatabase();
  const result = await db.query('SELECT value FROM meta WHERE key = ?', ['sync_cursor']);
  return result.values?.[0]?.value || '';
}

async function setCursor(cursor) {
  if (!isNativeDatabase()) {
    localStorage.setItem(`fampocket_${storageScope()}_sync_cursor`, cursor || '');
    return;
  }
  const db = await getDatabase();
  await db.run(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
    ['sync_cursor', cursor || ''],
  );
}

async function applyServerRecord(entity, record) {
  if (entity === 'expense') {
    await upsertLocalExpense({ ...record, sync_status: 'synced' }, { force: true });
    return;
  }
  await saveLocalRecord(entity, { ...record, sync_status: 'synced' });
}

async function markSynced(item, result) {
  const latest = (await getPendingQueue()).find(entry => entry.entity === item.entity && entry.entity_id === item.entity_id);
  if (!latest || latest.id !== item.id) return;
  await persistAcknowledgement(item, result);
  await clearPendingQueueItem(item);
}

async function persistAcknowledgement(item, result) {
  if (item.entity === 'expense' && result.record) {
    await applyServerRecord('expense', result.record);
    return;
  }
  if (item.entity === 'family_balance' && result.record) {
    await applyServerRecord('family_group', result.record);
    return;
  }
  if (result.record) {
    if (item.entity_id !== result.record.id) {
      const local = await getLocalRecord(item.entity, item.entity_id, { includeDeleted: true });
      if (local) await removeLocalRecord(item.entity, local);
    }
    await applyServerRecord(item.entity, result.record);
    return;
  }
  const local = await getLocalRecord(item.entity, item.entity_id, { includeDeleted: true });
  if (local) await removeLocalRecord(item.entity, { ...local, sync_status: 'synced' });
}

function recordsChanged(current, incoming) {
  const settled = current.filter((record) => record.sync_status !== 'pending');
  const importantFields = [
    'updated_at', 'read', 'amount', 'bank_balance', 'cash_balance', 'monthly_budget',
    'name', 'target_amount', 'saved_amount', 'role', 'notif_inapp', 'notif_email',
    'user_name', 'deleted_at', 'month_key', 'status', 'used_at', 'icon', 'color',
    'is_default', 'budget_limit', 'target_date', 'currency', 'currency_symbol',
    'email', 'token', 'expires_at',
  ];
  if (settled.length !== incoming.length) return true;
  const byId = new Map(settled.map(item => [item.id, item]));
  return incoming.some((record) => {
    const cached = byId.get(record.id);
    if (!cached) return true;
    if (Array.isArray(record.income) && JSON.stringify(record.income) !== JSON.stringify(cached.income)) return true;
    return importantFields.some((field) => (field !== 'updated_at' || record[field] != null) && cached[field] !== record[field]);
  });
}

async function applySnapshot(snapshot, familyId) {
  let changed = false;
  const cachedFamily = await getLocalRecord('family_group', familyId);
  if (cachedFamily?.sync_status !== 'pending') {
    if (!cachedFamily || recordsChanged([cachedFamily], [snapshot.family])) changed = true;
    await saveLocalRecord('family_group', { ...snapshot.family, sync_status: 'synced' });
  }
  const records = [
    ['family_member', snapshot.family_members, { family_group_id: familyId }],
    ['category', snapshot.categories, { family_group_id: familyId }],
    ['category_budget', snapshot.category_budgets, { family_group_id: familyId }],
    ['goal', snapshot.goals, { family_group_id: familyId }],
    ['contribution', snapshot.contributions, { family_group_id: familyId }],
    ['notification', snapshot.notifications, { user_id: (await getCachedUser())?.id }],
    ['invitation', snapshot.invitations, { family_group_id: familyId }],
  ];
  for (const [entity, items, scope] of records) {
    const cached = await listLocalRecords(entity, scope);
    if (recordsChanged(cached, items || [])) changed = true;
    if (entity === 'notification' && isNativeDatabase() && localStorage.getItem('fp_alerts_' + storageScope()) === 'yes' &&
        items?.some(n => !n.read && !cached.some(old => old.id === n.id))) {
      import('@capacitor/local-notifications').then(({ LocalNotifications }) => LocalNotifications.schedule({
        notifications: [{ id: 124, title: 'FamPocket', body: 'You have a new family update.' }],
      })).catch(() => {});
    }
    await replaceLocalRecords(entity, items || [], {
      familyId: scope.family_group_id,
      userId: scope.user_id,
    });
  }
  const cachedExpenses = await listLocalExpenses(familyId, { includeDeleted: true });
  if (recordsChanged(cachedExpenses, snapshot.expenses || [])) changed = true;
  const indexed = new Map(cachedExpenses.map(e => [e.id, e]));
  for (const expense of snapshot.expenses || []) {
    const cached = indexed.get(expense.id);
    if (cached?.sync_status === 'synced' && cached.version === expense.version && cached.updated_at === expense.updated_at) continue;
    await upsertLocalExpense({ ...expense, sync_status: 'synced' });
  }
  return changed;
}

async function performSync(familyId) {
  const owner = await getCachedUser();
  if (!owner || familyId !== owner.family_group_id) return { status: 'idle', pending: 0 };
  const scope = storageScope();
  if (!await isOnline()) {
    return { status: 'offline', pending: (await getPendingQueue()).length };
  }

  let failures = 0;
  let successful = 0;
  const queue = await getPendingQueue();
  // Keep dependent creates behind their parent even after a pending edit moves it.
  const priority = item => item.action === 'delete' ? 1 :
    ['category','goal'].includes(item.entity) ? 0 : 1;
  queue.sort((a,b) => priority(a) - priority(b));
  if (queue.length) {
    const operations = queue.map((item) => ({
      id: item.entity_id,
      owner_id: owner.id,
      family_group_id: familyId,
      operation_id: item.payload?.operation_id || item.id,
      entity: item.entity,
      action: item.action,
      data: item.payload,
      version: item.version,
      base_version: item.payload?._sync_base?.version || 0,
      source_device: item.source_device,
      updated_at: item.updated_at,
    }));
    try {
      const response = await fampocket.sync.push(operations);
      if (storageScope() !== scope) throw new Error('Account changed');
      for (let index = 0; index < queue.length; index += 1) {
        const item = queue[index];
        const result = response.results?.[index];
        if (result?.status === 'synced') {
          await markSynced(item, result);
          successful += 1;
        } else {
          failures += 1;
          await failPendingQueueItem(item, new Error(result?.reason || 'Sync failed'));
        }
      }
    } catch (error) {
      for (const item of queue) {
        failures += 1;
        await failPendingQueueItem(item, error);
      }
      const result = { status: 'failed', pending: (await getPendingQueue()).length, error: error.message };
      window.dispatchEvent(new CustomEvent('fampocket:sync-state', { detail: result }));
      return result;
    }
  }

  try {
    const cursor = await getCursor();
    let dataChanged = successful > 0;
    const pulled = await fampocket.sync.pull(cursor);
    if (storageScope() !== scope) throw new Error('Account changed');
    for (const change of pulled.changes || []) {
      if (change.entity === 'expense') {
        await upsertLocalExpense({ ...change.record, sync_status: 'synced' });
        dataChanged = true;
      }
    }
    const snapshot = await fampocket.sync.snapshot();
    if (storageScope() !== scope || snapshot.family.id !== familyId) throw new Error('Family changed');
    dataChanged = (await applySnapshot(snapshot, familyId)) || dataChanged;
    await setCursor(pulled.cursor || cursor);
    const pending = await getPendingQueue();
    const result = {
      status: failures || pending.length ? 'failed' : 'synced',
      pending: pending.length,
      error: failures ? 'Some changes could not be synchronized' : undefined,
    };
    if (dataChanged) {
      window.dispatchEvent(new CustomEvent('fampocket:local-data-updated', { detail: { familyId } }));
    }
    window.dispatchEvent(new CustomEvent('fampocket:sync-state', { detail: result }));
    return result;
  } catch (error) {
    const result = { status: 'failed', pending: (await getPendingQueue()).length, error: error.message };
    window.dispatchEvent(new CustomEvent('fampocket:sync-state', { detail: result }));
    return result;
  }
}

export async function synchronizeFamily(familyId) {
  if (!familyId) return { status: 'idle', pending: (await getPendingQueue()).length };
  const scope = storageScope();
  if (running.has(scope)) return running.get(scope);
  const task = performSync(familyId).then(async result => {
    if (scope !== storageScope()) return result;
    const pending = await getPendingQueue();
    if (result.status === 'failed' && pending.length && typeof document !== 'undefined') {
      scheduleRetry(scope, familyId, pending[0].attempts || 0);
    } else if (!pending.length) {
      clearTimeout(retryTimers.get(scope));
      retryTimers.delete(scope);
    }
    return result;
  }).finally(() => running.delete(scope));
  running.set(scope, task);
  return task;
}
