-- ============================================================
-- DormLedger database tables (SQLite)
-- REQUIREMENT: Back-end data storage handled by the server
-- This file runs every time the server starts. "IF NOT EXISTS"
-- means existing data is never erased.
-- ============================================================

-- One table for BOTH landlords and students. The "role" column tells them apart.
CREATE TABLE IF NOT EXISTS users (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  role              TEXT NOT NULL CHECK (role IN ('student', 'landlord')),
  full_name         TEXT NOT NULL,
  email             TEXT NOT NULL UNIQUE,
  password_hash     TEXT NOT NULL,            -- password is NEVER stored as plain text
  dorm_name         TEXT,                     -- landlords only
  landlord_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,  -- students only
  room_number       TEXT,                     -- students only
  monthly_allowance REAL NOT NULL DEFAULT 0,  -- students only
  moved_out         INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Contact details a landlord shows to their students
CREATE TABLE IF NOT EXISTS landlord_contacts (
  landlord_id        INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  dorm_location      TEXT NOT NULL DEFAULT '',
  phone              TEXT NOT NULL DEFAULT '',
  gcash              TEXT NOT NULL DEFAULT '',
  facebook           TEXT NOT NULL DEFAULT '',
  office_location    TEXT NOT NULL DEFAULT '',
  consultation_hours TEXT NOT NULL DEFAULT ''
);

-- Daily expenses a student logs
CREATE TABLE IF NOT EXISTS expenses (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  amount       REAL NOT NULL CHECK (amount > 0),
  category     TEXT NOT NULL,
  expense_date TEXT NOT NULL            -- format: YYYY-MM-DD
);

-- Budget target per category (for "Target vs Actual" chart)
CREATE TABLE IF NOT EXISTS budget_targets (
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category   TEXT NOT NULL,
  amount     REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (student_id, category)
);

-- Rent + utilities bills created by the landlord for a student
CREATE TABLE IF NOT EXISTS bills (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  landlord_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rent        REAL NOT NULL DEFAULT 0,
  utilities   REAL NOT NULL DEFAULT 0,
  bill_type   TEXT,
  due_date    TEXT NOT NULL,
  paid        INTEGER NOT NULL DEFAULT 0,
  paid_at     TEXT
);

-- Notices posted by the landlord
CREATE TABLE IF NOT EXISTS announcements (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  landlord_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  tag         TEXT NOT NULL,
  content     TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Student feedback about the dorm (with 6 categories and anonymous option)
CREATE TABLE IF NOT EXISTS feedback (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  landlord_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  category    TEXT NOT NULL,
  message     TEXT NOT NULL,
  anonymous   INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);


-- Payments a student puts on their own Calendar (rent, electricity, water, internet...)
CREATE TABLE IF NOT EXISTS payment_schedules (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  amount     REAL NOT NULL CHECK (amount > 0),
  due_date   TEXT NOT NULL,              -- format: YYYY-MM-DD
  paid       INTEGER NOT NULL DEFAULT 0,
  paid_at    TEXT
);

-- One-time password reset links (we store only a hash of the token, never the token itself)
CREATE TABLE IF NOT EXISTS password_resets (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used       INTEGER NOT NULL DEFAULT 0
);