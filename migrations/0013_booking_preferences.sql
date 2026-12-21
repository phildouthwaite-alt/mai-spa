CREATE TABLE IF NOT EXISTS booking_preferences (
 booking_id TEXT PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
 preferred_therapist TEXT NOT NULL DEFAULT '' CHECK(length(preferred_therapist)<=80)
);
