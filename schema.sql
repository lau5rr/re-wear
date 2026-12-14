PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS players (
 telegram_id TEXT PRIMARY KEY, username TEXT, first_name TEXT NOT NULL DEFAULT 'Player',
 cash INTEGER NOT NULL DEFAULT 2500 CHECK(cash>=0), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS catalog (
 item_id INTEGER PRIMARY KEY, brand TEXT NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL,
 price INTEGER NOT NULL CHECK(price>0), condition INTEGER NOT NULL DEFAULT 100 CHECK(condition BETWEEN 0 AND 100),
 shape TEXT NOT NULL DEFAULT 'tee', color TEXT NOT NULL DEFAULT '#a8a8a8',
 source TEXT NOT NULL DEFAULT 'mall' CHECK(source IN ('mall','thrift','drop'))
);
CREATE TABLE IF NOT EXISTS inventory (
 telegram_id TEXT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
 item_id INTEGER NOT NULL REFERENCES catalog(item_id), acquired_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(telegram_id,item_id)
);
CREATE TABLE IF NOT EXISTS listings (
 id INTEGER PRIMARY KEY AUTOINCREMENT, seller_id TEXT NOT NULL REFERENCES players(telegram_id),
 item_id INTEGER NOT NULL REFERENCES catalog(item_id), asking_price INTEGER NOT NULL CHECK(asking_price>0),
 condition INTEGER NOT NULL DEFAULT 100 CHECK(condition BETWEEN 0 AND 100),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','sold','cancelled')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS wardrobe_items (
 id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id TEXT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
 item_id INTEGER NOT NULL REFERENCES catalog(item_id), condition INTEGER NOT NULL DEFAULT 100 CHECK(condition BETWEEN 0 AND 100),
 status TEXT NOT NULL DEFAULT 'owned' CHECK(status IN ('owned','listed')), acquired_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_wardrobe_owner ON wardrobe_items(owner_id,status);
CREATE TABLE IF NOT EXISTS player_profiles (
 telegram_id TEXT PRIMARY KEY REFERENCES players(telegram_id) ON DELETE CASCADE,
 skin TEXT NOT NULL DEFAULT '#b97852', hair TEXT NOT NULL DEFAULT '#24201e',
 hair_style TEXT NOT NULL DEFAULT 'Short', face_style TEXT NOT NULL DEFAULT 'Calm', equipped TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS player_jobs (
 telegram_id TEXT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
 job_id INTEGER NOT NULL, shifts INTEGER NOT NULL DEFAULT 0, xp INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(telegram_id,job_id)
);
CREATE TABLE IF NOT EXISTS listings_v2 (
 id INTEGER PRIMARY KEY AUTOINCREMENT, seller_id TEXT NOT NULL REFERENCES players(telegram_id),
 item_instance_id INTEGER NOT NULL REFERENCES wardrobe_items(id), asking_price INTEGER NOT NULL CHECK(asking_price>0),
 condition INTEGER NOT NULL CHECK(condition BETWEEN 0 AND 100),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','sold','cancelled')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_listings_v2_active ON listings_v2(status,created_at DESC);
CREATE TABLE IF NOT EXISTS trade_offers (
 id INTEGER PRIMARY KEY AUTOINCREMENT, from_id TEXT NOT NULL REFERENCES players(telegram_id),
 to_id TEXT NOT NULL REFERENCES players(telegram_id), offered_instance_id INTEGER NOT NULL REFERENCES wardrobe_items(id),
 requested_instance_id INTEGER NOT NULL REFERENCES wardrobe_items(id),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','cancelled')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_trade_to ON trade_offers(to_id,status);
INSERT OR IGNORE INTO catalog(item_id,brand,name,category,price,condition,shape,color,source) VALUES
(1,'NIKE','Tech Fleece Hoodie','Верх',1450,92,'hoodie','#858b91','mall'),
(2,'CARHARTT WIP','Single Knee Pant','Низ',2100,100,'pants','#b18a58','mall'),
(3,'NEW BALANCE','990v6 Grey','Обувь',3200,86,'shoe','#9da1a4','mall'),
(4,'STÜSSY','Basic Logo Tee','Верх',850,100,'tee','#dedbd2','mall'),
(5,'THE NORTH FACE','1996 Retro Nuptse Jacket','Верх',2800,75,'jacket','#343b42','thrift'),
(6,'ADIDAS','Samba OG','Обувь',1900,96,'shoe','#eee6d4','mall'),
(7,'LEVI’S','501 Original Jeans','Низ',1600,68,'pants','#536d8d','thrift'),
(8,'RALPH LAUREN','Oxford Shirt','Верх',2300,100,'shirt','#e6e2d9','mall'),
(9,'JORDAN','Flight Heritage Cap','Аксессуар',700,90,'cap','#8b2828','drop'),
(10,'SUPREME','Shoulder Bag','Аксессуар',1750,82,'bag','#9d2929','drop'),
(11,'STONE ISLAND','Cotton Overshirt','Верх',4100,95,'jacket','#777d68','drop'),
(12,'NIKE','Air Max 90','Обувь',1550,60,'shoe','#c8c2b5','thrift'),
(13,'NIKE','Air Force 1 Low','Обувь',2200,100,'shoe','#e8e5dc','mall'),
(14,'JORDAN','Air Jordan 1 Retro High OG','Обувь',5200,96,'shoe','#8b302b','drop'),
(15,'CARHARTT WIP','Detroit Jacket','Верх',3900,82,'jacket','#a56e3f','thrift'),
(16,'STÜSSY','8 Ball Graphic Tee','Верх',1450,94,'tee','#dedbd2','drop'),
(17,'SUPREME','Box Logo Hoodie','Верх',4800,100,'hoodie','#a52b2b','drop'),
(18,'NEW BALANCE','2002R Protection Pack','Обувь',3600,88,'shoe','#85898c','thrift'),
(19,'ADIDAS','Gazelle Indoor','Обувь',2100,97,'shoe','#6f8269','mall'),
(20,'LEVI’S','501 90s Jeans','Низ',1950,72,'pants','#526e91','thrift'),
(21,'THE NORTH FACE','Denali Fleece Jacket','Верх',2600,85,'jacket','#354d55','thrift'),
(22,'RALPH LAUREN','Polo Bear Sweatshirt','Верх',3400,98,'hoodie','#d8d1c2','mall'),
(23,'STONE ISLAND','Compass Badge Sweatshirt','Верх',5900,100,'hoodie','#5d695c','drop'),
(24,'DICKIES','874 Work Pants','Низ',1350,90,'pants','#b39b79','thrift'),
(25,'PATAGONIA','Retro Pile Fleece','Верх',2800,93,'jacket','#c6a37a','thrift'),
(26,'NIKE','ACG Cargo Pants','Низ',2450,91,'pants','#777b68','mall'),
(27,'ADIDAS','Firebird Track Top','Верх',1750,84,'jacket','#263e69','thrift'),
(28,'JORDAN','Jumpman Snapback','Аксессуар',950,100,'cap','#292929','mall'),
(29,'SUPREME','Small Shoulder Bag','Аксессуар',2250,90,'bag','#9d2929','drop'),
(30,'NEW BALANCE','530 Silver','Обувь',1950,86,'shoe','#b8b8b2','mall');
