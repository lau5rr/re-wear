PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS players (
  telegram_id TEXT PRIMARY KEY,
  username TEXT,
  first_name TEXT NOT NULL DEFAULT 'Player',
  cash INTEGER NOT NULL DEFAULT 2500 CHECK (cash >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS catalog (
  item_id INTEGER PRIMARY KEY,
  brand TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price > 0),
  condition INTEGER NOT NULL DEFAULT 100 CHECK (condition BETWEEN 0 AND 100)
);

CREATE TABLE IF NOT EXISTS inventory (
  telegram_id TEXT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES catalog(item_id),
  acquired_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (telegram_id, item_id)
);

CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seller_id TEXT NOT NULL REFERENCES players(telegram_id),
  item_id INTEGER NOT NULL REFERENCES catalog(item_id),
  asking_price INTEGER NOT NULL CHECK (asking_price > 0),
  condition INTEGER NOT NULL DEFAULT 100 CHECK (condition BETWEEN 0 AND 100),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','sold','cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_listings_active ON listings(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_owner ON inventory(telegram_id);

INSERT OR IGNORE INTO catalog (item_id, brand, name, category, price, condition) VALUES
(1,'NIKE','Tech Fleece Hoodie','Верх',1450,92),
(2,'CARHARTT WIP','Single Knee Pant','Низ',2100,100),
(3,'NEW BALANCE','990v6 Grey','Обувь',3200,86),
(4,'STÜSSY','Basic Logo Tee','Верх',850,100),
(5,'THE NORTH FACE','1996 Retro Nuptse Jacket','Верх',2800,75),
(6,'ADIDAS','Samba OG','Обувь',1900,96),
(7,'LEVI’S','501 Original Jeans','Низ',1600,68),
(8,'RALPH LAUREN','Oxford Shirt','Верх',2300,100),
(9,'JORDAN','Flight Heritage Cap','Аксессуар',700,90),
(10,'SUPREME','Shoulder Bag','Аксессуар',1750,82),
(11,'STONE ISLAND','Cotton Overshirt','Верх',4100,95),
(12,'NIKE','Air Max 90','Обувь',1550,60);