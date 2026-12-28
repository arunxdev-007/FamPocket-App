import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';

import { storageScope } from './sessionStore';

const connections = new Map();
const sqliteConnection = new SQLiteConnection(CapacitorSQLite);
function isNative() { return Capacitor.isNativePlatform(); }

export async function getDatabase() {
  const name = 'fp_' + storageScope();
  if (!connections.has(name)) {
    connections.set(name, openDatabase(name).catch(error => {
      connections.delete(name);
      throw error;
    }));
  }
  return connections.get(name);
}

async function openDatabase(name) {
  await sqliteConnection.checkConnectionsConsistency();
  const connection = (await sqliteConnection.isConnection(name, false)).result
    ? await sqliteConnection.retrieveConnection(name, false)
    : await sqliteConnection.createConnection(name, false, 'no-encryption', 1, false);
  if (!(await connection.isDBOpen()).result) await connection.open();
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      family_group_id TEXT NOT NULL,
      category_id TEXT,
      category_name TEXT,
      amount REAL NOT NULL,
      note TEXT,
      date TEXT NOT NULL,
      payment_method TEXT DEFAULT 'upi',
      receipt_url TEXT,
      is_recurring INTEGER DEFAULT 0,
      created_by_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      source_device TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced'
    );
    CREATE TABLE IF NOT EXISTS sync_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT NOT NULL,
      payload TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      source_device TEXT,
      updated_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      status TEXT NOT NULL DEFAULT 'pending'
    );
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT
    );
    CREATE TABLE IF NOT EXISTS offline_records (
      entity TEXT NOT NULL,
      id TEXT NOT NULL,
      family_group_id TEXT,
      user_id TEXT,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      sync_status TEXT NOT NULL DEFAULT 'synced',
      PRIMARY KEY (entity, id)
    );
    CREATE INDEX IF NOT EXISTS idx_offline_records_family ON offline_records(entity, family_group_id);
    CREATE INDEX IF NOT EXISTS idx_offline_records_user ON offline_records(entity, user_id);
  `);
  return connection;
}

export function isNativeDatabase() {
  return isNative();
}

// Older queues did not record the account that authorized every change.
// Never bind them to whoever happens to be signed in after an upgrade.
let legacyCheck;
export async function legacyPending() {
  if (!isNative()) return ['fampocket_sync_queue','fampocket_db_sync_queue'].some(key => JSON.parse(localStorage.getItem(key) || '[]').length);
  if (!legacyCheck) legacyCheck = inspectLegacyQueue();
  return legacyCheck;
}
async function inspectLegacyQueue() {
  if (!(await sqliteConnection.isDatabase('fampocket')).result) return false;
  const old = await sqliteConnection.createConnection('fampocket', false, 'no-encryption', 1, true);
  try {
    await old.open();
    const result = await old.query("SELECT 1 FROM sync_queue WHERE status='pending' LIMIT 1");
    return Boolean(result.values?.length);
  } finally { await sqliteConnection.closeConnection('fampocket', true); }
}
