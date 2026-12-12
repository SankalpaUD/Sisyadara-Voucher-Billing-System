import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { money, formatDateTime, formatDate } from '../utils/format';

// Adaptive tiers so short bills print large & bold on A4 while long bills tighten cleanly to fit 1 page.
function getLayoutTier(count) {
  if (count <= 12) {
    return {
      fontSize: 15,
      lineHeight: 1.3,
      titleSi: 29,
      titleEn: 22,
      metaFont: 15.5,
      cellPad: '4px 6px',
      totalsFont: 16,
      grandFont: 20,
      sigHeight: 150,
      sideBySideFooter: false,
      sectionGap: 8,
    };
  }
  if (count <= 22) {
    return {
      fontSize: 12.5,
      lineHeight: 1.22,
      titleSi: 24,
      titleEn: 18,
      metaFont: 13,
      cellPad: '2.5px 5px',
      totalsFont: 13.5,
      grandFont: 17,
      sigHeight: 120,
      sideBySideFooter: false,
      sectionGap: 6,
    };
  }
  return {
    fontSize: 11,
    lineHeight: 1.15,
    titleSi: 20,
    titleEn: 15.5,
    metaFont: 11.5,
    cellPad: '1.5px 4px',
    totalsFont: 12,
    grandFont: 15,
    sigHeight: 105,
    sideBySideFooter: true,
    sectionGap: 4,
  };
}

// Hidden offscreen on screen; shown alone on A4 portrait when printing and guaranteed to fit 1 page.
export default function BillPrintA5({ bill, config }) {
  const receiptRef = useRef(null);
  const rulerRef = useRef(null);
  const root = document.getElementById('print-root');

  useLayoutEffect(() => {
    const el = receiptRef.current;
    const ruler = rulerRef.current;
    if (!el || !ruler || !bill) return;
    el.style.zoom = '1';
    const maxPx = ruler.offsetHeight;
    const actualPx = el.offsetHeight;
    if (maxPx > 0 && actualPx > maxPx) {
      const z = Math.max(0.45, Math.floor((maxPx / actualPx) * 97) / 100);
      el.style.zoom = String(z);
    }
  });

  if (!bill || !config || !root) return null;
  const isVoid = bill.status === 'VOID';
  const hasVoucher = bill.voucher_amount > 0;
  const rows = bill.items.map((it) => {
    const disc = it.discount_amount / it.qty;
    return { ...it, disc, net: it.unit_price - disc };
  });
  const hasPctDisc = bill.items.some((it) => it.discount_applied && it.discount_amount > 0);
  const hasCustomDisc = bill.items.some((it) => !it.discount_applied && it.discount_amount > 0);
  const discLabel = hasPctDisc && !hasCustomDisc && bill.discount_percent > 0 ? `Discount (${bill.discount_percent}%)` : 'Discount';

  const t = getLayoutTier(rows.length);
  const cell = { padding: t.cellPad };

  const totalsTable = (
    <table style={{ fontSize: t.totalsFont }}>
      <tbody>
        <tr>
          <td style={{ ...cell, textAlign: 'right' }}>Sub Total</td>
          <td style={{ ...cell, width: 145, textAlign: 'right' }}>{money(bill.subtotal)}</td>
        </tr>
        {bill.discount_total > 0 && (
          <tr>
            <td style={{ ...cell, textAlign: 'right' }}>{discLabel}</td>
            <td style={{ ...cell, textAlign: 'right' }}>- {money(bill.discount_total)}</td>
          </tr>
        )}
        <tr style={{ fontSize: t.grandFont, fontWeight: 800 }}>
          <td style={{ ...cell, textAlign: 'right' }}>GRAND TOTAL</td>
          <td style={{ ...cell, textAlign: 'right' }}>{money(bill.grand_total)}</td>
        </tr>
        {hasVoucher && (
          <tr style={{ fontWeight: 700 }}>
            <td style={{ ...cell, textAlign: 'right' }}>Shishyadhara Voucher Amount</td>
            <td style={{ ...cell, textAlign: 'right' }}>{money(bill.voucher_amount)}</td>
          </tr>
        )}
        {bill.cash_paid > 0 && (
          <tr style={{ fontWeight: 700 }}>
            <td style={{ ...cell, textAlign: 'right' }}>Cash Paid</td>
            <td style={{ ...cell, textAlign: 'right' }}>{money(bill.cash_paid)}</td>
          </tr>
        )}
      </tbody>
    </table>
  );

  return createPortal(
    <>
      {/* 270mm = A4 height (297mm) minus @page margins (16mm) minus 11mm printer safety cushion */}
      <div ref={rulerRef} className="print-ruler" style={{ height: '270mm', width: 1 }} />
      <div ref={receiptRef} className="a5-receipt" style={{ fontSize: t.fontSize, lineHeight: t.lineHeight }}>
        {isVoid && (
          <div style={{ position: 'absolute', top: '35%', left: 0, right: 0, textAlign: 'center', fontSize: 76, fontWeight: 900, color: '#999', transform: 'rotate(-20deg)', opacity: 0.5 }}>
            VOID
          </div>
        )}
        <div style={{ textAlign: 'center', borderBottom: '2px solid #000', paddingBottom: t.sectionGap }}>
          <div className="font-si" style={{ fontSize: t.titleSi, fontWeight: 800 }}>{config.shopNameSi}</div>
          <div style={{ fontSize: t.titleEn, fontWeight: 800, letterSpacing: 1 }}>{config.shopNameEn.toUpperCase()}</div>
          <div className="font-si">{config.addressSi}</div>
          <div>{config.addressEn}</div>
          <div>
            <b>BR No:</b> {config.brNo} &nbsp;|&nbsp; <b>Tel:</b> {config.phones.join(' / ')}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', margin: `${t.sectionGap}px 0`, fontSize: t.metaFont }}>
          <div>
            <div><b>Bill No:</b> {bill.bill_number}</div>
            {bill.customer_name && <div><b>Customer:</b> {bill.customer_name}</div>}
            {bill.voucher_ref && <div><b>Voucher Ref:</b> {bill.voucher_ref}</div>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div><b>Date:</b> {formatDate(bill.created_at)}</div>
            <div><b>Time:</b> {formatDateTime(bill.created_at).split(',').pop()}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style={{ ...cell, width: 28 }}>#</th>
              <th style={{ ...cell, textAlign: 'left' }}>Item</th>
              <th style={{ ...cell, width: 78, textAlign: 'right' }}>Price</th>
              <th style={{ ...cell, width: 38 }}>Qty</th>
              <th style={{ ...cell, width: 70, textAlign: 'right' }}>Disc.</th>
              <th style={{ ...cell, width: 82, textAlign: 'right' }}>Net Price</th>
              <th style={{ ...cell, width: 92, textAlign: 'right' }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((it, i) => (
              <tr key={it.id}>
                <td style={{ ...cell, textAlign: 'center' }}>{i + 1}</td>
                <td style={cell}>{it.name}</td>
                <td style={{ ...cell, textAlign: 'right' }}>{it.unit_price.toFixed(2)}</td>
                <td style={{ ...cell, textAlign: 'center' }}>{it.qty}</td>
                <td style={{ ...cell, textAlign: 'right' }}>{it.disc ? it.disc.toFixed(2) : '-'}</td>
                <td style={{ ...cell, textAlign: 'right' }}>{it.net.toFixed(2)}</td>
                <td style={{ ...cell, textAlign: 'right' }}>{it.line_total.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {t.sideBySideFooter ? (
          <div style={{ display: 'flex', gap: 10, marginTop: t.sectionGap + 2, alignItems: 'flex-start' }}>
            <div style={{ flex: '0 0 42%' }}>
              <div style={{ border: '1.5px solid #000', height: t.sigHeight, padding: 5, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <b>Signature &amp; Seal</b>
                <span style={{ fontSize: Math.max(9, t.fontSize - 2) }}>Authorized signature / shop seal</span>
              </div>
              {hasVoucher && (
                <div style={{ marginTop: 3, fontSize: Math.max(9.5, t.fontSize - 1) }}>
                  Paid via Shishyadhara School Voucher{bill.payment_method === 'SPLIT' ? ' + Cash (Split)' : ''}.
                </div>
              )}
              <div style={{ marginTop: 3, fontSize: Math.max(9, t.fontSize - 1.5) }}>
                Thank you! ස්තූතියි! · Goods once sold are not returnable without this bill.
              </div>
            </div>
            <div style={{ flex: 1 }}>{totalsTable}</div>
          </div>
        ) : (
          <>
            <div style={{ marginTop: t.sectionGap }}>{totalsTable}</div>
            {hasVoucher && (
              <div style={{ marginTop: t.sectionGap, fontSize: t.fontSize - 1 }}>
                Paid via Shishyadhara School Voucher{bill.payment_method === 'SPLIT' ? ' + Cash (Split Payment)' : ''}.
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: t.sectionGap + 4, alignItems: 'stretch' }}>
              <div style={{ flex: 1, border: '1.5px solid #000', height: t.sigHeight, padding: 5, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <b>Signature &amp; Seal</b>
                <span style={{ fontSize: t.fontSize - 2 }}>Authorized signature / shop seal</span>
              </div>
              <div style={{ flex: 1, fontSize: t.fontSize - 1.5, textAlign: 'center', alignSelf: 'flex-end' }}>
                Thank you! ස්තූතියි!<br />Goods once sold are not returnable without this bill.
              </div>
            </div>
          </>
        )}
      </div>
    </>,
    root
  );
}
