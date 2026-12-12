// Catalog import from server/db/products.txt.
//   npm run import-products --prefix server            -> add missing items only
//   npm run import-products --prefix server -- --replace -> backup, DELETE ALL items, then load
const db = require('./database');
const { loadProducts } = require('./seed');

(async () => {
  if (process.argv.includes('--replace')) {
    console.log('Backup saved:', await db.backupTo());
    console.log(`Removed ${db.prepare('DELETE FROM items').run().changes} old items.`);
  }
  const r = loadProducts(db);
  console.log(`Imported ${r.added} items, skipped ${r.skipped} already present.`);
})();
