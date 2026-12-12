import { useEffect, useState } from 'react';
import { ShoppingCart, Ticket, History, Package, DatabaseBackup } from 'lucide-react';
import { api } from './api/api';
import BillingPage from './pages/BillingPage';
import VouchersPage from './pages/VouchersPage';
import HistoryPage from './pages/HistoryPage';
import ItemsPage from './pages/ItemsPage';

const TABS = [
  { id: 'billing', label: 'Billing', icon: ShoppingCart },
  { id: 'vouchers', label: 'Vouchers', icon: Ticket },
  { id: 'history', label: 'History', icon: History },
  { id: 'catalog', label: 'Catalog', icon: Package },
];

export default function App() {
  const [tab, setTab] = useState('billing');
  const [config, setConfig] = useState(null);
  const [pendingOpen, setPendingOpen] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    api.config().then(setConfig).catch((e) => setError(e.message));
  }, []);

  const backup = async () => {
    try { const r = await api.backup(); setNote('Backup saved: ' + r.path); } catch (e) { setNote(e.message); }
    setTimeout(() => setNote(''), 6000);
  };

  if (error) return <div className="p-8 text-red-700">{error}</div>;
  if (!config) return <div className="p-8 text-slate-500">Loading…</div>;

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-30 flex items-center gap-6 bg-slate-900 px-4 py-2 text-white">
        <div className="leading-tight">
          <div className="font-si text-base font-bold">{config.shopNameSi}</div>
          <div className="text-xs text-slate-400">{config.shopNameEn} POS</div>
        </div>
        <nav className="flex gap-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 rounded-md px-3 py-2 text-sm ${tab === id ? 'bg-blue-600' : 'text-slate-300 hover:bg-slate-800'}`}>
              <Icon className="h-4 w-4" />{label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-xs">
          {note && <span className="text-emerald-300">{note}</span>}
          <button onClick={backup} className="flex items-center gap-1 text-slate-300 hover:text-white"><DatabaseBackup className="h-4 w-4" />Backup</button>
        </div>
      </header>
      {/* Billing stays mounted so an in-progress bill isn't lost when switching tabs */}
      <div hidden={tab !== 'billing'}>
        <BillingPage
          config={config}
          active={tab === 'billing'}
          pendingOpen={pendingOpen}
          onHandledOpen={() => setPendingOpen(null)}
        />
      </div>
      {tab === 'vouchers' && <VouchersPage />}
      {tab === 'history' && (
        <HistoryPage
          config={config}
          onEditBill={(bill) => {
            setPendingOpen({ type: 'bill', bill });
            setTab('billing');
          }}
          onCopyBill={(bill) => {
            setPendingOpen({ type: 'copy', bill });
            setTab('billing');
          }}
          onOpenDraft={(draft) => {
            setPendingOpen({ type: 'draft', draft });
            setTab('billing');
          }}
        />
      )}
      {tab === 'catalog' && <ItemsPage />}
    </div>
  );
}
