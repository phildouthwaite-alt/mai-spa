-- MaiSpa voucher configuration and issued gift vouchers
CREATE TABLE IF NOT EXISTS voucher_settings (
 id INTEGER PRIMARY KEY CHECK(id=1),
 amount REAL NOT NULL DEFAULT 50,
 description TEXT NOT NULL DEFAULT 'Thai Massage & Therapy',
 active INTEGER NOT NULL DEFAULT 1,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO voucher_settings(id,amount,description,active) VALUES(1,50,'Thai Massage & Therapy',1);
CREATE TABLE IF NOT EXISTS gift_vouchers (
 id TEXT PRIMARY KEY,
 code TEXT NOT NULL UNIQUE,
 amount REAL NOT NULL,
 purchaser_name TEXT DEFAULT '',
 purchaser_phone TEXT DEFAULT '',
 recipient_name TEXT DEFAULT '',
 message TEXT DEFAULT '',
 status TEXT NOT NULL DEFAULT 'active',
 issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 redeemed_at TEXT DEFAULT '',
 redeemed_by TEXT DEFAULT '',
 transaction_id TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS gift_vouchers_status ON gift_vouchers(status);