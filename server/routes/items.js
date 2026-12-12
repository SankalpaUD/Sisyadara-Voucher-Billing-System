const express = require('express');
const db = require('../db/database');
const cfg = require('../config/shopConfig');

const router = express.Router();

function clean(b) {
  const name = String(b.name || '').trim();
  const category = String(b.category || '').trim();
  const price = Number(b.price);
  if (!name) return { error: 'Name required.' };
  if (!category) return { error: 'Category required.' };
  if (!(price >= 0)) return { error: 'Invalid price.' };
  const off = (v) => (v === false || v === 0 ? 0 : 1);
  return {
    v: [name, (b.name_si || '').trim() || null, category, price, off(b.voucher_eligible), off(b.discount_eligible)],
  };
}

router.get('/', (req, res) => {
  const { q, all } = req.query;
  const where = [];
  const args = [];
  if (!all) where.push('active=1');
  if (q) { where.push('(name LIKE ? OR name_si LIKE ?)'); args.push(`%${q}%`, `%${q}%`); }
  res.json(db.prepare(`SELECT * FROM items ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY name LIMIT 5000`).all(...args));
});

router.post('/', (req, res) => {
  const { v, error } = clean(req.body || {});
  if (error) return res.status(400).json({ error });
  const info = db.prepare('INSERT INTO items (name,name_si,category,price,voucher_eligible,discount_eligible) VALUES (?,?,?,?,?,?)').run(...v);
  res.status(201).json(db.prepare('SELECT * FROM items WHERE id=?').get(info.lastInsertRowid));
});

router.put('/:id', (req, res) => {
  const { v, error } = clean(req.body || {});
  if (error) return res.status(400).json({ error });
  const active = req.body.active === false || req.body.active === 0 ? 0 : 1;
  const info = db
    .prepare('UPDATE items SET name=?,name_si=?,category=?,price=?,voucher_eligible=?,discount_eligible=?,active=? WHERE id=?')
    .run(...v, active, req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Item not found.' });
  res.json(db.prepare('SELECT * FROM items WHERE id=?').get(req.params.id));
});

// Bulk permanent delete. Past bills keep their own copy of name/price (bill_items.item_id is set to NULL).
router.post('/delete', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
  if (!ids.length) return res.status(400).json({ error: 'Select at least one item.' });
  const stmt = db.prepare('DELETE FROM items WHERE id=?');
  let n = 0;
  db.transaction(() => ids.forEach((id) => { n += stmt.run(id).changes; }))();
  res.json({ deleted: n });
});

// Permanent delete. Past bills keep their own copy of name/price (bill_items.item_id is set to NULL).
router.delete('/:id', (req, res) => {
  const info = db.prepare('DELETE FROM items WHERE id=?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Item not found.' });
  res.json({ ok: true });
});

module.exports = router;
