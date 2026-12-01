-- MaiSpa operational system
CREATE TABLE IF NOT EXISTS customers (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT DEFAULT '', notes TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS customers_phone_unique ON customers(phone);
CREATE TABLE IF NOT EXISTS treatments (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT DEFAULT '', price REAL NOT NULL DEFAULT 0, duration INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS bookings (
 id TEXT PRIMARY KEY, customer_id TEXT, customer_name TEXT NOT NULL, customer_phone TEXT NOT NULL, treatment_id TEXT, treatment_name TEXT NOT NULL, therapist TEXT DEFAULT '', start_at TEXT NOT NULL, duration INTEGER NOT NULL DEFAULT 0, price REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', notes TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS bookings_start ON bookings(start_at);
CREATE INDEX IF NOT EXISTS bookings_customer ON bookings(customer_id);
CREATE TABLE IF NOT EXISTS transactions (
 id TEXT PRIMARY KEY, customer_id TEXT, customer_name TEXT DEFAULT 'Walk-in', items_json TEXT NOT NULL DEFAULT '[]', subtotal REAL NOT NULL DEFAULT 0, discount REAL NOT NULL DEFAULT 0, tip REAL NOT NULL DEFAULT 0, total REAL NOT NULL DEFAULT 0, method TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'recorded', terminal_reference TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS transactions_created ON transactions(created_at);
CREATE TABLE IF NOT EXISTS treatment_history (
 id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, booking_id TEXT, treatment_name TEXT NOT NULL, therapist TEXT DEFAULT '', date TEXT NOT NULL, duration INTEGER DEFAULT 0, price REAL DEFAULT 0, notes TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS history_customer ON treatment_history(customer_id,date);
