import { storageScope, getCachedUser } from '@/offline/sessionStore';
import { getDatabase, isNativeDatabase } from '@/offline/database';
import { randomUUID } from '@/lib/uuid';

function localKey(entity) {
  return `fampocket_${storageScope()}_records_${entity}`;
}

function readWeb(entity) {
  try {
    return JSON.parse(localStorage.getItem(localKey(entity))) || [];
  } catch {
    return [];
  }
}

function writeWeb(entity, records) {
  localStorage.setItem(localKey(entity), JSON.stringify(records));
}

function matches(record, filter = {}) {
  return Object.entries(filter).every(([key, value]) => String(record[key] ?? '') === String(value ?? ''));
}

export async function listLocalRecords(entity, filter = {}) {
  let records;
  if (!isNativeDatabase()) {
    records = readWeb(entity);
  } else {
    const db = await getDatabase();
    const result = await db.query(
      'SELECT data FROM offline_records WHERE entity = ? AND deleted_at IS NULL',
      [entity],
    );
    records = (result.values || []).map((row) => JSON.parse(row.data));
  }
  return records.filter((record) => !record.deleted_at && matches(record, filter));
}

export async function getLocalRecord(entity, id, { includeDeleted = false } = {}) {
  let records;
  if (!isNativeDatabase()) {
    records = readWeb(entity);
  } else {
    const db = await getDatabase();
    const result = await db.query('SELECT data FROM offline_records WHERE entity = ? AND id = ?', [entity, id]);
    records = (result.values || []).map((row) => JSON.parse(row.data));
  }
  if (!includeDeleted) records = records.filter((record) => !record.deleted_at);
  return records.find((record) => record.id === id) || null;
}

export async function saveLocalRecord(entity, record, { enqueue = false, action = 'update', queuePayload = null } = {}) {
  const now = record.updated_at || record.updated_date || new Date().toISOString();
  const saved = {
    ...record,
    updated_at: now,
    version: Number(record.version || 1),
    sync_status: enqueue ? 'pending' : (record.sync_status || 'synced'),
  };
  if (enqueue) await enqueueChange(entity, action, queuePayload || saved);
  if (!isNativeDatabase()) {
    const records = readWeb(entity);
    const index = records.findIndex((item) => item.id === saved.id);
    if (index >= 0) records[index] = saved;
    else records.unshift(saved);
    writeWeb(entity, records);
  } else {
    const db = await getDatabase();
    await db.run(
      `INSERT INTO offline_records
        (entity, id, family_group_id, user_id, data, updated_at, deleted_at, version, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(entity, id) DO UPDATE SET
         family_group_id=excluded.family_group_id,
         user_id=excluded.user_id,
         data=excluded.data,
         updated_at=excluded.updated_at,
         deleted_at=excluded.deleted_at,
         version=excluded.version,
         sync_status=excluded.sync_status`,
      [
        entity,
        saved.id,
        saved.family_group_id || null,
        saved.user_id || null,
        JSON.stringify(saved),
        now,
        saved.deleted_at || null,
        saved.version,
        saved.sync_status,
      ],
    );
  }

  return saved;
}

export async function updateLocalRecord(entity, id, changes) {
  const existing = await getLocalRecord(entity, id);
  if (!existing) throw new Error(`${entity} record is not available locally`);
  const pending = existing.sync_status === 'pending' ? (await getPendingQueue()).find(item => item.entity === entity && item.entity_id === id) : null;
  const record = {
    ...existing,
    ...changes,
    id,
    updated_at: new Date().toISOString(),
    version: Number(existing.version || 1) + 1,
  };
  return saveLocalRecord(entity, record, {
    enqueue: true,
    action: 'update',
    queuePayload: { ...record, __changed_fields: { ...(pending?.payload?.__changed_fields || {}), ...changes } },
  });
}

export async function removeLocalRecord(entity, record, { enqueue = false } = {}) {
  const tombstone = {
    ...record,
    deleted_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    version: Number(record.version || 1) + 1,
    sync_status: enqueue ? 'pending' : 'synced',
  };
  await saveLocalRecord(entity, tombstone, { enqueue, action: 'delete' });
  return tombstone;
}

/**
 * @param {string} entity
 * @param {Array<object>} records
 * @param {{ familyId?: string, userId?: string }|undefined} options
 */
export async function replaceLocalRecords(entity, records, options = {}) {
  const { familyId, userId } = options;
  const current = await listLocalRecords(entity, familyId ? { family_group_id: familyId } : userId ? { user_id: userId } : {});
  const incomingIds = new Set(records.map((record) => record.id));
  for (const record of current) {
    if (!incomingIds.has(record.id) && record.sync_status !== 'pending') {
      await saveLocalRecord(entity, { ...record, deleted_at: new Date().toISOString() });
    }
  }
  for (const record of records) {
    const local = await getLocalRecord(entity, record.id, { includeDeleted: true });
    if (local?.sync_status === 'pending') continue;
    await saveLocalRecord(entity, { ...record, sync_status: 'synced' });
  }
}

/**
 * @param {string} entity
 * @param {object} payload
 * @param {{ familyId?: string, userId?: string, action?: string }|undefined} options
 */
export async function createLocalRecord(entity, payload, options = {}) {
  const { familyId, userId, action = 'create' } = options;
  const now = new Date().toISOString();
  const record = {
    ...payload,
    id: payload.id || randomUUID(),
    family_group_id: payload.family_group_id || familyId || null,
    user_id: payload.user_id || userId || null,
    created_at: payload.created_at || now,
    updated_at: now,
    version: 1,
    sync_status: 'pending',
  };
  return saveLocalRecord(entity, record, { enqueue: true, action });
}

export async function enqueueChange(entity, action, record) {
  const user = await getCachedUser();
  if (!user?.id || !user.family_group_id || (record.family_group_id && record.family_group_id !== user.family_group_id)) throw Error('Family changed. Reopen the record.');
  if (user.family_role === 'viewer' && entity !== 'notification') throw Error('Your family access is read-only.');
  const key = `fampocket_${storageScope()}_sync_queue`;
  const pending = !isNativeDatabase() ? JSON.parse(localStorage.getItem(key) || '[]') : [];
  const queueEntry = {
    id: randomUUID(),
    entity,
    entity_id: record.id,
    action,
    payload: record,
    version: Number(record.version || 1),
    source_device: record.source_device || 'device',
    updated_at: record.updated_at,
    attempts: 0,
    last_error: null,
    status: 'pending',
  };
  const filtered = pending.filter((item) => !(item.entity === entity && item.entity_id === record.id));
  filtered.push(queueEntry);
  if (!isNativeDatabase()) {
    localStorage.setItem(key, JSON.stringify(filtered));
    return;
  }
  const db = await getDatabase();
  await db.executeSet([
    { statement: 'DELETE FROM sync_queue WHERE entity = ? AND entity_id = ?', values: [entity, record.id] },
    { statement: "INSERT INTO sync_queue (entity,entity_id,action,payload,version,source_device,updated_at,status) VALUES (?,?,?,?,?,?,?,'pending')",
      values: [entity, record.id, action, JSON.stringify(record), queueEntry.version, queueEntry.source_device, queueEntry.updated_at] },
  ], true);
}

export async function getPendingQueue() {
  if (!isNativeDatabase()) {
    const current = JSON.parse(localStorage.getItem(`fampocket_${storageScope()}_sync_queue`) || '[]');
    const legacy = JSON.parse(localStorage.getItem(`fampocket_${storageScope()}_db_sync_queue`) || '[]');
    if (legacy.length) {
      const migrated = legacy.map((item) => ({
        ...item,
        payload: typeof item.payload === 'string' ? JSON.parse(item.payload) : item.payload,
      }));
      const merged = [...current, ...migrated];
      localStorage.setItem(`fampocket_${storageScope()}_sync_queue`, JSON.stringify(merged));
      localStorage.removeItem(`fampocket_${storageScope()}_db_sync_queue`);
      return merged;
    }
    return current;
  }
  const db = await getDatabase();
  const result = await db.query("SELECT * FROM sync_queue WHERE status = 'pending' ORDER BY id ASC");
  return (result.values || []).map((item) => ({
    ...item,
    payload: item.payload ? JSON.parse(item.payload) : null,
  }));
}

export async function clearPendingQueueItem(item) {
  if (!isNativeDatabase()) {
    const queue = JSON.parse(localStorage.getItem(`fampocket_${storageScope()}_sync_queue`) || '[]');
    localStorage.setItem(`fampocket_${storageScope()}_sync_queue`, JSON.stringify(queue.filter((entry) => entry.id !== item.id)));
    return;
  }
  const db = await getDatabase();
  await db.run('DELETE FROM sync_queue WHERE id = ?', [item.id]);
}

export async function failPendingQueueItem(item, error) {
  if (!isNativeDatabase()) {
    const queue = JSON.parse(localStorage.getItem(`fampocket_${storageScope()}_sync_queue`) || '[]');
    localStorage.setItem(`fampocket_${storageScope()}_sync_queue`, JSON.stringify(queue.map((entry) => entry.id === item.id
      ? { ...entry, attempts: Number(entry.attempts || 0) + 1, last_error: error?.message || 'Sync failed' }
      : entry)));
    return;
  }
  const db = await getDatabase();
  await db.run(
    "UPDATE sync_queue SET attempts = attempts + 1, last_error = ?, status = 'pending' WHERE id = ?",
    [error?.message || 'Sync failed', item.id],
  );
}
