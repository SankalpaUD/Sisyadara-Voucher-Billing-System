import { useCallback, useEffect, useMemo, useState } from 'react';
import { Printer, Ban, Trash2, Pencil, FolderOpen, FileClock, Copy } from 'lucide-react';
import { api } from '../api/api';
import BillPrintA5 from '../components/BillPrintA5';
import { money, formatDateTime, todayLocal, catLabel } from '../utils/format';

export default function HistoryPage({ config, onEditBill, onCopyBill, onOpenDraft }) {
  const [date, setDate] = useState(todayLocal());
  const [q, setQ] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [rows, setRows] = useState([]);
  const [drafts, setDrafts] = useState([]);
  const [sel, setSel] = useState(new Set());
  const [selDrafts, setSelDrafts] = useState(new Set());
  const [sum, setSum] = useState(null);
  const [printBill, setPrintBill] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const [r, s, d] = await Promise.all([
        api.bills({ date: q ? '' : date, q }),
        api.dailySummary(date),
        api.drafts().catch(() => []),
      ]);
      setRows(r);
      setSum(s);
      setDrafts(d);
      setSel(new Set());
      setSelDrafts(new Set());
      setErr('');
    } catch (e) { setErr(e.message); }
  }, [date, q]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!printBill) return;
    const t = setTimeout(() => window.print(), 250);
    return () => clearTimeout(t);
  }, [printBill]);

  const filtered = useMemo(
    () =>
      rows.filter((b) => {
        if (methodFilter !== 'ALL' && b.payment_method !== methodFilter) return false;
        if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
        return true;
      }),
    [rows, methodFilter, statusFilter]
  );

  const toggle = (id) =>
    setSel((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const allSel = filtered.length > 0 && filtered.every((b) => sel.has(b.id));
  const toggleAll = () => {
    setSel((s) => {
      const n = new Set(s);
      if (allSel) filtered.forEach((b) => n.delete(b.id));
      else filtered.forEach((b) => n.add(b.id));
      return n;
    });
  };
  const selTotal = rows.filter((b) => sel.has(b.id)).reduce((a, b) => a + b.grand_total, 0);

  const reprint = async (id) => {
    try { setPrintBill(null); const b = await api.bill(id); setPrintBill(b); } catch (e) { setErr(e.message); }
  };

  const editBill = async (id) => {
    try {
      const b = await api.bill(id);
      onEditBill?.(b);
    } catch (e) {
      setErr(e.message);
    }
  };

  const copyBill = async (id) => {
    try {
      const b = await api.bill(id);
      onCopyBill?.(b);
    } catch (e) {
      setErr(e.message);
    }
  };

  const voidIt = async (b) => {
    const reason = prompt(`Void bill ${b.bill_number}? Enter reason:`);
    if (!reason) return;
    try { await api.voidBill(b.id, reason); load(); } catch (e) { setErr(e.message); }
  };

  const delOne = async (b) => {
    if (!confirm(`Delete bill ${b.bill_number} permanently?`)) return;
    try { await api.deleteBill(b.id); setMsg(`Deleted ${b.bill_number}.`); load(); } catch (e) { setErr(e.message); }
  };

  const delSelected = async () => {
    if (!confirm(`Delete ${sel.size} selected bill(s) permanently?`)) return;
    try {
      const r = await api.deleteBills([...sel]);
      setMsg(`Deleted ${r.deleted} bill(s).`);
      load();
    } catch (e) { setErr(e.message); }
  };

  const delDraftOne = async (d) => {
    const label = d.customer_name ? `"${d.customer_name}"` : `#${d.id}`;
    if (!confirm(`Delete draft ${label}?`)) return;
    try { await api.deleteDraft(d.id); setMsg(`Deleted draft ${label}.`); load(); } catch (e) { setErr(e.message); }
  };

  const delSelectedDrafts = async () => {
    if (!confirm(`Delete ${selDrafts.size} selected draft(s)?`)) return;
    try {
      const r = await api.deleteDrafts([...selDrafts]);
      setMsg(`Deleted ${r.deleted} draft(s).`);
      load();
    } catch (e) { setErr(e.message); }
  };

  const toggleDraft = (id) =>
    setSelDrafts((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const allDraftsSel = drafts.length > 0 && drafts.every((d) => selDrafts.has(d.id));

  const Box = ({ label, value, sub }) => (
    <div className="card"><div className="text-xs uppercase text-slate-500">{label}</div><div className="text-xl font-bold">{value}</div>{sub && <div className="text-xs text-slate-500">{sub}</div>}</div>
  );

  return (
    <div className="mx-auto max-w-[1900px] space-y-4 p-4">
      {drafts.length > 0 && (
        <div className="card space-y-3 border-amber-300 bg-amber-50/40 p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
              <FileClock className="h-4 w-4" />
              Saved Drafts / Unfinished Bills ({drafts.length})
            </div>
            {selDrafts.size > 0 && (
              <button className="btn btn-danger px-2.5 py-1 text-xs" onClick={delSelectedDrafts}>
                <Trash2 className="h-3.5 w-3.5" />Delete Selected Drafts ({selDrafts.size})
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b bg-slate-50">
                <tr>
                  <th className="th w-10">
                    <input
                      type="checkbox"
                      checked={allDraftsSel}
                      onChange={() => setSelDrafts(allDraftsSel ? new Set() : new Set(drafts.map((d) => d.id)))}
                    />
                  </th>
                  <th className="th">Draft</th>
                  <th className="th">Last Saved</th>
                  <th className="th">Customer</th>
                  <th className="th text-center">Items</th>
                  <th className="th text-right">Total</th>
                  <th className="th" />
                </tr>
              </thead>
              <tbody className="divide-y bg-white">
                {drafts.map((d) => (
                  <tr key={d.id}>
                    <td className="td"><input type="checkbox" checked={selDrafts.has(d.id)} onChange={() => toggleDraft(d.id)} /></td>
                    <td className="td font-medium">Draft #{d.id}</td>
                    <td className="td">{formatDateTime(d.updated_at)}</td>
                    <td className="td">{d.customer_name || '—'}</td>
                    <td className="td text-center">{d.item_count}</td>
                    <td className="td text-right font-semibold">{money(d.grand_total)}</td>
                    <td className="td whitespace-nowrap text-right">
                      <button className="btn btn-primary mr-1.5 px-2.5 py-1 text-xs" onClick={() => onOpenDraft?.(d)}>
                        <FolderOpen className="h-3.5 w-3.5" />Open &amp; Update
                      </button>
                      <button title="Delete draft" className="btn btn-ghost px-2 py-1 text-red-600" onClick={() => delDraftOne(d)}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card flex flex-wrap items-end gap-3">
        <label className="text-xs">Day<input type="date" className="input mt-1" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="text-xs">
          Search
          <input className="input mt-1 w-60" placeholder="Bill no / name (all dates)" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className="text-xs">
          Method
          <select className="input mt-1 w-32" value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)}>
            <option value="ALL">All</option>
            <option value="CASH">Cash</option>
            <option value="VOUCHER">Voucher</option>
            <option value="SPLIT">Split</option>
          </select>
        </label>
        <label className="text-xs">
          Status
          <select className="input mt-1 w-32" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All</option>
            <option value="ACTIVE">Active</option>
            <option value="VOID">Void</option>
          </select>
        </label>
      </div>

      {sum && (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-slate-600">Daily closing summary — {sum.date}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Box label="Total sales" value={money(sum.total_sales)} sub={`${sum.bills} bills`} />
            <Box label="Cash in drawer" value={money(sum.cash_collected)} />
            <Box label="Voucher sales" value={money(sum.voucher_total)} sub={`${sum.voucher_bills} bills · pending reimbursement`} />
            <Box label="Discounts given" value={money(sum.total_discount)} />
            <Box label="Voided bills" value={sum.voided_bills} />
          </div>
          {sum.by_category.length > 0 && (
            <p className="mt-2 text-xs text-slate-500">By category: {sum.by_category.map((c) => `${catLabel(c.category)} ${money(c.total)}`).join(' · ')}</p>
          )}
        </div>
      )}

      {sel.size > 0 && (
        <div className="card flex flex-wrap items-center gap-3 border-red-200 bg-red-50 py-3">
          <div className="text-sm text-red-900"><b>{sel.size}</b> bill(s) selected · <b>{money(selTotal)}</b></div>
          <button type="button" className="btn btn-ghost py-1.5 text-xs" onClick={() => setSel(new Set())}>Clear selection</button>
          <button type="button" className="btn btn-danger ml-auto" onClick={delSelected}>
            <Trash2 className="h-4 w-4" />Delete Selected ({sel.size})
          </button>
        </div>
      )}

      {msg && <p className="rounded bg-emerald-50 p-2 text-sm text-emerald-700">{msg}</p>}
      {err && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{err}</p>}

      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b bg-slate-50">
            <tr>
              <th className="th w-10"><input type="checkbox" checked={allSel} onChange={toggleAll} title="Select all shown" /></th>
              <th className="th">Bill</th><th className="th">Date / time</th><th className="th">Customer</th><th className="th">Method</th><th className="th text-right">Total</th><th className="th text-right">Voucher</th><th className="th text-right">Cash</th><th className="th">Status</th><th />
            </tr>
          </thead>
          <tbody className="divide-y">
            {filtered.length === 0 && <tr><td colSpan="10" className="td py-8 text-center text-slate-400">No bills.</td></tr>}
            {filtered.map((b) => (
              <tr key={b.id} className={`${b.status === 'VOID' ? 'text-slate-400 line-through' : ''} ${sel.has(b.id) ? 'bg-blue-50/60' : ''}`}>
                <td className="td"><input type="checkbox" checked={sel.has(b.id)} onChange={() => toggle(b.id)} /></td>
                <td className="td font-medium">{b.bill_number}</td>
                <td className="td">{formatDateTime(b.created_at)}</td>
                <td className="td">{b.customer_name}</td>
                <td className="td">{b.payment_method}</td>
                <td className="td text-right">{money(b.grand_total)}</td>
                <td className="td text-right">{b.voucher_amount ? money(b.voucher_amount) : ''}</td>
                <td className="td text-right">{money(b.cash_paid)}</td>
                <td className="td text-xs no-underline">{b.status === 'VOID' ? <span title={b.void_reason}>VOID</span> : b.voucher_status !== 'NONE' ? b.voucher_status : 'OK'}</td>
                <td className="td whitespace-nowrap text-right">
                  <button
                    title="Copy items into a new bill"
                    className="btn btn-ghost px-2 py-1 text-emerald-700"
                    onClick={() => copyBill(b.id)}
                  >
                    <Copy className="h-4 w-4" />
                  </button>{' '}
                  {b.status === 'ACTIVE' && b.voucher_status !== 'RECEIVED' && (
                    <><button title="Edit / update bill" className="btn btn-ghost px-2 py-1 text-blue-600" onClick={() => editBill(b.id)}><Pencil className="h-4 w-4" /></button>{' '}</>
                  )}
                  <button title="Reprint" className="btn btn-ghost px-2 py-1" onClick={() => reprint(b.id)}><Printer className="h-4 w-4" /></button>{' '}
                  {b.status === 'ACTIVE' && b.voucher_status !== 'RECEIVED' && (
                    <><button title="Void bill" className="btn btn-ghost px-2 py-1 text-amber-700" onClick={() => voidIt(b)}><Ban className="h-4 w-4" /></button>{' '}</>
                  )}
                  <button title="Delete bill" className="btn btn-ghost px-2 py-1 text-red-600" onClick={() => delOne(b)}><Trash2 className="h-4 w-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <BillPrintA5 bill={printBill} config={config} />
    </div>
  );
}
