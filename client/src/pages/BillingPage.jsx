import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Percent,
  Printer,
  Trash2,
  Minus,
  Plus,
  RotateCcw,
  Save,
  FileClock,
  FolderOpen,
  Copy,
  X,
} from 'lucide-react';
import { api } from '../api/api';
import ItemPicker from '../components/ItemPicker';
import QuickAdd from '../components/QuickAdd';
import PaymentPanel, { computePayment } from '../components/PaymentPanel';
import BillPrintA5 from '../components/BillPrintA5';
import { money, calcLine, calcTotals, r2, formatDateTime } from '../utils/format';

const freshPay = () => ({ mode: 'CASH', voucherBalance: '', voucherAmount: '', voucherRef: '', tendered: '' });

export default function BillingPage({ config, active = true, pendingOpen, onHandledOpen }) {
  const [catalogItems, setCatalogItems] = useState([]);
  const [lines, setLines] = useState([]);
  const [discountOn, setDiscountOn] = useState(true);
  const [pct, setPct] = useState(config.defaultDiscountPercent);
  const [customer, setCustomer] = useState('');
  const [pay, setPay] = useState(freshPay());
  const [activeDraftId, setActiveDraftId] = useState(null);
  const [editingBill, setEditingBill] = useState(null); // { id, bill_number }
  const [drafts, setDrafts] = useState([]);
  const [selDrafts, setSelDrafts] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [lastBill, setLastBill] = useState(null);
  const [printNow, setPrintNow] = useState(false);
  const pickerRef = useRef(null);
  const customerRef = useRef(null);

  const percent = Math.min(100, Math.max(0, Number(pct) || 0));
  const effLines = lines.map((l) => ({ ...l, discount_applied: discountOn && l.discount_eligible && l.discount_applied }));
  const totals = calcTotals(effLines, percent);
  const ineligible = lines.filter((l) => !l.voucher_eligible);
  const calc = computePayment(totals.grand, pay, config.voucherLimit, ineligible.length > 0);
  const usingVoucher = pay.mode !== 'CASH';

  const loadCatalog = useCallback(() => {
    return api
      .items()
      .then((list) => {
        setCatalogItems(list);
        return list;
      })
      .catch(() => []);
  }, []);

  const loadDrafts = useCallback(() => {
    api
      .drafts()
      .then((list) => {
        setDrafts(list);
        setSelDrafts((prev) => {
          const valid = new Set(list.map((d) => d.id));
          return new Set([...prev].filter((id) => valid.has(id)));
        });
      })
      .catch(() => {});
  }, []);

  // Refresh catalog items & drafts every time Billing tab becomes active so newly added catalog items appear immediately.
  useEffect(() => {
    if (active) {
      loadCatalog();
      loadDrafts();
    }
  }, [active, loadCatalog, loadDrafts]);

  const addLine = useCallback((it) => {
    setLines((prev) => {
      const i = it.item_id ? prev.findIndex((l) => l.item_id === it.item_id) : -1;
      if (i >= 0) return prev.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l));
      return [...prev, { ...it, key: crypto.randomUUID(), discount_applied: it.discount_eligible, unit_reduce: '' }];
    });
  }, []);

  const patch = (key, p) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const remove = (key) => setLines((prev) => prev.filter((l) => l.key !== key));

  const reset = () => {
    setLines([]);
    setCustomer('');
    setPay(freshPay());
    setDiscountOn(true);
    setPct(config.defaultDiscountPercent);
    setActiveDraftId(null);
    setEditingBill(null);
    setError('');
    setTimeout(() => pickerRef.current?.focus(), 50);
  };

  useEffect(() => {
    const h = (e) => {
      if (e.key === 'F2' && active) { e.preventDefault(); pickerRef.current?.focus(); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [active]);

  useEffect(() => {
    if (!printNow) return;
    const t = setTimeout(() => { window.print(); setPrintNow(false); }, 250);
    return () => clearTimeout(t);
  }, [printNow]);

  const flashNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? '' : cur)), 5000);
  };

  const persistCurrentDraft = async () => {
    return api.saveDraft({
      id: activeDraftId || undefined,
      customer_name: customer,
      grand_total: totals.grand,
      data: { lines, discountOn, pct, customer, pay },
    });
  };

  const openDraft = async (draft) => {
    if (draft.id === activeDraftId && !editingBill) return;
    setSaving(true);
    setError('');
    try {
      if (lines.length > 0 && !editingBill) {
        await persistCurrentDraft();
      }
      const d = draft.data || {};
      setLines(
        Array.isArray(d.lines)
          ? d.lines.map((l) => ({ ...l, key: l.key || crypto.randomUUID() }))
          : []
      );
      setDiscountOn(d.discountOn !== undefined ? !!d.discountOn : true);
      setPct(d.pct !== undefined ? d.pct : config.defaultDiscountPercent);
      setCustomer(d.customer || '');
      setPay({ ...freshPay(), ...(d.pay || {}) });
      setActiveDraftId(draft.id);
      setEditingBill(null);
      loadDrafts();
      flashNotice(`Opened draft${draft.customer_name ? ` "${draft.customer_name}"` : ` #${draft.id}`}.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const loadBillForEdit = async (bill) => {
    setSaving(true);
    setError('');
    try {
      if (lines.length > 0 && !editingBill) {
        await persistCurrentDraft().catch(() => {});
        loadDrafts();
      }
      const latestCatalog = catalogItems.length ? catalogItems : await loadCatalog();
      const byId = new Map(latestCatalog.map((i) => [i.id, i]));
      const mapped = (bill.items || []).map((it) => {
        const catItem = it.item_id ? byId.get(it.item_id) : null;
        const customReduce = !it.discount_applied && it.discount_amount > 0 ? r2(it.discount_amount / it.qty) : '';
        return {
          key: crypto.randomUUID(),
          item_id: it.item_id || null,
          name: it.name,
          category: it.category,
          qty: it.qty,
          unit_price: it.unit_price,
          voucher_eligible: catItem ? !!catItem.voucher_eligible : true,
          discount_eligible: catItem ? !!catItem.discount_eligible : true,
          discount_applied: !!it.discount_applied,
          unit_reduce: customReduce,
        };
      });
      setLines(mapped);
      if (bill.discount_percent > 0) {
        setDiscountOn(true);
        setPct(bill.discount_percent);
      } else {
        setDiscountOn(false);
        setPct(config.defaultDiscountPercent);
      }
      setCustomer(bill.customer_name || '');
      setPay({
        mode: bill.payment_method || 'CASH',
        voucherBalance: '',
        voucherAmount: bill.payment_method === 'SPLIT' ? String(bill.voucher_amount) : '',
        voucherRef: bill.voucher_ref || '',
        tendered: bill.cash_tendered > bill.cash_paid ? String(bill.cash_tendered) : '',
      });
      setActiveDraftId(null);
      setEditingBill({ id: bill.id, bill_number: bill.bill_number });
      flashNotice(`Editing saved bill ${bill.bill_number}.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const copyBillAsNew = async (bill) => {
    setSaving(true);
    setError('');
    try {
      if (lines.length > 0 && !editingBill) {
        await persistCurrentDraft().catch(() => {});
        loadDrafts();
      }
      const latestCatalog = catalogItems.length ? catalogItems : await loadCatalog();
      const byId = new Map(latestCatalog.map((i) => [i.id, i]));
      const mapped = (bill.items || []).map((it) => {
        const catItem = it.item_id ? byId.get(it.item_id) : null;
        const customReduce = !it.discount_applied && it.discount_amount > 0 ? String(r2(it.discount_amount / it.qty)) : '';
        return {
          key: crypto.randomUUID(),
          item_id: it.item_id || null,
          name: it.name,
          category: it.category,
          qty: it.qty,
          unit_price: it.unit_price,
          voucher_eligible: catItem ? !!catItem.voucher_eligible : true,
          discount_eligible: catItem ? !!catItem.discount_eligible : true,
          discount_applied: !!it.discount_applied,
          unit_reduce: customReduce,
        };
      });
      setLines(mapped);
      if (bill.discount_percent > 0) {
        setDiscountOn(true);
        setPct(bill.discount_percent);
      } else {
        setDiscountOn(false);
        setPct(config.defaultDiscountPercent);
      }
      // Fresh customer name & voucher details for the new customer
      setCustomer('');
      setPay({
        mode: bill.payment_method || 'CASH',
        voucherBalance: '',
        voucherAmount: '',
        voucherRef: '',
        tendered: '',
      });
      setActiveDraftId(null);
      setEditingBill(null);
      flashNotice(`Copied ${mapped.length} item(s) from ${bill.bill_number} into a new bill — enter customer name & voucher details.`);
      setTimeout(() => customerRef.current?.focus(), 60);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const copyLatestBill = async () => {
    try {
      if (lastBill?.items?.length) {
        await copyBillAsNew(lastBill);
        return;
      }
      const recent = await api.bills({ status: 'ACTIVE' });
      if (!recent.length) {
        setError('No past bills found to copy.');
        return;
      }
      const full = await api.bill(recent[0].id);
      await copyBillAsNew(full);
    } catch (e) {
      setError(e.message);
    }
  };

  // Handle "Open & Update" (draft), "Edit" (saved bill), or "Copy" (new bill from past bill) triggered from History tab.
  useEffect(() => {
    if (!pendingOpen) return;
    if (pendingOpen.type === 'draft' && pendingOpen.draft) {
      openDraft(pendingOpen.draft);
    } else if (pendingOpen.type === 'bill' && pendingOpen.bill) {
      loadBillForEdit(pendingOpen.bill);
    } else if (pendingOpen.type === 'copy' && pendingOpen.bill) {
      copyBillAsNew(pendingOpen.bill);
    }
    onHandledOpen?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingOpen]);

  const canSave = lines.length > 0 && calc.errors.length === 0 && !saving;
  const canHold = lines.length > 0 && !saving && !editingBill;

  const save = async ({ shouldPrint }) => {
    setSaving(true);
    setError('');
    try {
      const payload = {
        customer_name: customer,
        voucher_ref: calc.voucher > 0 ? pay.voucherRef : '',
        discount_percent: discountOn ? percent : 0,
        items: effLines.map((l) => ({
          item_id: l.item_id,
          name: l.name,
          category: l.category,
          qty: l.qty,
          unit_price: l.unit_price,
          voucher_eligible: l.voucher_eligible,
          discount_eligible: l.discount_eligible,
          discount_applied: l.discount_applied,
          unit_reduce: Number(l.unit_reduce) || 0,
        })),
        voucher_amount: calc.voucher,
        voucher_balance: calc.voucher > 0 ? calc.balance : undefined,
        cash_tendered: calc.tendered,
      };

      const bill = editingBill
        ? await api.updateBill(editingBill.id, payload)
        : await api.createBill(payload);

      if (activeDraftId) {
        await api.deleteDraft(activeDraftId).catch(() => {});
        loadDrafts();
      }
      setLastBill(bill);
      loadCatalog(); // pick up any ad-hoc items that were auto-added to the catalog
      if (shouldPrint) {
        setPrintNow(true);
      } else {
        flashNotice(`Bill ${bill.bill_number} ${editingBill ? 'updated' : 'saved'} (not printed).`);
      }
      reset();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const holdDraft = async () => {
    if (!lines.length || editingBill) return;
    setSaving(true);
    setError('');
    try {
      const saved = await persistCurrentDraft();
      loadDrafts();
      reset();
      flashNotice(`Saved draft${saved.customer_name ? ` for "${saved.customer_name}"` : ` #${saved.id}`} — ready for new bill.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteDraftOne = async (draft) => {
    const label = draft.customer_name ? `"${draft.customer_name}"` : `#${draft.id}`;
    if (!confirm(`Delete draft ${label}?`)) return;
    try {
      await api.deleteDraft(draft.id);
      if (activeDraftId === draft.id) setActiveDraftId(null);
      loadDrafts();
    } catch (e) {
      setError(e.message);
    }
  };

  const deleteSelectedDrafts = async () => {
    if (!confirm(`Delete ${selDrafts.size} selected draft(s)?`)) return;
    try {
      await api.deleteDrafts([...selDrafts]);
      if (selDrafts.has(activeDraftId)) setActiveDraftId(null);
      setSelDrafts(new Set());
      loadDrafts();
    } catch (e) {
      setError(e.message);
    }
  };

  const toggleDraftSel = (id) =>
    setSelDrafts((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const allDraftsSelected = drafts.length > 0 && drafts.every((d) => selDrafts.has(d.id));

  return (
    <div className="mx-auto grid max-w-[1900px] gap-4 p-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="space-y-4 min-w-0">
        <ItemPicker ref={pickerRef} items={catalogItems} onAdd={addLine} />
        <QuickAdd items={catalogItems} onAdd={addLine} lines={lines} />

      </div>

      <div className="min-w-0 space-y-4">
        {editingBill && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs text-indigo-950">
            <span>
              Editing Saved Bill <b>{editingBill.bill_number}</b> — click <b>Update &amp; Print</b> or <b>Update Only</b> to save changes.
            </span>
            <button type="button" className="btn btn-ghost py-1 text-xs" onClick={reset}>
              <X className="h-3.5 w-3.5" />Cancel Edit
            </button>
          </div>
        )}

        {activeDraftId && !editingBill && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
            <span>
              Editing <b>Draft #{activeDraftId}</b>
              {customer ? ` (${customer})` : ''} — saving the bill will remove it from Drafts.
            </span>
            <button type="button" className="btn btn-ghost py-1 text-xs" onClick={holdDraft}>
              <FileClock className="h-3.5 w-3.5" />Update Draft &amp; New Bill
            </button>
          </div>
        )}

        <div className="card flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" className="h-4 w-4" checked={discountOn} onChange={(e) => setDiscountOn(e.target.checked)} />
            <Percent className="h-4 w-4" /> Promotional discount
          </label>
          <input className="input w-20" type="number" min="0" max="100" value={pct} disabled={!discountOn} onChange={(e) => setPct(e.target.value)} />
          <span className="text-xs text-slate-500">% (applies to eligible items only)</span>
          <input ref={customerRef} className="input ml-auto w-56" placeholder="Customer / student name (optional)" value={customer} onChange={(e) => setCustomer(e.target.value)} />
        </div>

        {usingVoucher && ineligible.length > 0 && (
          <div className="flex items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <span className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Not voucher-eligible: <b>{ineligible.map((l) => l.name).join(', ')}</b>. Remove them, or switch to Cash.</span>
            </span>
            <button className="btn btn-ghost shrink-0" onClick={() => setLines((p) => p.filter((l) => l.voucher_eligible))}>Remove them</button>
          </div>
        )}

        <div className="card p-0">
          <div className="max-h-[44vh] min-h-[10rem] overflow-auto">
          <table className="w-full">
            <thead className="sticky top-0 z-10 border-b bg-slate-50">
              <tr>
                <th className="th">Item</th>
                <th className="th">Price</th>
                <th className="th text-center">Qty</th>
                <th className="th text-center">{discountOn ? `${percent}%` : 'Disc.%'}</th>
                <th className="th">Reduce (Rs.)</th>
                <th className="th text-right">Amount</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y">
              {effLines.length === 0 && <tr><td colSpan="7" className="td py-10 text-center text-slate-400">Cart is empty — search an item above (F2)</td></tr>}
              {effLines.map((l) => {
                const { net, netUnit, disc } = calcLine(l, percent);
                const bad = usingVoucher && !l.voucher_eligible;
                return (
                  <tr key={l.key} className={bad ? 'bg-amber-50' : ''}>
                    <td className="td max-w-[13rem] text-[13px] leading-tight">
                      {l.name}
                      {!l.voucher_eligible && <span className="ml-2 rounded bg-amber-200 px-1.5 text-[10px] text-amber-900">No voucher</span>}
                    </td>
                    <td className="td">
                      <input className="input w-20 px-2 py-1" type="number" min="0" step="0.01" value={l.unit_price} onChange={(e) => patch(l.key, { unit_price: Math.max(0, Number(e.target.value)) })} />
                    </td>
                    <td className="td">
                      <div className="flex items-center justify-center gap-1">
                        <button className="btn btn-ghost px-1.5 py-1" onClick={() => patch(l.key, { qty: Math.max(1, l.qty - 1) })}><Minus className="h-3 w-3" /></button>
                        <input className="input w-12 px-1 py-1 text-center" type="number" min="1" value={l.qty} onChange={(e) => patch(l.key, { qty: Math.max(1, Number(e.target.value) || 1) })} />
                        <button className="btn btn-ghost px-1.5 py-1" onClick={() => patch(l.key, { qty: l.qty + 1 })}><Plus className="h-3 w-3" /></button>
                      </div>
                    </td>
                    <td className="td text-center">
                      <input
                        type="checkbox"
                        className="h-4 w-4"
                        disabled={!l.discount_eligible || !discountOn}
                        checked={l.discount_applied && !(Number(l.unit_reduce) > 0)}
                        onChange={(e) => patch(l.key, { discount_applied: e.target.checked, ...(e.target.checked ? { unit_reduce: '' } : {}) })}
                      />
                    </td>
                    <td className="td">
                      <input
                        className="input w-20 px-2 py-1"
                        type="number"
                        min="0"
                        max={l.unit_price}
                        step="0.01"
                        placeholder="0.00"
                        title="Instant price reduction per 1 unit (Rs.)"
                        value={l.unit_reduce ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '') {
                            patch(l.key, { unit_reduce: '' });
                            return;
                          }
                          const num = Number(val);
                          if (Number.isNaN(num) || num < 0) return;
                          const nextVal = num > l.unit_price ? String(l.unit_price) : val;
                          patch(l.key, { unit_reduce: nextVal, ...(num > 0 ? { discount_applied: false } : {}) });
                        }}
                      />
                    </td>
                    <td className="td text-right">
                      <div className="font-medium">{money(net)}</div>
                      {disc > 0 && <div className="text-[11px] text-emerald-700">{money(netUnit)} / unit</div>}
                    </td>
                    <td className="td"><button className="text-red-500 hover:text-red-700" onClick={() => remove(l.key)}><Trash2 className="h-4 w-4" /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
          <div className="space-y-0.5 border-t bg-slate-50 px-4 py-2 text-right text-sm">
            <div>Subtotal: {money(totals.subtotal)}</div>
            {totals.discount > 0 && (
              <div className="text-emerald-700">
                {totals.hasPct && !totals.hasCustom ? `Discount (${percent}%)` : 'Discount'}: − {money(totals.discount)}
              </div>
            )}
            <div className="text-xl font-bold">Total: {money(totals.grand)}</div>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
        <PaymentPanel grand={totals.grand} pay={pay} setPay={setPay} calc={calc} limit={config.voucherLimit} />
        </div>
        <div className="space-y-4">
        {notice && <p className="rounded bg-emerald-50 p-2 text-sm text-emerald-700">{notice}</p>}
        {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}

        <div className="space-y-2">
          <button className="btn btn-success w-full py-3 text-base" disabled={!canSave} onClick={() => save({ shouldPrint: true })}>
            <Printer className="h-5 w-5" />
            {saving ? 'Saving…' : editingBill ? `Update & Print (${editingBill.bill_number})` : 'Save & Print Bill'}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button className="btn btn-primary py-2.5" disabled={!canSave} onClick={() => save({ shouldPrint: false })}>
              <Save className="h-4 w-4" /> {editingBill ? 'Update Only' : 'Save Only'}
            </button>
            {editingBill ? (
              <button className="btn btn-ghost py-2.5" onClick={reset}>
                <X className="h-4 w-4" /> Cancel Edit
              </button>
            ) : (
              <button
                className="btn border border-amber-400 bg-amber-50 py-2.5 text-amber-900 hover:bg-amber-100"
                disabled={!canHold}
                onClick={holdDraft}
                title="Hold this bill as a draft and start a fresh bill"
              >
                <FileClock className="h-4 w-4" /> Save Draft &amp; New
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              className="btn btn-ghost flex-1"
              onClick={() => {
                if (lines.length > 0 && !confirm('Clear current cart without saving?')) return;
                reset();
              }}
            >
              <RotateCcw className="h-4 w-4" />New / Clear
            </button>
            <button
              className="btn btn-ghost flex-1 text-emerald-700"
              disabled={saving}
              onClick={copyLatestBill}
              title="Copy all items from the most recent bill into a fresh bill"
            >
              <Copy className="h-4 w-4" />Copy Last Bill
            </button>
            <button className="btn btn-ghost flex-1" disabled={!lastBill} onClick={() => setPrintNow(true)}>
              <Printer className="h-4 w-4" />Reprint {lastBill?.bill_number}
            </button>
          </div>
        </div>

        <div className="card space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={allDraftsSelected}
                disabled={!drafts.length}
                onChange={() => setSelDrafts(allDraftsSelected ? new Set() : new Set(drafts.map((d) => d.id)))}
                title="Select all drafts"
              />
              <FileClock className="h-4 w-4 text-amber-600" />
              Saved Drafts ({drafts.length})
            </div>
            {selDrafts.size > 0 && (
              <button className="btn btn-danger px-2 py-1 text-xs" onClick={deleteSelectedDrafts}>
                <Trash2 className="h-3.5 w-3.5" />Delete ({selDrafts.size})
              </button>
            )}
          </div>

          {drafts.length === 0 ? (
            <p className="py-3 text-center text-xs text-slate-400">
              No held drafts. Click &ldquo;Save Draft &amp; New&rdquo; to park an unfinished bill while serving another customer.
            </p>
          ) : (
            <ul className="max-h-64 divide-y overflow-y-auto">
              {drafts.map((d) => {
                const isCurrent = d.id === activeDraftId && !editingBill;
                return (
                  <li key={d.id} className={`flex items-center gap-2 py-2 text-xs ${isCurrent ? 'bg-blue-50/70 px-1 rounded' : ''}`}>
                    <input type="checkbox" checked={selDrafts.has(d.id)} onChange={() => toggleDraftSel(d.id)} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-slate-800">
                        {d.customer_name || `Draft #${d.id}`}
                        {isCurrent && <span className="ml-1.5 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] text-white">Editing</span>}
                      </div>
                      <div className="text-slate-500">
                        {d.item_count} item(s) · <b>{money(d.grand_total)}</b> · {formatDateTime(d.updated_at)}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost px-2 py-1 text-xs text-blue-700"
                      disabled={isCurrent || saving}
                      onClick={() => openDraft(d)}
                    >
                      <FolderOpen className="h-3.5 w-3.5" />Open
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost px-2 py-1 text-red-600"
                      onClick={() => deleteDraftOne(d)}
                      title="Delete draft"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        </div>
        </div>
      </div>
      {active && <BillPrintA5 bill={lastBill} config={config} />}
    </div>
  );
}
