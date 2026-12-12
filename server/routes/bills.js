const express = require('express');
const db = require('../db/database');
const cfg = require('../config/shopConfig');
const { nextBillNumber } = require('../utils/billNumber');

const router = express.Router();
const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const LOCAL_DAY = "date(b.created_at,'+5 hours','+30 minutes')";

function fail(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function loadBill(id) {
  const bill = db.prepare('SELECT * FROM bills WHERE id=?').get(id);
  if (!bill) return null;
  bill.items = db.prepare('SELECT * FROM bill_items WHERE bill_id=? ORDER BY id').all(id);
  return bill;
}

function localToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date());
}

function validateBillPayload(body) {
  const itemEligible = db.prepare('SELECT voucher_eligible FROM items WHERE id=?');
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (!rawItems.length) throw fail(400, 'Bill has no items.');
  const pct = Math.min(100, Math.max(0, Number(body.discount_percent ?? 0)));

  let subtotal = 0;
  let discountTotal = 0;
  const lines = rawItems.map((it, i) => {
    const name = String(it.name || '').trim();
    const qty = Number(it.qty);
    const price = Number(it.unit_price);
    if (!name) throw fail(400, `Item ${i + 1}: name required.`);
    if (!String(it.category || '').trim()) throw fail(400, `Item "${name}": category required.`);
    if (!(qty > 0)) throw fail(400, `Item "${name}": quantity must be > 0.`);
    if (!(price >= 0)) throw fail(400, `Item "${name}": invalid price.`);
    const gross = r2(qty * price);
    const rawReduce = Number(it.unit_reduce || 0);
    if (rawReduce < 0) throw fail(400, `Item "${name}": price reduction cannot be negative.`);
    if (rawReduce > price + 0.001) throw fail(400, `Item "${name}": price reduction exceeds unit price.`);
    const uRed = r2(Math.min(price, Math.max(0, rawReduce)));
    let applied = 0;
    let disc = 0;
    if (uRed > 0) {
      disc = r2(uRed * qty);
    } else if (it.discount_applied) {
      applied = 1;
      disc = r2((gross * pct) / 100);
    }
    subtotal += gross;
    discountTotal += disc;
    const dbItem = it.item_id ? itemEligible.get(it.item_id) : null;
    const voucherOk = dbItem ? !!dbItem.voucher_eligible : !!it.voucher_eligible;
    const discountOk = it.discount_eligible === undefined ? voucherOk : !!it.discount_eligible;
    return { item_id: dbItem ? it.item_id : null, voucherOk, discountOk, name, category: it.category, qty, price, applied, disc, total: r2(gross - disc) };
  });
  subtotal = r2(subtotal);
  discountTotal = r2(discountTotal);
  const grand = r2(subtotal - discountTotal);

  const voucher = r2(Number(body.voucher_amount || 0));
  if (voucher < 0) throw fail(400, 'Invalid voucher amount.');
  if (voucher > 0) {
    const bad = lines.find((l) => !l.voucherOk);
    if (bad) throw fail(400, `"${bad.name}" is not voucher-eligible. Remove it or pay by cash only.`);
    const balance = body.voucher_balance != null && body.voucher_balance !== '' ? Number(body.voucher_balance) : cfg.voucherLimit;
    const cap = Math.min(balance, cfg.voucherLimit);
    if (voucher > cap + 0.001) throw fail(400, `Voucher amount exceeds available balance (Rs. ${cap}).`);
    if (voucher > grand + 0.001) throw fail(400, 'Voucher amount exceeds bill total.');
  }
  const cash = r2(grand - voucher);
  const method = voucher === 0 ? 'CASH' : cash === 0 ? 'VOUCHER' : 'SPLIT';
  const tendered = cash > 0 ? r2(Number(body.cash_tendered || cash)) : 0;
  if (tendered < cash) throw fail(400, 'Cash tendered is less than cash due.');
  const change = r2(tendered - cash);

  return {
    customer_name: (body.customer_name || '').trim() || null,
    voucher_ref: (body.voucher_ref || '').trim() || null,
    subtotal,
    pct,
    discountTotal,
    grand,
    method,
    voucher,
    cash,
    tendered,
    change,
    voucher_status: voucher > 0 ? 'PENDING' : 'NONE',
    lines,
  };
}

// Ad-hoc items typed in on the billing screen: link to the catalog entry with the same name,
// or add them to the catalog automatically so they are available next time.
function ensureCatalog(lines) {
  const find = db.prepare('SELECT id FROM items WHERE lower(name)=lower(?)');
  const ins = db.prepare('INSERT INTO items (name,category,price,voucher_eligible,discount_eligible) VALUES (?,?,?,?,?)');
  for (const l of lines) {
    if (l.item_id) continue;
    const ex = find.get(l.name);
    if (ex) { l.item_id = ex.id; continue; }
    const info = ins.run(l.name, String(l.category).trim(), l.price, l.voucherOk ? 1 : 0, l.discountOk ? 1 : 0);
    l.item_id = Number(info.lastInsertRowid);
  }
}

const createBill = db.transaction((body) => {
  const b = validateBillPayload(body);
  ensureCatalog(b.lines);
  const billNumber = nextBillNumber(db);
  const info = db
    .prepare(
      `INSERT INTO bills (bill_number,customer_name,voucher_ref,subtotal,discount_percent,discount_total,grand_total,
        payment_method,voucher_amount,cash_paid,cash_tendered,change_given,voucher_status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      billNumber,
      b.customer_name,
      b.voucher_ref,
      b.subtotal,
      b.pct,
      b.discountTotal,
      b.grand,
      b.method,
      b.voucher,
      b.cash,
      b.tendered,
      b.change,
      b.voucher_status
    );
  const ins = db.prepare(
    `INSERT INTO bill_items (bill_id,item_id,name,category,qty,unit_price,discount_applied,discount_amount,line_total)
     VALUES (?,?,?,?,?,?,?,?,?)`
  );
  b.lines.forEach((l) => ins.run(info.lastInsertRowid, l.item_id, l.name, l.category, l.qty, l.price, l.applied, l.disc, l.total));
  return Number(info.lastInsertRowid);
});

const updateBill = db.transaction((id, body) => {
  const existing = db.prepare('SELECT * FROM bills WHERE id=?').get(id);
  if (!existing) throw fail(404, 'Bill not found.');
  if (existing.status === 'VOID') throw fail(400, 'Cannot edit a voided bill.');
  if (existing.voucher_status === 'RECEIVED') {
    throw fail(400, 'Voucher already settled by the bank; revert to PENDING in Vouchers first to edit.');
  }
  const b = validateBillPayload(body);
  db.prepare(
    `UPDATE bills
     SET customer_name=?, voucher_ref=?, subtotal=?, discount_percent=?, discount_total=?, grand_total=?,
         payment_method=?, voucher_amount=?, cash_paid=?, cash_tendered=?, change_given=?,
         voucher_status=?, settled_at=NULL, settlement_ref=NULL
     WHERE id=?`
  ).run(
    b.customer_name,
    b.voucher_ref,
    b.subtotal,
    b.pct,
    b.discountTotal,
    b.grand,
    b.method,
    b.voucher,
    b.cash,
    b.tendered,
    b.change,
    b.voucher_status,
    id
  );
  db.prepare('DELETE FROM bill_items WHERE bill_id=?').run(id);
  const ins = db.prepare(
    `INSERT INTO bill_items (bill_id,item_id,name,category,qty,unit_price,discount_applied,discount_amount,line_total)
     VALUES (?,?,?,?,?,?,?,?,?)`
  );
  b.lines.forEach((l) => ins.run(id, l.item_id, l.name, l.category, l.qty, l.price, l.applied, l.disc, l.total));
  return Number(id);
});

router.post('/', (req, res) => res.status(201).json(loadBill(createBill(req.body || {}))));

router.get('/summary', (req, res) => {
  const date = req.query.date || localToday();
  const row = db
    .prepare(
      `SELECT COUNT(*) AS bills,
        COALESCE(SUM(grand_total),0) AS total_sales,
        COALESCE(SUM(discount_total),0) AS total_discount,
        COALESCE(SUM(cash_paid),0) AS cash_collected,
        COALESCE(SUM(voucher_amount),0) AS voucher_total,
        COALESCE(SUM(CASE WHEN voucher_amount>0 THEN 1 ELSE 0 END),0) AS voucher_bills
       FROM bills b WHERE b.status='ACTIVE' AND ${LOCAL_DAY}=?`
    )
    .get(date);
  const voided = db.prepare(`SELECT COUNT(*) AS c FROM bills b WHERE b.status='VOID' AND ${LOCAL_DAY}=?`).get(date).c;
  const byCategory = db
    .prepare(
      `SELECT bi.category, COALESCE(SUM(bi.line_total),0) AS total FROM bill_items bi JOIN bills b ON b.id=bi.bill_id
       WHERE b.status='ACTIVE' AND ${LOCAL_DAY}=? GROUP BY bi.category`
    )
    .all(date);
  res.json({ date, ...row, voided_bills: voided, by_category: byCategory });
});

router.get('/', (req, res) => {
  const { date, from, to, q, status } = req.query;
  const where = [];
  const args = [];
  if (date) { where.push(`${LOCAL_DAY}=?`); args.push(date); }
  if (from) { where.push(`${LOCAL_DAY}>=?`); args.push(from); }
  if (to) { where.push(`${LOCAL_DAY}<=?`); args.push(to); }
  if (status) { where.push('b.status=?'); args.push(status); }
  if (q) {
    where.push('(b.bill_number LIKE ? OR b.customer_name LIKE ? OR b.voucher_ref LIKE ?)');
    args.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const sql = `SELECT b.* FROM bills b ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY b.id DESC LIMIT 500`;
  res.json(db.prepare(sql).all(...args));
});

router.post('/delete', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
  if (!ids.length) return res.status(400).json({ error: 'Select at least one bill.' });
  const stmt = db.prepare('DELETE FROM bills WHERE id=?');
  let n = 0;
  db.transaction(() => ids.forEach((id) => { n += stmt.run(id).changes; }))();
  res.json({ deleted: n });
});

router.get('/:id', (req, res) => {
  const bill = loadBill(req.params.id);
  if (!bill) return res.status(404).json({ error: 'Bill not found.' });
  res.json(bill);
});

router.put('/:id', (req, res) => {
  res.json(loadBill(updateBill(req.params.id, req.body || {})));
});

router.delete('/:id', (req, res) => {
  const info = db.prepare('DELETE FROM bills WHERE id=?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Bill not found.' });
  res.json({ ok: true });
});

router.post('/:id/void', (req, res) => {
  const bill = db.prepare('SELECT * FROM bills WHERE id=?').get(req.params.id);
  if (!bill) return res.status(404).json({ error: 'Bill not found.' });
  if (bill.status === 'VOID') return res.status(400).json({ error: 'Bill already void.' });
  if (bill.voucher_status === 'RECEIVED')
    return res.status(400).json({ error: 'Voucher already settled by the bank; cannot void.' });
  const reason = String(req.body?.reason || '').trim();
  if (!reason) return res.status(400).json({ error: 'Void reason required.' });
  db.prepare("UPDATE bills SET status='VOID', void_reason=?, voided_at=datetime('now') WHERE id=?").run(reason, bill.id);
  res.json(loadBill(bill.id));
});

module.exports = router;
