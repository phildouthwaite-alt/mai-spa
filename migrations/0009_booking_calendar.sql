-- Store the Microsoft Outlook calendar event associated with a booking
ALTER TABLE bookings ADD COLUMN calendar_event_id TEXT;
CREATE INDEX IF NOT EXISTS bookings_calendar_event ON bookings(calendar_event_id);
