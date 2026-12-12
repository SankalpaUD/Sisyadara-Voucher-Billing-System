const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const { seedItems } = require('./seed');

const DATA_DIR = path.join(__dirname, '..', 'data');
const BACKUP_DIR = path.join(__dirname, '..', '..', 'backups');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, 'thushara.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Migration: older databases restricted items.category to 4 fixed values. Rebuild the table
// without that CHECK so categories can be free text (e.g. "Atlas Pens"). Backs up first.
(function migrateFreeCategories() {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='items'").get();
  if (!row || !/CHECK\s*\(\s*category\s+IN/i.test(row.sql)) return;
  db.pragma('wal_checkpoint(TRUNCATE)');
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  fs.copyFileSync(path.join(DATA_DIR, 'thushara.db'), path.join(BACKUP_DIR, `pre-migration-${Date.now()}.db`));
  db.pragma('foreign_keys = OFF'); // so DROP TABLE doesn't null out bill_items.item_id
  db.transaction(() => {
    db.exec(`
      CREATE TABLE items_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        name_si TEXT,
        category TEXT NOT NULL,
        price REAL NOT NULL CHECK (price >= 0),
        voucher_eligible INTEGER NOT NULL DEFAULT 1,
        discount_eligible INTEGER NOT NULL DEFAULT 1,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO items_new SELECT id,name,name_si,category,price,voucher_eligible,discount_eligible,active,created_at FROM items;
      DROP TABLE items;
      ALTER TABLE items_new RENAME TO items;
      CREATE INDEX IF NOT EXISTS idx_items_name ON items(name);
    `);
  })();
  db.pragma('foreign_keys = ON');
})();
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
seedItems(db);

// Safe online backup (works while the server is running).
async function backupTo() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  const dest = path.join(BACKUP_DIR, `thushara-${stamp}.db`);
  await db.backup(dest);
  return dest;
}

module.exports = db;
module.exports.backupTo = backupTo;
