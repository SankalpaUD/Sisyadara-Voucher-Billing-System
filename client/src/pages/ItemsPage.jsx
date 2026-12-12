import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2, Plus, Save, X, RotateCcw } from 'lucide-react';
import { api } from '../api/api';
import { money, catLabel } from '../utils/format';

const empty = { name: '', name_si: '', category: '', price: '', voucher_eligible: true, discount_eligible: true, active: true };

export default function ItemsPage() {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [voucherFilter, setVoucherFilter] = useState('ALL');
  const [discountFilter, setDiscountFilter] = useState('ALL');
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [sel, setSel] = useState(new Set());
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    api
      .items({ all: 1 })
      .then((data) => {
        setItems(data);
        setSel((prev) => {
          const valid = new Set(data.map((i) => i.id));
          return new Set([...prev].filter((id) => valid.has(id)));
        });
      })
      .catch((e) => setErr(e.message));
  }, []);

  useEffect(() => { load(); }, [load]);

  const categories = useMemo(() => {
    const counts = new Map();
    for (const it of items) counts.set(it.category, (counts.get(it.category) || 0) + 1);
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [items]);

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return items.filter((it) => {
      if (catFilter !== 'ALL' && it.category !== catFilter) return false;
      if (voucherFilter === 'YES' && !it.voucher_eligible) return false;
      if (voucherFilter === 'NO' && it.voucher_eligible) return false;
      if (discountFilter === 'YES' && !it.discount_eligible) return false;
      if (discountFilter === 'NO' && it.discount_eligible) return false;
      if (activeFilter === 'YES' && !it.active) return false;
      if (activeFilter === 'NO' && it.active) return false;
      if (ql) {
        const matchName = it.name.toLowerCase().includes(ql);
        const matchSi = (it.name_si || '').includes(q.trim());
        const matchCat = (it.category || '').toLowerCase().includes(ql);
        if (!matchName && !matchSi && !matchCat) return false;
      }
      return true;
    });
  }, [items, q, catFilter, voucherFilter, discountFilter, activeFilter]);

  const hasFilters = q !== '' || catFilter !== 'ALL' || voucherFilter !== 'ALL' || discountFilter !== 'ALL' || activeFilter !== 'ALL';
  const resetFilters = () => {
    setQ('');
    setCatFilter('ALL');
    setVoucherFilter('ALL');
    setDiscountFilter('ALL');
    setActiveFilter('ALL');
  };

  const toggle = (id) =>
    setSel((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const allShownSelected = filtered.length > 0 && filtered.every((it) => sel.has(it.id));
  const toggleAllShown = () => {
    setSel((s) => {
      const n = new Set(s);
      if (allShownSelected) filtered.forEach((it) => n.delete(it.id));
      else filtered.forEach((it) => n.add(it.id));
      return n;
    });
  };

  const set = (p) =>
    setForm((f) => {
      const next = { ...f, ...p };
      if (!f.id && p.category !== undefined && /^(water bottle|school bags|uniform)$/i.test(p.category.trim())) {
        next.discount_eligible = false;
      }
      return next;
    });

  const save = async (e) => {
    e.preventDefault();
    try {
      const body = { ...form, price: Number(form.price) };
      if (form.id) await api.updateItem(form.id, body); else await api.createItem(body);
      setForm(null); setErr(''); setMsg('Item saved.'); load();
    } catch (x) { setErr(x.message); }
  };

  const del = async (it) => {
    if (!confirm(`Delete "${it.name}" permanently? (Past bills are not affected.)`)) return;
    try {
      await api.deleteItem(it.id);
      setMsg(`Deleted "${it.name}".`);
      setErr('');
      load();
    } catch (e) { setErr(e.message); }
  };

  const delSelected = async () => {
    if (!confirm(`Delete ${sel.size} selected item(s) permanently? (Past bills are not affected.)`)) return;
    try {
      const r = await api.deleteItems([...sel]);
      setSel(new Set());
      setMsg(`Deleted ${r.deleted} item(s).`);
      setErr('');
      load();
    } catch (e) { setErr(e.message); }
  };

  return (
    <div className="mx-auto max-w-[1900px] space-y-4 p-4">
      <div className="card flex flex-wrap items-end gap-3">
        <label className="text-xs text-slate-600">
          Search
          <input className="input mt-1 w-56" placeholder="Name / සිංහල / category" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className="text-xs text-slate-600">
          Category
          <select className="input mt-1 w-52" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
            <option value="ALL">All categories ({items.length})</option>
            {categories.map(([c, count]) => (
              <option key={c} value={c}>{c} ({count})</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Voucher
          <select className="input mt-1 w-36" value={voucherFilter} onChange={(e) => setVoucherFilter(e.target.value)}>
            <option value="ALL">All</option>
            <option value="YES">Eligible (✓)</option>
            <option value="NO">Not eligible (—)</option>
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Discount
          <select className="input mt-1 w-36" value={discountFilter} onChange={(e) => setDiscountFilter(e.target.value)}>
            <option value="ALL">All</option>
            <option value="YES">Eligible (✓)</option>
            <option value="NO">Not eligible (—)</option>
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Status
          <select className="input mt-1 w-32" value={activeFilter} onChange={(e) => setActiveFilter(e.target.value)}>
            <option value="ALL">All</option>
            <option value="YES">Active</option>
            <option value="NO">Inactive</option>
          </select>
        </label>
        {hasFilters && (
          <button type="button" className="btn btn-ghost" onClick={resetFilters}>
            <RotateCcw className="h-4 w-4" />Reset
          </button>
        )}
        <button className="btn btn-primary ml-auto" onClick={() => setForm({ ...empty })}>
          <Plus className="h-4 w-4" />New item
        </button>
      </div>

      <div className="flex items-center justify-between px-1 text-xs text-slate-500">
        <span>Showing <b>{filtered.length}</b> of <b>{items.length}</b> items</span>
        {filtered.length > 0 && (
          <button type="button" className="text-blue-600 hover:underline" onClick={toggleAllShown}>
            {allShownSelected ? 'Deselect shown' : `Select all ${filtered.length} shown`}
          </button>
        )}
      </div>

      {sel.size > 0 && (
        <div className="card flex flex-wrap items-center gap-3 border-red-200 bg-red-50 py-3">
          <div className="text-sm text-red-900"><b>{sel.size}</b> item(s) selected</div>
          <button type="button" className="btn btn-ghost py-1.5 text-xs" onClick={() => setSel(new Set())}>Clear selection</button>
          <button type="button" className="btn btn-danger ml-auto" onClick={delSelected}>
            <Trash2 className="h-4 w-4" />Delete Selected ({sel.size})
          </button>
        </div>
      )}

      {msg && <p className="rounded bg-emerald-50 p-2 text-sm text-emerald-700">{msg}</p>}
      {err && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{err}</p>}

      {form && (
        <form onSubmit={save} className="card grid grid-cols-2 gap-3 md:grid-cols-6">
          <input className="input md:col-span-2" placeholder="Name (English)" required value={form.name} onChange={(e) => set({ name: e.target.value })} />
          <input className="input font-si md:col-span-2" placeholder="නම (සිංහල)" value={form.name_si || ''} onChange={(e) => set({ name_si: e.target.value })} />
          <input className="input" list="cat-list" placeholder="Category" required value={form.category} onChange={(e) => set({ category: e.target.value })} />
          <datalist id="cat-list">{categories.map(([c]) => <option key={c} value={c} />)}</datalist>
          <input className="input" type="number" min="0" step="0.01" placeholder="Price" required value={form.price} onChange={(e) => set({ price: e.target.value })} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!form.voucher_eligible} onChange={(e) => set({ voucher_eligible: e.target.checked })} />Voucher eligible</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!form.discount_eligible} onChange={(e) => set({ discount_eligible: e.target.checked })} />Discount eligible</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!form.active} onChange={(e) => set({ active: e.target.checked })} />Active</label>
          <div className="col-span-2 flex gap-2 md:col-span-3 md:justify-end">
            <button className="btn btn-success"><Save className="h-4 w-4" />Save</button>
            <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}><X className="h-4 w-4" />Cancel</button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b bg-slate-50">
            <tr>
              <th className="th w-10">
                <input type="checkbox" checked={allShownSelected} onChange={toggleAllShown} title="Select all shown" />
              </th>
              <th className="th">Item</th>
              <th className="th">Category</th>
              <th className="th text-right">Price</th>
              <th className="th text-center">Voucher</th>
              <th className="th text-center">Discount</th>
              <th className="th">Active</th>
              <th className="th" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {filtered.length === 0 && (
              <tr>
                <td colSpan="8" className="td py-8 text-center text-slate-400">No matching items.</td>
              </tr>
            )}
            {filtered.map((it) => (
              <tr key={it.id} className={`${it.active ? '' : 'text-slate-400'} ${sel.has(it.id) ? 'bg-blue-50/60' : ''}`}>
                <td className="td">
                  <input type="checkbox" checked={sel.has(it.id)} onChange={() => toggle(it.id)} />
                </td>
                <td className="td">{it.name} {it.name_si && <span className="font-si text-slate-400">· {it.name_si}</span>}</td>
                <td className="td">{catLabel(it.category)}</td>
                <td className="td text-right">{money(it.price)}</td>
                <td className="td text-center">{it.voucher_eligible ? '✓' : '—'}</td>
                <td className="td text-center">{it.discount_eligible ? '✓' : '—'}</td>
                <td className="td">{it.active ? 'Yes' : 'No'}</td>
                <td className="td whitespace-nowrap text-right">
                  <button className="btn btn-ghost px-2 py-1" onClick={() => setForm({ ...it, voucher_eligible: !!it.voucher_eligible, discount_eligible: !!it.discount_eligible, active: !!it.active })}><Pencil className="h-4 w-4" /></button>{' '}
                  <button className="btn btn-ghost px-2 py-1 text-red-600" onClick={() => del(it)}><Trash2 className="h-4 w-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
