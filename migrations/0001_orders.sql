CREATE TABLE users (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  notify INTEGER NOT NULL DEFAULT 1 CHECK(notify IN (0,1))
);
CREATE TABLE orders (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL, description TEXT NOT NULL, contact_name TEXT, contact_handle TEXT,
  price INTEGER CHECK(price >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','working','review','revisions','finished','cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX orders_owner ON orders(user_id,created_at DESC,id DESC);
CREATE TABLE order_files (
  id INTEGER PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id),
  role TEXT NOT NULL CHECK(role IN ('reference','preview')), kind TEXT NOT NULL CHECK(kind IN ('document','photo')),
  telegram_file TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(order_id,role,telegram_file)
);
CREATE TABLE order_history (
  id INTEGER PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), event_key TEXT NOT NULL,
  old_status TEXT, new_status TEXT, comment TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(order_id,event_key)
);
CREATE TABLE notifications (
  id INTEGER PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  event_id INTEGER NOT NULL UNIQUE REFERENCES order_history(id), message TEXT NOT NULL, read_at TEXT
);
CREATE INDEX notifications_owner ON notifications(user_id,id DESC);
