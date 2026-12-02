-- Shared editable website content and contact configuration
CREATE TABLE IF NOT EXISTS site_content (
 content_key TEXT PRIMARY KEY,
 content_json TEXT NOT NULL DEFAULT '{}',
 updated_by TEXT,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
