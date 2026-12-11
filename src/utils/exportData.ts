import { Order, Product, StoreSettings, Withdrawal } from '../types/store';

/**
 * Neutralize spreadsheet formula injection characters (=, +, -, @, tab, CR)
 * and apply standard RFC 4180 CSV quoting.
 */
function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function triggerFileDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

export function exportOrdersCsv(orders: Order[]) {
  const headers = [
    'Order ID',
    'Date',
    'Status',
    'Customer Name',
    'Phone',
    'Region',
    'City',
    'Address',
    'GhanaPost GPS',
    'Payment Method',
    'Payment Reference',
    'Items',
    'Subtotal (GHS)',
    'Delivery (GHS)',
    'Total (GHS)',
  ];
  const rows = orders.map((o) => [
    o.id,
    o.createdAt.slice(0, 19).replace('T', ' '),
    o.status,
    o.customerName,
    o.phone,
    o.regionName,
    o.city,
    o.address,
    o.gpsCode ?? '',
    o.paymentLabel,
    o.paymentReference,
    o.items.map((it) => `${it.quantity}x ${it.name} (${it.variant})`).join('; '),
    o.subtotalGhs,
    o.deliveryFeeGhs,
    o.totalGhs,
  ]);
  const csv = [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');
  triggerFileDownload(
    `\uFEFF${csv}`,
    `shopnexa-gh-orders-${todayStamp()}.csv`,
    'text/csv;charset=utf-8',
  );
}

export function exportWithdrawalsCsv(withdrawals: Withdrawal[]) {
  const headers = [
    'Reference',
    'Date',
    'Status',
    'Method',
    'Bank',
    'Account Name',
    'Account / MoMo Number',
    'Amount (GHS)',
    'Note',
  ];
  const rows = withdrawals.map((w) => [
    w.reference,
    w.createdAt.slice(0, 19).replace('T', ' '),
    w.status,
    w.methodLabel,
    w.bankName ?? '',
    w.accountName,
    w.accountNumber,
    w.amountGhs,
    w.note ?? '',
  ]);
  const csv = [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');
  triggerFileDownload(
    `\uFEFF${csv}`,
    `shopnexa-gh-withdrawals-${todayStamp()}.csv`,
    'text/csv;charset=utf-8',
  );
}

export function exportFullBackupJson(data: {
  settings: StoreSettings;
  products: Product[];
  orders: Order[];
  withdrawals: Withdrawal[];
}) {
  const payload = {
    exportedAt: new Date().toISOString(),
    store: 'ShopNexa GH',
    ...data,
  };
  triggerFileDownload(
    JSON.stringify(payload, null, 2),
    `shopnexa-gh-backup-${todayStamp()}.json`,
    'application/json;charset=utf-8',
  );
}

export function buildWhatsAppUrl(
  rawPhone: string,
  prefillMessage = 'Hello ShopNexa GH, I need help with an order.',
): string | null {
  const digits = rawPhone.replace(/[^\d]/g, '');
  if (digits.length < 9) return null;
  let intl = digits;
  if (digits.startsWith('0') && digits.length === 10) {
    intl = `233${digits.slice(1)}`;
  }
  return `https://wa.me/${intl}?text=${encodeURIComponent(prefillMessage)}`;
}
