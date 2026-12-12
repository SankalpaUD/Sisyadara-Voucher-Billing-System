const cfg = require('../config/shopConfig');

// MUST be called inside a db.transaction() so the increment is atomic.
function nextBillNumber(db, date = new Date()) {
  const year = Number(
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Colombo', year: 'numeric' }).format(date)
  );
  db.prepare(
    'INSERT INTO bill_counters (year,last_no) VALUES (?,1) ON CONFLICT(year) DO UPDATE SET last_no = last_no + 1'
  ).run(year);
  const { last_no } = db.prepare('SELECT last_no FROM bill_counters WHERE year=?').get(year);
  return `${cfg.billPrefix}-${year}-${String(last_no).padStart(4, '0')}`;
}

module.exports = { nextBillNumber };
