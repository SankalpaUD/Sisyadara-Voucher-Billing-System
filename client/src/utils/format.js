export const money = (n) =>
  'Rs. ' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const TZ = 'Asia/Colombo';

// Server stores UTC "YYYY-MM-DD HH:MM:SS".
const parseUtc = (s) => (s ? new Date(s.replace(' ', 'T') + 'Z') : null);

export const formatDateTime = (s) =>
  s
    ? new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).format(parseUtc(s))
    : '';

export const formatDate = (s) =>
  s ? new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }).format(parseUtc(s)) : '';

// "YYYY-MM-DD" for today in Sri Lanka.
export const todayLocal = (offsetDays = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() + offsetDays * 86400000));

// Mirrors the server's calculation so the screen matches the printed bill.
export function calcLine(l, pct) {
  const gross = r2(l.qty * l.unit_price);
  const uRed = r2(Math.min(l.unit_price, Math.max(0, Number(l.unit_reduce) || 0)));
  let disc = 0;
  let pctApplied = false;
  if (uRed > 0) {
    disc = r2(uRed * l.qty);
  } else if (l.discount_applied) {
    disc = r2((gross * pct) / 100);
    pctApplied = true;
  }
  const net = r2(gross - disc);
  const netUnit = l.qty > 0 ? r2(net / l.qty) : l.unit_price;
  return { gross, disc, net, netUnit, uRed, pctApplied };
}

export function calcTotals(lines, pct) {
  let subtotal = 0;
  let discount = 0;
  let hasPct = false;
  let hasCustom = false;
  for (const l of lines) {
    const r = calcLine(l, pct);
    subtotal += r.gross;
    discount += r.disc;
    if (r.disc > 0) {
      if (r.pctApplied) hasPct = true;
      else hasCustom = true;
    }
  }
  subtotal = r2(subtotal);
  discount = r2(discount);
  return { subtotal, discount, grand: r2(subtotal - discount), hasPct, hasCustom };
}

// Categories are free text (supplier groups such as "Atlas Pens"); voucher eligibility is a per-item flag.
export const catLabel = (c) => c || '';
