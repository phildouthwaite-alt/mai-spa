-- Country and city analytics contain daily aggregates only. The short-lived
-- deduplication table has no location, raw IP or personal contact details.
CREATE TABLE IF NOT EXISTS analytics_geo_daily (
  day TEXT NOT NULL,
  country TEXT NOT NULL,
  city TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  visitors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day,country,city)
);
CREATE TABLE IF NOT EXISTS analytics_geo_seen (
  day TEXT NOT NULL,
  daily_token TEXT NOT NULL,
  PRIMARY KEY(day,daily_token)
);
