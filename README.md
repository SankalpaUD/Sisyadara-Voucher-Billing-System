# Thushara Stores POS & Shishyadhara Voucher Billing

Offline localhost POS for **Thushara Stores / තුෂාරා ස්ටෝර්ස්** — A5 bill printing, Rs. 6,000 Shishyadhara voucher (with split cash payment), and voucher reimbursement tracking.

## Requirements
- Windows PC, [Node.js](https://nodejs.org) 18+ (LTS). Internet is only needed once, for installation.

## First-time setup
```bat
npm run install:all
npm run build
```
(`start-pos.bat` also builds automatically if `client/dist` is missing.)

## Daily use
Double-click **`start-pos.bat`**. It starts the server and opens <http://localhost:5000>. Keep the black window open during shop hours; close it to stop.

- **Billing** – press `F2` to search items; `↑ ↓ Enter` adds. Choose *Cash*, *Voucher* or *Split*.
  - *Voucher*: whole bill goes on the voucher (must be ≤ balance, default Rs. 6,000).
  - *Split*: voucher takes the balance (or the amount you type); the rest is cash, with change calculation.
  - Non-school items (`Other`) trigger a warning and block saving a voucher bill until removed.
  - The 15 % promotion is a toggle; it applies only to discount-eligible items (untick per line if needed).
  - **Save & Print A5 Bill** saves, then opens the print dialog.
- **Vouchers** – list PENDING / RECEIVED voucher bills; tick bills, enter deposit date + bank reference, **Mark as RECEIVED** after the 2-weekly deposit. **Export CSV** for bank reconciliation (opens in Excel).
- **History** – bills per day, daily closing summary, reprint, void (with reason; settled voucher bills cannot be voided).
- **Catalog** – add/edit items, categories, voucher & discount eligibility.

## Printer settings (important for the voucher photo)
In the print dialog (Chrome/Edge): Paper size **A4**, Margins **Default**, Scale **100 %** (not "Fit to page"), turn **Headers and footers OFF**. The bill prints at full A4 width, enlarged and not shrunk. Sinhala text uses the Windows fonts *Nirmala UI* / *Iskoola Pota*, so no internet is needed.

## Backups
Double-click **`backup-db.bat`** (or the *Backup* button in the app) — a safe copy is written to `backups/thushara-YYYYMMDD-HHMMSS.db` even while the app runs. Copy that folder to a USB drive regularly. To restore: stop the server, replace `server/data/thushara.db` with a backup (delete `thushara.db-wal` / `-shm` files).

## Editing shop details
Edit `server/config/shopConfig.js` (name, address, BR No, phones, default discount, voucher limit) and restart.

## Development
```bat
npm run dev    :: API on :5000, Vite on :5173 (proxies /api)
```

## Data & notes
- Database: `server/data/thushara.db` (SQLite, WAL mode, foreign keys ON).
- Bill numbers are sequential per year (`TS-2026-0001`), generated atomically.
- Server listens on `127.0.0.1` only (not exposed to the network).
- Totals are always recalculated and validated on the server.
