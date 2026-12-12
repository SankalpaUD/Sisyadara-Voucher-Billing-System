const BASE = '/api';

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the POS server. Is it running?');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const qs = (o = {}) => {
  const p = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => v !== undefined && v !== null && v !== '' && p.set(k, v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const api = {
  config: () => request('/system/config'),
  backup: () => request('/system/backup', { method: 'POST' }),

  items: (params) => request('/items' + qs(params)),
  createItem: (b) => request('/items', { method: 'POST', body: b }),
  updateItem: (id, b) => request(`/items/${id}`, { method: 'PUT', body: b }),
  deleteItem: (id) => request(`/items/${id}`, { method: 'DELETE' }),
  deleteItems: (ids) => request('/items/delete', { method: 'POST', body: { ids } }),

  createBill: (b) => request('/bills', { method: 'POST', body: b }),
  updateBill: (id, b) => request(`/bills/${id}`, { method: 'PUT', body: b }),
  bills: (params) => request('/bills' + qs(params)),
  bill: (id) => request(`/bills/${id}`),
  voidBill: (id, reason) => request(`/bills/${id}/void`, { method: 'POST', body: { reason } }),
  deleteBill: (id) => request(`/bills/${id}`, { method: 'DELETE' }),
  deleteBills: (ids) => request('/bills/delete', { method: 'POST', body: { ids } }),
  dailySummary: (date) => request('/bills/summary' + qs({ date })),

  drafts: () => request('/drafts'),
  saveDraft: (b) => request('/drafts', { method: 'POST', body: b }),
  deleteDraft: (id) => request(`/drafts/${id}`, { method: 'DELETE' }),
  deleteDrafts: (ids) => request('/drafts/delete', { method: 'POST', body: { ids } }),

  voucherSummary: () => request('/vouchers/summary'),
  vouchers: (params) => request('/vouchers' + qs(params)),
  settle: (b) => request('/vouchers/settle', { method: 'POST', body: b }),
  unsettle: (ids) => request('/vouchers/unsettle', { method: 'POST', body: { ids } }),
  deleteVoucher: (id) => request(`/vouchers/${id}`, { method: 'DELETE' }),
  deleteVouchers: (ids) => request('/vouchers/delete', { method: 'POST', body: { ids } }),
  voucherCsvUrl: (params) => `${BASE}/vouchers/export.csv${qs(params)}`,
};
