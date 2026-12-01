CREATE TABLE IF NOT EXISTS analytics_daily (
  day TEXT NOT NULL,
  page TEXT NOT NULL,
  source TEXT NOT NULL,
  device TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day,page,source,device)
);
CREATE TABLE IF NOT EXISTS analytics_visitors (
  day TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  PRIMARY KEY(day,visitor_hash)
);
CREATE INDEX IF NOT EXISTS analytics_daily_day ON analytics_daily(day);
CREATE INDEX IF NOT EXISTS analytics_visitors_day ON analytics_visitors(day);
CREATE TABLE IF NOT EXISTS seo_settings (
  page_key TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  canonical TEXT NOT NULL DEFAULT '',
  og_title TEXT NOT NULL DEFAULT '',
  og_description TEXT NOT NULL DEFAULT '',
  og_image TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
