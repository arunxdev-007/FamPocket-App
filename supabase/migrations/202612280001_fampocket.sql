BEGIN;
CREATE SCHEMA IF NOT EXISTS fampocket;
REVOKE ALL ON SCHEMA fampocket FROM PUBLIC;
SET LOCAL search_path TO fampocket, pg_catalog;
CREATE TABLE IF NOT EXISTS families (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  currency TEXT DEFAULT 'INR',
  currency_symbol TEXT DEFAULT '₹',
  monthly_budget NUMERIC DEFAULT 0,
  bank_balance NUMERIC DEFAULT 0,
  cash_balance NUMERIC DEFAULT 0,
  created_by_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  google_subject TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT,
  full_name TEXT,
  family_group_id TEXT REFERENCES families(id) ON DELETE SET NULL,
  family_role TEXT DEFAULT 'member',
  family_revoked INTEGER DEFAULT 0,
  theme TEXT,
  created_at TEXT NOT NULL
);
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
);
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  family_group_id TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT,
  color TEXT,
  is_default INTEGER DEFAULT 0,
  budget_limit NUMERIC DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  family_group_id TEXT NOT NULL,
  category_id TEXT,
  category_name TEXT,
  amount NUMERIC NOT NULL,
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
);
CREATE TABLE IF NOT EXISTS category_budgets (
  id TEXT PRIMARY KEY,
  family_group_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  category_name TEXT,
  month_key TEXT NOT NULL,
  amount NUMERIC DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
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
);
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
);
CREATE TABLE IF NOT EXISTS activity (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  family_group_id TEXT,
  action TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  family_group_id TEXT NOT NULL,
  name TEXT NOT NULL,
  target_amount NUMERIC NOT NULL,
  saved_amount NUMERIC DEFAULT 0,
  target_date TEXT,
  color TEXT,
  icon TEXT,
  created_by_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS contributions (
  id TEXT PRIMARY KEY,
  family_group_id TEXT NOT NULL,
  goal_id TEXT NOT NULL,
  user_id TEXT,
  amount NUMERIC NOT NULL,
  date TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sync_applied_ops (
  operation_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  family_group_id TEXT NOT NULL,
  entity TEXT NOT NULL,
  applied_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS income (
  id TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL, date TEXT NOT NULL, cents BIGINT NOT NULL CHECK(cents>0), account TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS session_versions (user_id TEXT PRIMARY KEY, version INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS revoked_sessions (id TEXT PRIMARY KEY, expires BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS receipt_owners (path TEXT PRIMARY KEY, family_id TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cloud_accounts (subject TEXT PRIMARY KEY, user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS receipt_files (path TEXT PRIMARY KEY REFERENCES receipt_owners(path) ON DELETE CASCADE, content BYTEA NOT NULL, mime TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_expenses_family_updated ON expenses(family_group_id, updated_at);
CREATE INDEX IF NOT EXISTS expense_month ON expenses(family_group_id, date, category_id);
CREATE INDEX IF NOT EXISTS expense_change ON expenses(family_group_id, updated_at, id);
CREATE INDEX IF NOT EXISTS notification_inbox ON notifications(user_id, read, created_at);
CREATE INDEX IF NOT EXISTS goal_payments ON contributions(family_group_id, goal_id);
CREATE INDEX IF NOT EXISTS income_dates ON income(family_id,date);
CREATE INDEX IF NOT EXISTS membership_family ON family_members(family_group_id);
CREATE INDEX IF NOT EXISTS invite_family ON invitations(family_group_id,email);
REVOKE ALL ON ALL TABLES IN SCHEMA fampocket FROM PUBLIC;
ALTER TABLE families ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE category_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sync_applied_ops ENABLE ROW LEVEL SECURITY;
ALTER TABLE income ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE revoked_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipt_owners ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloud_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipt_files ENABLE ROW LEVEL SECURITY;
COMMIT;
