-- 30-minute provisional holds for public appointment requests
ALTER TABLE bookings ADD COLUMN hold_expires_at TEXT;
CREATE INDEX IF NOT EXISTS bookings_hold_expires ON bookings(hold_expires_at);
