import { AlertTriangle, Banknote, Ticket, Split } from 'lucide-react';
import { money, r2 } from '../utils/format';

// Pure calculation shared with BillingPage.
export function computePayment(grand, pay, limit, hasIneligible) {
  const errors = [];
  const balance = pay.voucherBalance === '' ? limit : Math.min(Number(pay.voucherBalance), limit);
  let voucher = 0;
  if (pay.mode === 'VOUCHER') {
    voucher = grand;
    if (grand > balance + 0.001) errors.push(`Bill exceeds voucher balance (${money(balance)}). Use Split payment.`);
  } else if (pay.mode === 'SPLIT') {
    voucher = pay.voucherAmount === '' ? Math.min(balance, grand) : r2(Number(pay.voucherAmount));
    if (!(voucher >= 0)) errors.push('Invalid voucher amount.');
    if (voucher > balance + 0.001) errors.push(`Voucher amount exceeds balance (${money(balance)}).`);
    if (voucher > grand + 0.001) errors.push('Voucher amount exceeds bill total.');
  }
  if (!(balance >= 0)) errors.push('Invalid voucher balance.');
  voucher = r2(Math.max(0, voucher));
  const cash = r2(grand - voucher);
  const tendered = cash > 0 ? (pay.tendered === '' ? cash : r2(Number(pay.tendered))) : 0;
  if (cash > 0 && tendered < cash) errors.push('Cash tendered is less than cash due.');
  if (voucher > 0 && hasIneligible) errors.push('Bill contains items not eligible for voucher.');
  return { voucher, cash, tendered, change: r2(Math.max(0, tendered - cash)), balance, errors };
}

const MODES = [
  { id: 'CASH', label: 'Cash', icon: Banknote },
  { id: 'VOUCHER', label: 'Voucher', icon: Ticket },
  { id: 'SPLIT', label: 'Split', icon: Split },
];

export default function PaymentPanel({ grand, pay, setPay, calc, limit }) {
  const set = (patch) => setPay({ ...pay, ...patch });
  return (
    <div className="card space-y-3">
      <div className="flex gap-2">
        {MODES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => set({ mode: id, voucherAmount: '' })}
            className={`btn flex-1 ${pay.mode === id ? 'btn-primary' : 'btn-ghost'}`}
          >
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </div>

      {pay.mode !== 'CASH' && (
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-slate-600">
            Voucher balance available
            <input className="input mt-1" type="number" min="0" step="0.01" placeholder={String(limit)} value={pay.voucherBalance} onChange={(e) => set({ voucherBalance: e.target.value })} />
          </label>
          <label className="text-xs text-slate-600">
            Voucher number / ref (optional)
            <input className="input mt-1" value={pay.voucherRef} onChange={(e) => set({ voucherRef: e.target.value })} />
          </label>
          {pay.mode === 'SPLIT' && (
            <label className="col-span-2 text-xs text-slate-600">
              Voucher amount (blank = use maximum available)
              <input className="input mt-1" type="number" min="0" step="0.01" value={pay.voucherAmount} onChange={(e) => set({ voucherAmount: e.target.value })} />
            </label>
          )}
        </div>
      )}

      <dl className="space-y-1 text-sm">
        <div className="flex justify-between text-lg font-bold"><dt>Grand Total</dt><dd>{money(grand)}</dd></div>
        {calc.voucher > 0 && <div className="flex justify-between text-emerald-700"><dt>Shishyadhara Voucher</dt><dd>{money(calc.voucher)}</dd></div>}
        <div className="flex justify-between"><dt>Cash to collect</dt><dd className="font-semibold">{money(calc.cash)}</dd></div>
      </dl>

      {calc.cash > 0 && (
        <div className="grid grid-cols-2 items-end gap-2">
          <label className="text-xs text-slate-600">
            Cash received (blank = exact)
            <input className="input mt-1" type="number" min="0" step="0.01" value={pay.tendered} onChange={(e) => set({ tendered: e.target.value })} />
          </label>
          <div className="text-right text-sm">Change<div className="text-lg font-bold">{money(calc.change)}</div></div>
        </div>
      )}

      {calc.errors.map((e) => (
        <p key={e} className="flex items-start gap-1.5 rounded bg-red-50 px-2 py-1.5 text-xs text-red-700">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{e}
        </p>
      ))}
    </div>
  );
}
