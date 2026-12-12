import { useEffect, useState } from 'react';
import { money } from '../utils/format';

const ok = 'border-blue-200 bg-blue-50 hover:bg-blue-100';
const no = 'border-amber-200 bg-amber-50 hover:bg-amber-100';

// One-click tiles: tap an item to add it (tap again to add more).
export default function QuickAdd({ items = [], onAdd, lines }) {
  const [cat, setCat] = useState('ALL');

  const cats = [...new Set(items.map((i) => i.category))].sort();
  useEffect(() => {
    if (cat !== 'ALL' && !cats.includes(cat)) setCat('ALL');
  }, [cat, cats]);

  const shownRaw = cat === 'ALL' ? items : items.filter((i) => i.category === cat);
  // Cheapest first; same price -> by name
  const shown = [...shownRaw].sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));
  const inCart = (id) => lines.filter((l) => l.item_id === id).reduce((a, l) => a + l.qty, 0);

  return (
    <div className="card">
      <div className="mb-3 flex flex-wrap gap-1.5 border-b border-slate-100 pb-3">
        {['ALL', ...cats].map((c) => (
          <button key={c} onClick={() => setCat(c)}
            className={`rounded-full px-3 py-1.5 text-[13px] font-medium ${cat === c ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
            {c === 'ALL' ? 'All' : c}
          </button>
        ))}
      </div>
      <div className="grid max-h-[72vh] grid-cols-2 gap-2.5 overflow-y-auto sm:grid-cols-3 xl:grid-cols-4">
        {shown.map((it) => {
          const n = inCart(it.id);
          return (
            <button key={it.id} type="button"
              onClick={() => onAdd({ item_id: it.id, name: it.name, category: it.category, unit_price: it.price, qty: 1, voucher_eligible: !!it.voucher_eligible, discount_eligible: !!it.discount_eligible })}
              className={`relative rounded-md border px-3 py-3 text-left text-sm transition active:scale-95 ${it.voucher_eligible ? ok : no}`}>
              {n > 0 && <span className="absolute -right-1.5 -top-1.5 rounded-full bg-blue-600 px-1.5 text-[10px] font-bold text-white">{n}</span>}
              <div className="line-clamp-2 font-medium leading-tight">{it.name}</div>
              <div className="mt-0.5 font-semibold text-slate-700">{money(it.price)}</div>
            </button>
          );
        })}
        {shown.length === 0 && <p className="col-span-full py-4 text-center text-xs text-slate-400">No items in this category.</p>}
      </div>
    </div>
  );
}
