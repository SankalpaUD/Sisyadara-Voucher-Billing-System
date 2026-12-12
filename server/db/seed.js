const fs = require('fs');
const path = require('path');

// products.txt: "[Group Name]", "[Group Name|no-voucher]", or "[Group Name|no-discount]" switch category;
// other lines are "name|price" or "name|price|0" (0 = not voucher eligible). "#" = comment.
function parseProducts() {
  const rows = [];
  let cat = 'Other';
  let groupVoucher = 1;
  let groupDiscount = 1;
  for (const line of fs.readFileSync(path.join(__dirname, 'products.txt'), 'utf8').split(/\r?\n/)) {
    const l = line.trim();
    if (!l || l.startsWith('#')) continue;
    const m = l.match(/^\[(.+?)(\|(?:no-voucher|no-discount))?\]$/);
    if (m) {
      cat = m[1].trim();
      groupVoucher = m[2] === '|no-voucher' ? 0 : 1;
      groupDiscount = m[2] === '|no-voucher' || m[2] === '|no-discount' ? 0 : 1;
      continue;
    }
    const p = l.split('|');
    const price = Number(p[1]);
    if (!p[0].trim() || !(price >= 0)) throw new Error('Bad line: ' + l);
    const v = p[2] === '0' ? 0 : groupVoucher;
    rows.push({ name: p[0].trim(), price, category: cat, voucher: v, discount: v ? groupDiscount : 0 });
  }
  return rows;
}

// Adds products whose name doesn't exist yet; for existing ones only the category is refreshed
// (prices and eligibility you edited are kept). Returns {added, skipped}.
function loadProducts(db) {
  const find = db.prepare('SELECT id FROM items WHERE lower(name)=lower(?)');
  const upd = db.prepare('UPDATE items SET category=? WHERE id=?');
  const ins = db.prepare('INSERT INTO items (name,category,price,voucher_eligible,discount_eligible) VALUES (?,?,?,?,?)');
  let added = 0;
  let skipped = 0;
  db.transaction(() => {
    for (const r of parseProducts()) {
      const ex = find.get(r.name);
      if (ex) { upd.run(r.category, ex.id); skipped++; continue; }
      ins.run(r.name, r.category, r.price, r.voucher, r.discount);
      added++;
    }
  })();
  return { added, skipped };
}

function seedItems(db) {
  const { c } = db.prepare('SELECT COUNT(*) AS c FROM items').get();
  return c > 0 ? 0 : loadProducts(db).added;
}

module.exports = { seedItems, loadProducts };
