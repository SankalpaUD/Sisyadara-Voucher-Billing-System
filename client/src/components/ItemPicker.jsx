import { forwardRef, useEffect, useRef, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { money, catLabel } from '../utils/format';

const ItemPicker = forwardRef(function ItemPicker({ items = [], onAdd }, inputRef) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [manual, setManual] = useState(false);
  const [m, setM] = useState({ name: '', price: '', qty: 1, category: '', voucher: true, discount: true });
  const [err, setErr] = useState('');
  const boxRef = useRef(null);

  useEffect(() => {
    const h = (e) => boxRef.current && !boxRef.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const ql = q.trim().toLowerCase();
  const matches = (ql ? items.filter((i) => i.name.toLowerCase().includes(ql) || (i.name_si || '').includes(q.trim())) : items).slice(0, 8);

  const pick = (it) => {
    onAdd({
      item_id: it.id,
      name: it.name,
      category: it.category,
      unit_price: it.price,
      qty: 1,
      voucher_eligible: !!it.voucher_eligible,
      discount_eligible: !!it.discount_eligible,
    });
    setQ('');
    setOpen(false);
    setHi(0);
  };

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, matches.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter' && matches[hi]) { e.preventDefault(); pick(matches[hi]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  const addManual = (e) => {
    e.preventDefault();
    const price = Number(m.price);
    const qty = Number(m.qty);
    const category = m.category.trim() || 'Other';
    if (!m.name.trim() || !(price >= 0) || m.price === '' || !(qty > 0)) { setErr('Enter name, price and quantity.'); return; }
    setErr('');
    onAdd({
      item_id: null,
      name: m.name.trim(),
      category,
      unit_price: price,
      qty,
      voucher_eligible: m.voucher,
      discount_eligible: m.discount,
    });
    setM({ ...m, name: '', price: '', qty: 1 });
  };

  return (
    <div className="card" ref={boxRef}>
      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          ref={inputRef}
          className="input pl-9"
          placeholder="Search item (English / සිංහල) — ↑↓ then Enter to add  [F2]"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
        />
        {open && matches.length > 0 && (
          <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-md border border-slate-200 bg-white shadow-lg">
            {matches.map((it, i) => (
              <li
                key={it.id}
                onMouseDown={(e) => { e.preventDefault(); pick(it); }}
                onMouseEnter={() => setHi(i)}
                className={`flex cursor-pointer items-center justify-between px-3 py-2 text-sm ${i === hi ? 'bg-blue-50' : ''}`}
              >
                <span>
                  {it.name} {it.name_si && <span className="font-si text-slate-400">· {it.name_si}</span>}
                  {it.category && (
                    <span className={`ml-2 rounded px-1.5 text-[10px] ${it.voucher_eligible ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                      {catLabel(it.category)}
                    </span>
                  )}
                </span>
                <b>{money(it.price)}</b>
              </li>
            ))}
          </ul>
        )}
      </div>

      <button type="button" className="mt-2 text-xs text-blue-600 hover:underline" onClick={() => setManual((v) => !v)}>
        {manual ? '− Hide' : '+ Add'} manual / ad-hoc item
      </button>
      {manual && (
        <form onSubmit={addManual} className="mt-2 grid grid-cols-12 gap-2">
          <input className="input col-span-4" placeholder="Item name" value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} />
          <input
            className="input col-span-3"
            list="billing-cat-list"
            placeholder="Category"
            value={m.category}
            onChange={(e) => {
              const cat = e.target.value;
              const noDisc = /^(water bottle|school bags|uniform)$/i.test(cat.trim());
              setM({ ...m, category: cat, ...(noDisc ? { discount: false } : {}) });
            }}
          />
          <datalist id="billing-cat-list">{[...new Set(items.map((i) => i.category))].sort().map((c) => <option key={c} value={c} />)}</datalist>
          <input className="input col-span-2" type="number" min="0" step="0.01" placeholder="Price" value={m.price} onChange={(e) => setM({ ...m, price: e.target.value })} />
          <input className="input col-span-1" type="number" min="0.01" step="any" value={m.qty} onChange={(e) => setM({ ...m, qty: e.target.value })} />
          <div className="col-span-12 flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={m.voucher} onChange={(e) => setM({ ...m, voucher: e.target.checked })} />Voucher eligible</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={m.discount} onChange={(e) => setM({ ...m, discount: e.target.checked })} />Discount eligible</label>
          </div>
          <button className="btn btn-primary col-span-2"><Plus className="h-4 w-4" />Add</button>
        </form>
      )}
      {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
    </div>
  );
});

export default ItemPicker;
