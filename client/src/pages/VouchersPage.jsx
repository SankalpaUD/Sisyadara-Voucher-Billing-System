import { useCallback, useEffect, useState } from 'react';
import { Download, Check, Undo2, Trash2 } from 'lucide-react';
import { api } from '../api/api';
import { money, formatDate, todayLocal } from '../utils/format';

export default function VouchersPage() {
  const [status, setStatus] = useState('PENDING');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [sel, setSel] = useState(new Set());
  const [ref, setRef] = useState('');
  const [date, setDate] = useState(todayLocal());
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const params = { status: status === 'ALL' ? '' : status, from, to, q };

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([api.vouchers(params), api.voucherSummary()]);
      setRows(r); setSummary(s); setSel(new Set()); setErr('');
    } catch (e) { setErr(e.message); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, from, to, q]);

  useEffect(() => { load(); }, [load]);

  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allSel = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const selRows = rows.filter((r) => sel.has(r.id));
  const selPending = selRows.filter((r) => r.voucher_status === 'PENDING');
  const selTotal = selRows.reduce((a, r) => a + r.voucher_amount, 0);

  const settle = async () => {
    try {
      const r = await api.settle({ ids: selPending.map((x) => x.id), settlement_ref: ref, settled_date: date });
      setMsg(`${r.settled} bill(s) marked RECEIVED.`); setRef(''); load();
    } catch (e) { setErr(e.message); }
  };
  const unsettle = async (id) => {
    if (!confirm('Revert this bill to PENDING?')) return;
    try { await api.unsettle([id]); load(); } catch (e) { setErr(e.message); }
  };
  const delOne = async (r) => {
    if (!confirm(`Delete voucher bill ${r.bill_number} permanently? (This also removes the bill from History.)`)) return;
    try { await api.deleteVoucher(r.id); setMsg(`Deleted ${r.bill_number}.`); load(); } catch (e) { setErr(e.message); }
  };
  const delSelected = async () => {
    if (!confirm(`Delete ${sel.size} selected voucher bill(s) permanently? (This also removes them from History.)`)) return;
    try {
      const r = await api.deleteVouchers([...sel]);
      setMsg(`Deleted ${r.deleted} voucher bill(s).`); load();
    } catch (e) { setErr(e.message); }
  };

  const Stat = ({ label, s, color }) => (
    <div className={`card border-l-4 ${color}`}>
      <div className="text-xs uppercase text-slate-500">{label}</div>
      <div className="text-2xl font-bold">{money(s?.amount)}</div>
      <div className="text-xs text-slate-500">{s?.count ?? 0} bills</div>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1900px] space-y-4 p-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Pending from Government" s={summary?.pending} color="border-amber-500" />
        <Stat label="Received in Bank" s={summary?.received} color="border-emerald-500" />
        <div className="card border-l-4 border-slate-400">
          <div className="text-xs uppercase text-slate-500">Oldest pending bill</div>
          <div className="text-2xl font-bold">{summary?.oldest_pending_date || '—'}</div>
          <div className="text-xs text-slate-500">Reimbursed every ~2 weeks</div>
        </div>
      </div>

      <div className="card flex flex-wrap items-end gap-3">
        <div className="flex overflow-hidden rounded-md border">
          {['PENDING', 'RECEIVED', 'ALL'].map((s) => (
            <button key={s} onClick={() => setStatus(s)} className={`px-3 py-2 text-sm ${status === s ? 'bg-blue-600 text-white' : 'bg-white hover:bg-slate-100'}`}>{s}</button>
          ))}
        </div>
        <label className="text-xs">From<input type="date" className="input mt-1" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-xs">To<input type="date" className="input mt-1" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <input className="input w-52" placeholder="Search bill / name / ref" value={q} onChange={(e) => setQ(e.target.value)} />
        <a className="btn btn-ghost ml-auto" href={api.voucherCsvUrl(params)}><Download className="h-4 w-4" />Export CSV</a>
      </div>

      {sel.size > 0 && (
        <div className="card flex flex-wrap items-end gap-3 border-emerald-300 bg-emerald-50">
          <div className="text-sm"><b>{sel.size}</b> selected · <b>{money(selTotal)}</b></div>
          {selPending.length > 0 && (
            <>
              <label className="text-xs">Deposit date<input type="date" className="input mt-1" value={date} onChange={(e) => setDate(e.target.value)} /></label>
              <label className="text-xs">Bank ref / note<input className="input mt-1" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
              <button className="btn btn-success" onClick={settle}><Check className="h-4 w-4" />Mark as RECEIVED ({selPending.length})</button>
            </>
          )}
          <button className="btn btn-danger ml-auto" onClick={delSelected}><Trash2 className="h-4 w-4" />Delete Selected ({sel.size})</button>
        </div>
      )}
      {msg && <p className="rounded bg-emerald-50 p-2 text-sm text-emerald-700">{msg}</p>}
      {err && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{err}</p>}

      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b bg-slate-50">
            <tr>
              <th className="th"><input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(rows.map((r) => r.id)))} /></th>
              <th className="th">Bill</th><th className="th">Date</th><th className="th">Customer</th><th className="th">Voucher ref</th>
              <th className="th text-right">Bill total</th><th className="th text-right">Voucher</th><th className="th">Status</th><th className="th">Settled</th><th />
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.length === 0 && <tr><td colSpan="10" className="td py-8 text-center text-slate-400">No voucher bills.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="td"><input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} /></td>
                <td className="td font-medium">{r.bill_number}</td>
                <td className="td">{formatDate(r.created_at)}</td>
                <td className="td">{r.customer_name}</td>
                <td className="td">{r.voucher_ref}</td>
                <td className="td text-right">{money(r.grand_total)}</td>
                <td className="td text-right font-semibold">{money(r.voucher_amount)}</td>
                <td className="td"><span className={`rounded px-2 py-0.5 text-xs font-semibold ${r.voucher_status === 'PENDING' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{r.voucher_status}</span></td>
                <td className="td text-xs">{r.settled_at}{r.settlement_ref && <div className="text-slate-500">{r.settlement_ref}</div>}</td>
                <td className="td whitespace-nowrap text-right">
                  {r.voucher_status === 'RECEIVED' && (
                    <button title="Revert to pending" className="btn btn-ghost mr-1 px-2 py-1 text-slate-600" onClick={() => unsettle(r.id)}>
                      <Undo2 className="h-4 w-4" />
                    </button>
                  )}
                  <button title="Delete voucher" className="btn btn-ghost px-2 py-1 text-red-600" onClick={() => delOne(r)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
