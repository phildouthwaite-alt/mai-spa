CREATE TABLE IF NOT EXISTS staff_shifts (
 id TEXT PRIMARY KEY, staff_name TEXT NOT NULL, shift_date TEXT NOT NULL,
 start_time TEXT NOT NULL, end_time TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS staff_shifts_date ON staff_shifts(shift_date);
