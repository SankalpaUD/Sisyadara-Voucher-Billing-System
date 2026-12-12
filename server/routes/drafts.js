const express = require('express');
const db = require('../db/database');

const router = express.Router();

function unpack(row) {
  if (!row) return null;
  let data = {};
  try { data = JSON.parse(row.payload); } catch { data = {}; }
  return {
    id: row.id,
    customer_name: row.customer_name,
    note: row.note,
    item_count: row.item_count,
    grand_total: row.grand_total,
    updated_at: row.updated_at,
    data,
  };
}

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM drafts ORDER BY updated_at DESC, id DESC').all();
  res.json(rows.map(unpack));
});

router.post('/', (req, res) => {
  const b = req.body || {};
  const data = b.data || {};
  const lines = Array.isArray(data.lines) ? data.lines : [];
  if (!lines.length) return res.status(400).json({ error: 'Draft must have at least one item.' });

  const customer = String(b.customer_name ?? data.customer ?? '').trim() || null;
  const note = String(b.note || '').trim() || null;
  const itemCount = lines.reduce((a, l) => a + (Number(l.qty) || 0), 0);
  const grandTotal = Number(b.grand_total) || 0;
  const payload = JSON.stringify(data);

  if (b.id) {
    const info = db
      .prepare("UPDATE drafts SET customer_name=?, note=?, item_count=?, grand_total=?, payload=?, updated_at=datetime('now') WHERE id=?")
      .run(customer, note, itemCount, grandTotal, payload, b.id);
    if (info.changes) {
      return res.json(unpack(db.prepare('SELECT * FROM drafts WHERE id=?').get(b.id)));
    }
  }

  const info = db
    .prepare('INSERT INTO drafts (customer_name, note, item_count, grand_total, payload) VALUES (?,?,?,?,?)')
    .run(customer, note, itemCount, grandTotal, payload);
  res.status(201).json(unpack(db.prepare('SELECT * FROM drafts WHERE id=?').get(info.lastInsertRowid)));
});

router.post('/delete', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
  if (!ids.length) return res.status(400).json({ error: 'Select at least one draft.' });
  const stmt = db.prepare('DELETE FROM drafts WHERE id=?');
  let n = 0;
  db.transaction(() => ids.forEach((id) => { n += stmt.run(id).changes; }))();
  res.json({ deleted: n });
});

router.delete('/:id', (req, res) => {
  const info = db.prepare('DELETE FROM drafts WHERE id=?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Draft not found.' });
  res.json({ ok: true });
});

module.exports = router;
