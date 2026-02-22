-- ============================================================
--  Calendly Clone — Database Schema
--  Supports: SQLite (default) and MySQL
-- ============================================================

-- ── USERS ────────────────────────────────────────────────────
-- Hosts who own a schedule and accept bookings.
CREATE TABLE IF NOT EXISTS users (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT        NOT NULL,
    email       TEXT        NOT NULL UNIQUE,
    password    TEXT        NOT NULL,                -- bcrypt hash
    slug        TEXT        NOT NULL UNIQUE,          -- e.g. "jane-smith" → /book/jane-smith
    timezone    TEXT        NOT NULL DEFAULT 'UTC',
    created_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ── AVAILABILITY RULES ───────────────────────────────────────
-- Weekly recurring availability set by the host.
-- e.g. "Every Monday 09:00-17:00"
CREATE TABLE IF NOT EXISTS availability_rules (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day_of_week INTEGER     NOT NULL CHECK(day_of_week BETWEEN 0 AND 6), -- 0=Sun … 6=Sat
    start_time  TEXT        NOT NULL,   -- "09:00"
    end_time    TEXT        NOT NULL,   -- "17:00"
    is_active   INTEGER     NOT NULL DEFAULT 1,
    created_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ── BLOCKED DATES ────────────────────────────────────────────
-- Specific dates blocked by the host (vacations, holidays, etc.)
CREATE TABLE IF NOT EXISTS blocked_dates (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_date TEXT       NOT NULL,   -- "YYYY-MM-DD"
    reason      TEXT,
    UNIQUE(user_id, blocked_date)
);

-- ── BOOKINGS ─────────────────────────────────────────────────
-- One row per confirmed appointment.
-- The UNIQUE constraint on (host_id, slot_start) is the
-- critical guard against double-booking.
CREATE TABLE IF NOT EXISTS bookings (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    host_id         INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    guest_name      TEXT        NOT NULL,
    guest_email     TEXT        NOT NULL,
    guest_notes     TEXT,
    slot_start      DATETIME    NOT NULL,   -- UTC ISO-8601: "2024-03-15 09:00:00"
    slot_end        DATETIME    NOT NULL,
    duration_mins   INTEGER     NOT NULL DEFAULT 30,
    status          TEXT        NOT NULL DEFAULT 'confirmed'
                    CHECK(status IN ('confirmed','cancelled','no_show')),
    cancel_token    TEXT        UNIQUE,     -- random token for self-cancellation link
    created_at      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- ▶ THE KEY CONSTRAINT: one slot can only ever be booked once per host
    UNIQUE(host_id, slot_start)
);

-- ── INDEXES ──────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_bookings_host_slot  ON bookings(host_id, slot_start);
CREATE INDEX IF NOT EXISTS idx_bookings_guest      ON bookings(guest_email);
CREATE INDEX IF NOT EXISTS idx_availability_user   ON availability_rules(user_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_blocked_user_date   ON blocked_dates(user_id, blocked_date);

-- ── SEED — Default admin user ─────────────────────────────────
-- Password: "password" (bcrypt hash)
INSERT OR IGNORE INTO users (name, email, password, slug, timezone) VALUES
(
    'Demo Host',
    'admin@demo.com',
    '$2y$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
    'demo-host',
    'America/New_York'
);

-- Default weekly availability: Mon–Fri 09:00–17:00
INSERT OR IGNORE INTO availability_rules (user_id, day_of_week, start_time, end_time)
SELECT id, 1, '09:00', '17:00' FROM users WHERE slug = 'demo-host';
INSERT OR IGNORE INTO availability_rules (user_id, day_of_week, start_time, end_time)
SELECT id, 2, '09:00', '17:00' FROM users WHERE slug = 'demo-host';
INSERT OR IGNORE INTO availability_rules (user_id, day_of_week, start_time, end_time)
SELECT id, 3, '09:00', '17:00' FROM users WHERE slug = 'demo-host';
INSERT OR IGNORE INTO availability_rules (user_id, day_of_week, start_time, end_time)
SELECT id, 4, '09:00', '17:00' FROM users WHERE slug = 'demo-host';
INSERT OR IGNORE INTO availability_rules (user_id, day_of_week, start_time, end_time)
SELECT id, 5, '09:00', '17:00' FROM users WHERE slug = 'demo-host';
