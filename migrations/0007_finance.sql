-- MaiSpa finance: business expenses and supplier records
CREATE TABLE IF NOT EXISTS expense_categories (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL UNIQUE,
 active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS expenses (
 id TEXT PRIMARY KEY,
 category_id TEXT,
 category_name TEXT NOT NULL,
 supplier TEXT DEFAULT '',
 description TEXT NOT NULL,
 amount REAL NOT NULL,
 expense_date TEXT NOT NULL,
 due_date TEXT DEFAULT '',
 paid_date TEXT DEFAULT '',
 payment_method TEXT DEFAULT '',
 status TEXT NOT NULL DEFAULT 'paid',
 recurring TEXT NOT NULL DEFAULT 'none',
 reference TEXT DEFAULT '',
 notes TEXT DEFAULT '',
 created_by TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS expenses_date ON expenses(expense_date);
CREATE INDEX IF NOT EXISTS expenses_category ON expenses(category_id);
CREATE INDEX IF NOT EXISTS expenses_status_due ON expenses(status,due_date);
INSERT OR IGNORE INTO expense_categories(id,name,active) VALUES
 ('rent','Rent',1),('utilities','Utilities',1),('internet','Internet & telephone',1),
 ('wages','Wages & staff',1),('supplies','Treatment supplies',1),('laundry','Laundry',1),
 ('cleaning','Cleaning',1),('insurance','Insurance',1),('marketing','Marketing & advertising',1),
 ('repairs','Repairs & maintenance',1),('software','Software & subscriptions',1),
 ('professional','Professional fees',1),('bank','Bank & payment fees',1),('equipment','Equipment',1),
 ('travel','Travel & transport',1),('other','Other',1);
