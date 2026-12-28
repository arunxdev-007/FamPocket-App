import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.env.DATA_DIR || 'data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(path.join(dataDir, 'fampocket.sqlite'));

db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT,
  password_hash TEXT NOT NULL,
  display_name TEXT,
  full_name TEXT,
  family_group_id TEXT REFERENCES families(id) ON DELETE SET NULL,
  family_role TEXT DEFAULT 'member',
  family_revoked INTEGER DEFAULT 0,
  theme TEXT,
  created_at TEXT NOT NULL
)`);
const googleColumn = db.prepare('PRAGMA table_info(users)').all().find((column) => column.name === 'google_subject');
if (!googleColumn) db.exec('ALTER TABLE users ADD COLUMN google_subject TEXT');

db.exec(`
CREATE TABLE IF NOT EXISTS families (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  currency TEXT DEFAULT 'INR',
  currency_symbol TEXT DEFAULT '₹',
  monthly_budget REAL DEFAULT 0,
  bank_balance REAL DEFAULT 0,
  cash_balance REAL DEFAULT 0,
  created_by_id TEXT NOT NULL,
  created_at TEXT NOT NULL
)`);

db.exec(`
CREATE TABLE IF NOT EXISTS family_members (
  id TEXT PRIMARY KEY,
  family_group_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT,
  user_email TEXT,
  role TEXT DEFAULT 'member',
  notif_inapp INTEGER DEFAULT 1,
  notif_email INTEGER DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE(family_group_id, user_id),
  UNIQUE(user_id),
  FOREIGN KEY (family_group_id) REFERENCES families(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
)`);

const userFamilyForeignKey = db.prepare('PRAGMA foreign_key_list(users)').all()
  .some((key) => key.table === 'families' && key.from === 'family_group_id');
const memberForeignKeys = db.prepare('PRAGMA foreign_key_list(family_members)').all();
const memberUserUnique = db.prepare('PRAGMA index_list(family_members)').all().some((index) => {
  if (!index.unique) return false;
  const quotedName = `"${index.name.replace(/"/g, '""')}"`;
  const columns = db.prepare(`PRAGMA index_info(${quotedName})`).all().map((column) => column.name);
  return columns.length === 1 && columns[0] === 'user_id';
});

if (!userFamilyForeignKey || memberForeignKeys.length !== 2 || !memberUserUnique) {
  const invalidReferences = [
    db.prepare('SELECT COUNT(*) AS count FROM users u LEFT JOIN families f ON f.id = u.family_group_id WHERE u.family_group_id IS NOT NULL AND f.id IS NULL').get().count,
    db.prepare('SELECT COUNT(*) AS count FROM family_members m LEFT JOIN families f ON f.id = m.family_group_id WHERE f.id IS NULL').get().count,
    db.prepare('SELECT COUNT(*) AS count FROM family_members m LEFT JOIN users u ON u.id = m.user_id WHERE u.id IS NULL').get().count,
    db.prepare('SELECT COUNT(*) AS count FROM (SELECT user_id FROM family_members GROUP BY user_id HAVING COUNT(*) > 1)').get().count,
  ];
  if (invalidReferences.some((count) => count > 0)) {
    throw new Error('Cannot add family membership constraints while invalid family references exist');
  }

  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(`
      CREATE TABLE users_new (
        id TEXT PRIMARY KEY,
        email TEXT,
        password_hash TEXT NOT NULL,
        display_name TEXT,
        full_name TEXT,
        family_group_id TEXT REFERENCES families(id) ON DELETE SET NULL,
        family_role TEXT DEFAULT 'member',
        family_revoked INTEGER DEFAULT 0,
        theme TEXT,
        created_at TEXT NOT NULL,
        google_subject TEXT
      );
      INSERT INTO users_new (id, email, password_hash, display_name, full_name, family_group_id, family_role, family_revoked, theme, created_at, google_subject)
        SELECT id, email, password_hash, display_name, full_name, family_group_id, family_role, family_revoked, theme, created_at, google_subject FROM users;

      CREATE TABLE family_members_new (
        id TEXT PRIMARY KEY,
        family_group_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_name TEXT,
        user_email TEXT,
        role TEXT DEFAULT 'member',
        notif_inapp INTEGER DEFAULT 1,
        notif_email INTEGER DEFAULT 1,
        created_at TEXT NOT NULL,
        UNIQUE(family_group_id, user_id),
        UNIQUE(user_id),
        FOREIGN KEY (family_group_id) REFERENCES families(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      INSERT INTO family_members_new (id, family_group_id, user_id, user_name, user_email, role, notif_inapp, notif_email, created_at)
        SELECT id, family_group_id, user_id, user_name, user_email, role, notif_inapp, notif_email, created_at FROM family_members;

      DROP TABLE family_members;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
      ALTER TABLE family_members_new RENAME TO family_members;
    `);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    db.exec('PRAGMA foreign_keys = ON');
    throw error;
  }
  db.exec('PRAGMA foreign_keys = ON');
  if (db.prepare('PRAGMA foreign_key_check').all().length) {
    throw new Error('Family membership migration produced invalid foreign-key references');
  }
}

db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email)');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_subject ON users(google_subject)');

db.exec(`
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  family_group_id TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT,
  color TEXT,
  is_default INTEGER DEFAULT 0,
  budget_limit REAL DEFAULT 0,
  created_at TEXT NOT NULL
)`);

db.exec(`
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
  source_device TEXT
)`);

const expenseColumns = db.prepare('PRAGMA table_info(expenses)').all();
if (!expenseColumns.some((column) => column.name === 'deleted_at')) {
  db.exec('ALTER TABLE expenses ADD COLUMN deleted_at TEXT');
}
if (!expenseColumns.some((column) => column.name === 'version')) {
  db.exec('ALTER TABLE expenses ADD COLUMN version INTEGER NOT NULL DEFAULT 1');
}
if (!expenseColumns.some((column) => column.name === 'source_device')) {
  db.exec('ALTER TABLE expenses ADD COLUMN source_device TEXT');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_expenses_family_updated ON expenses(family_group_id, updated_at)');

db.exec(`
CREATE TABLE IF NOT EXISTS category_budgets (
  id TEXT PRIMARY KEY,
  family_group_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  category_name TEXT,
  month_key TEXT NOT NULL,
  amount REAL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`);

db.exec(`
CREATE TABLE IF NOT EXISTS invitations (
  id TEXT PRIMARY KEY,
  family_group_id TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  email TEXT,
  role TEXT DEFAULT 'member',
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_by_id TEXT NOT NULL,
  created_at TEXT NOT NULL
)`);

db.exec(`
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  family_group_id TEXT,
  user_id TEXT NOT NULL,
  type TEXT DEFAULT 'system',
  title TEXT NOT NULL,
  body TEXT,
  related_id TEXT,
  read INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
)`);

db.exec(`
CREATE TABLE IF NOT EXISTS activity (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  family_group_id TEXT,
  action TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL
)`);

db.exec(`
CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  family_group_id TEXT NOT NULL,
  name TEXT NOT NULL,
  target_amount REAL NOT NULL,
  saved_amount REAL DEFAULT 0,
  target_date TEXT,
  color TEXT,
  icon TEXT,
  created_by_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`);

db.exec(`
CREATE TABLE IF NOT EXISTS contributions (
  id TEXT PRIMARY KEY,
  family_group_id TEXT NOT NULL,
  goal_id TEXT NOT NULL,
  user_id TEXT,
  amount REAL NOT NULL,
  date TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
)`);

db.exec(`
CREATE TABLE IF NOT EXISTS sync_applied_ops (
  operation_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  family_group_id TEXT NOT NULL,
  entity TEXT NOT NULL,
  applied_at TEXT NOT NULL
)`);

db.exec(`
CREATE INDEX IF NOT EXISTS expense_month ON expenses(family_group_id, date, category_id);
CREATE INDEX IF NOT EXISTS expense_change ON expenses(family_group_id, updated_at, id);
CREATE INDEX IF NOT EXISTS notification_inbox ON notifications(user_id, read, created_at);
CREATE INDEX IF NOT EXISTS goal_payments ON contributions(family_group_id, goal_id);
CREATE TABLE IF NOT EXISTS income (
  id TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL, date TEXT NOT NULL, cents INTEGER NOT NULL CHECK(cents>0), account TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS income_dates ON income(family_id,date);
CREATE TABLE IF NOT EXISTS session_versions (user_id TEXT PRIMARY KEY, version INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS revoked_sessions (id TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS receipt_owners (path TEXT PRIMARY KEY, family_id TEXT NOT NULL);
`);

export default db;
