import { storageScope } from '@/offline/sessionStore';
import { randomUUID } from '@/lib/uuid';
import { getDatabase, isNativeDatabase } from '@/offline/database';
import { enqueueChange, getPendingQueue } from '@/repositories/localRepository';

function webExpensesKey(familyId) {
  return `fampocket_${storageScope()}_db_expenses_${familyId}`;
}

function readWeb(familyId) {
  try {
    return JSON.parse(localStorage.getItem(webExpensesKey(familyId))) || [];
  } catch {
    return [];
  }
}

function writeWeb(familyId, records) {
  localStorage.setItem(webExpensesKey(familyId), JSON.stringify(records));
}

export async function listLocalExpenses(familyId, { includeDeleted = false } = {}) {
  if (!isNativeDatabase()) {
    return readWeb(familyId)
      .filter((record) => includeDeleted || !record.deleted_at)
      .map((record) => ({
        ...record,
        created_date: record.created_date || record.created_at,
        updated_date: record.updated_date || record.updated_at,
      }));
  }
  const db = await getDatabase();
  const result = await db.query(
    `SELECT * FROM expenses WHERE family_group_id = ? ${includeDeleted ? '' : 'AND deleted_at IS NULL'} ORDER BY date DESC, created_at DESC, id DESC`,
    [familyId],
  );
  return (result.values || []).map((record) => ({
    ...record,
    is_recurring: !!record.is_recurring,
    created_date: record.created_at,
    updated_date: record.updated_at,
  }));
}

export async function upsertLocalExpense(record, { force = false } = {}) {
  const localExisting = record.sync_status === 'synced' && !force ? await getLocalExpense(record.family_group_id, record.id) : null;
  if (record.sync_status === 'synced') delete record._sync_base;
  else if (localExisting?._sync_base) record._sync_base = localExisting._sync_base;
  if (!force && localExisting?.sync_status === 'pending' && record.sync_status === 'synced') {
    return localExisting;
  }
  if (!isNativeDatabase()) {
    const familyId = record.family_group_id;
    const records = readWeb(familyId);
    const index = records.findIndex((item) => item.id === record.id);
    if (index >= 0) records[index] = record;
    else records.unshift(record);
    writeWeb(familyId, records);
    return;
  }
  const db = await getDatabase();
  await db.run(
    `INSERT INTO expenses (
      id, family_group_id, category_id, category_name, amount, note, date,
      payment_method, receipt_url, is_recurring, created_by_id, created_at,
      updated_at, deleted_at, version, source_device, sync_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      family_group_id=excluded.family_group_id,
      category_id=excluded.category_id,
      category_name=excluded.category_name,
      amount=excluded.amount,
      note=excluded.note,
      date=excluded.date,
      payment_method=excluded.payment_method,
      receipt_url=excluded.receipt_url,
      is_recurring=excluded.is_recurring,
      created_by_id=excluded.created_by_id,
      created_at=excluded.created_at,
      updated_at=excluded.updated_at,
      deleted_at=excluded.deleted_at,
      version=excluded.version,
      source_device=excluded.source_device,
      sync_status=excluded.sync_status`,
    [
      record.id,
      record.family_group_id,
      record.category_id || null,
      record.category_name || '',
      Number(record.amount),
      record.note || '',
      record.date,
      record.payment_method || 'upi',
      record.receipt_url || null,
      record.is_recurring ? 1 : 0,
      record.created_by_id || null,
      record.created_at || record.created_date || new Date().toISOString(),
      record.updated_at || record.updated_date || new Date().toISOString(),
      record.deleted_at || null,
      Number(record.version || 1),
      record.source_device || 'android',
      record.sync_status || 'synced',
    ],
  );
}

export async function getLocalExpense(familyId, id) {
  if (!isNativeDatabase()) return readWeb(familyId).find(record => record.id === id) || null;
  const db = await getDatabase();
  const result = await db.query('SELECT * FROM expenses WHERE family_group_id = ? AND id = ?', [familyId, id]);
  const row = result.values?.[0];
  if (!row) return null;
  if (row.sync_status === 'pending') {
    const queued = (await getPendingQueue()).find(entry => entry.entity === 'expense' && entry.entity_id === id);
    if (queued) return queued.payload;
  }
  return { ...row, is_recurring: !!row.is_recurring };
}

export async function createLocalExpense(payload, user) {
  const now = new Date().toISOString();
  const record = {
    ...payload,
    id: randomUUID(),
    created_by_id: user?.id,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    version: 1,
    source_device: 'android',
    sync_status: 'pending',
    _sync_base: null,
  };
  await enqueueExpenseChange('create', record);
  await upsertLocalExpense(record);
  return record;
}

export async function updateLocalExpense(familyId, id, payload) {
  const existing = await getLocalExpense(familyId, id);
  if (!existing) throw new Error('Expense not found locally');
  const record = {
    ...existing,
    ...payload,
    id,
    updated_at: new Date().toISOString(),
    version: Number(existing.version || 1) + 1,
    sync_status: 'pending',
    _sync_base: existing._sync_base || existing,
  };
  await enqueueExpenseChange('update', record);
  await upsertLocalExpense(record);
  return record;
}

export async function deleteLocalExpense(familyId, id) {
  const existing = await getLocalExpense(familyId, id);
  if (!existing) return;
  const record = {
    ...existing,
    deleted_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    version: Number(existing.version || 1) + 1,
    sync_status: 'pending',
    _sync_base: existing._sync_base || existing,
  };
  await enqueueExpenseChange('delete', record);
  await upsertLocalExpense(record);
}

export async function enqueueExpenseChange(action, record) {
  await enqueueChange('expense', action, record);
}
