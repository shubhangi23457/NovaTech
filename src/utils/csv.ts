import type { SellerOrder } from '../types/seller';

export type CsvValue = string | number | null | undefined;

// A cell that starts with = + - @ (or a tab / carriage return) can run as a formula when opened in Excel.
const FORMULA_START = /^[=+\-@\t\r]/;

/** One safe CSV cell: quotes/commas/newlines escaped, and formula-looking text defused with a leading '. */
export function csvCell(value: CsvValue): string {
  let text = value == null ? '' : String(value);
  if (typeof value === 'string' && FORMULA_START.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: string[], rows: CsvValue[][]): string {
  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function ordersToCsv(orders: SellerOrder[]): string {
  return toCsv(
    ['Order ID', 'Date', 'Customer', 'Email', 'Items', 'Total (INR)', 'Status', 'Payment'],
    orders.map((o) => [o.id, o.date, o.customerName, o.customerEmail, o.items.map((i) => `${i.name} x${i.quantity}`).join('; '), o.total, o.status, o.payment])
  );
}

/** Starts a browser download of `text` (a BOM is added so Excel reads ₹ and accents correctly). */
export function downloadTextFile(filename: string, text: string, mime = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
