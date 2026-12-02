-- Public booking request rate limit (hashed client IP; expires after one hour)
CREATE TABLE IF NOT EXISTS public_booking_limits (
 ip_hash TEXT PRIMARY KEY,
 request_count INTEGER NOT NULL DEFAULT 0,
 window_start INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS public_booking_limits_window ON public_booking_limits(window_start);
