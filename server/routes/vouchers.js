const express = require('express');
const db = require('../db/database');

const router = express.Router();
const LOCAL_DAY = "date(b.created_at,'+5 hours','+30 minutes')";

function filters(q) {
  const where = ["b.status='ACTIVE'", 'b.voucher_amount > 0'];
  const args = [];
  if (q.status === 'PENDING' || q.status === 'RECEIVED') { where.push('b.voucher_status=?'); args.push(q.status); }
  if (q.from) { where.push(`${LOCAL_DAY}>=?`); args.push(q.from); }
  if (q.to) { where.push(`${LOCAL_DAY}<=?`); args.push(q.to); }
  if (q.q) {
    where.push('(b.bill_number LIKE ? OR b.customer_name LIKE ? OR b.voucher_ref LIKE ?)');
    args.push(`%${q.q}%`, `%${q.q}%`, `%${q.q}%`);
  }
  return { sql: 'WHERE ' + where.join(' AND '), args };
}

function list(q) {
  const f = filters(q);
  return db
    .prepare(`SELECT b.* FROM bills b ${f.sql} ORDER BY b.id DESC LIMIT 2000`)
    .all(...f.args);
}

router.get('/summary', (req, res) => {
  const row = (s) =>
    db
      .prepare(
        `SELECT COUNT(*) AS count, COALESCE(SUM(voucher_amount),0) AS amount FROM bills
         WHERE status='ACTIVE' AND voucher_status=?`
      )
      .get(s);
  const oldest = db
    .prepare(
      `SELECT MIN(date(created_at,'+5 hours','+30 minutes')) AS d FROM bills WHERE status='ACTIVE' AND voucher_status='PENDING'`
    )
    .get().d;
  res.json({ pending: row('PENDING'), received: row('RECEIVED'), oldest_pending_date: oldest });
});

router.get('/', (req, res) => res.json(list(req.query)));

router.post('/settle', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
  if (!ids.length) return res.status(400).json({ error: 'Select at least one bill.' });
  const ref = String(req.body.settlement_ref || '').trim() || null;
  const date = String(req.body.settled_date || '').trim() || null;
  const stmt = db.prepare(
    `UPDATE bills SET voucher_status='RECEIVED', settled_at=COALESCE(?, date('now','+5 hours','+30 minutes')), settlement_ref=?
     WHERE id=? AND status='ACTIVE' AND voucher_status='PENDING' AND voucher_amount>0`
  );
  let n = 0;
  db.transaction(() => ids.forEach((id) => { n += stmt.run(date, ref, id).changes; }))();
  res.json({ settled: n });
});

router.post('/unsettle', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
  const stmt = db.prepare(
    "UPDATE bills SET voucher_status='PENDING', settled_at=NULL, settlement_ref=NULL WHERE id=? AND voucher_status='RECEIVED'"
  );
  let n = 0;
  db.transaction(() => ids.forEach((id) => { n += stmt.run(id).changes; }))();
  res.json({ reverted: n });
});

router.post('/delete', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
  if (!ids.length) return res.status(400).json({ error: 'Select at least one voucher.' });
  const stmt = db.prepare('DELETE FROM bills WHERE id=? AND voucher_amount > 0');
  let n = 0;
  db.transaction(() => ids.forEach((id) => { n += stmt.run(id).changes; }))();
  res.json({ deleted: n });
});

router.delete('/:id', (req, res) => {
  const info = db.prepare('DELETE FROM bills WHERE id=? AND voucher_amount > 0').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Voucher bill not found.' });
  res.json({ ok: true });
});

router.get('/export.csv', (req, res) => {
  const esc = (v) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@]/.test(s) && Number.isNaN(Number(s))) s = "'" + s; // CSV injection guard
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ['Bill No', 'Date (SL)', 'Customer', 'Voucher Ref', 'Grand Total', 'Voucher Amount', 'Cash Paid', 'Status', 'Settled Date', 'Settlement Ref'];
  const rows = list(req.query).map((b) => {
    const local = new Date(b.created_at.replace(' ', 'T') + 'Z');
    const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(local);
    return [b.bill_number, d, b.customer_name, b.voucher_ref, b.grand_total.toFixed(2), b.voucher_amount.toFixed(2), b.cash_paid.toFixed(2), b.voucher_status, b.settled_at, b.settlement_ref]
      .map(esc).join(',');
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="shishyadhara-${req.query.status || 'ALL'}.csv"`);
  res.send('\uFEFF' + [head.join(','), ...rows].join('\r\n'));
});

module.exports = router;
