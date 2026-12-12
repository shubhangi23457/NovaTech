import { readPlatformData } from './platformStore.js';
import { readSellerData } from './sellerService.js';
import { storage, userKey } from '../utils/storage.js';
import { downloadCsv, downloadPdf, downloadXlsx } from '../utils/exportFiles.js';

export const REPORT_TYPES = [
  { id: 'sales', label: 'Sales Report' },
  { id: 'revenue', label: 'Revenue Report' },
  { id: 'customers', label: 'Customer Report' },
  { id: 'sellers', label: 'Seller Report' },
  { id: 'product_performance', label: 'Product Performance Report' },
  { id: 'inventory', label: 'Inventory Report' },
  { id: 'orders', label: 'Order Report' },
  { id: 'refunds', label: 'Refund Report' },
];

export function collectAllCustomerOrders() {
  const users = storage.get('novatech-users', []);
  const byOrderId = new Map();
  if (Array.isArray(users)) {
    for (const u of users) {
      if (!u?.id) continue;
      const list = storage.get(userKey(u.id, 'orders'), []);
      if (!Array.isArray(list)) continue;
      for (const o of list) {
        if (!o?.id) continue;
        byOrderId.set(o.id, { ...o, userId: u.id, customerName: u.name, customerEmail: u.email });
      }
    }
  }
  // Merge seller orders not already captured (e.g. demo/sample orders)
  const sellerOrders = readSellerData().orders || [];
  for (const so of sellerOrders) {
    if (!so?.id || byOrderId.has(so.id)) continue;
    byOrderId.set(so.id, { ...so, paymentMethod: so.payment });
  }
  return [...byOrderId.values()];
}

const inDateRange = (dateStr, from, to) => {
  const day = String(dateStr || '').slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
};

export function generateReport(type, { from = '', to = '' } = {}) {
  const platform = readPlatformData();
  const sellerData = readSellerData();
  const users = Array.isArray(storage.get('novatech-users', [])) ? storage.get('novatech-users', []) : [];
  const orders = collectAllCustomerOrders().filter((o) => inDateRange(o.date, from, to));

  switch (type) {
    case 'sales': {
      const byDay = new Map();
      orders.forEach((o) => {
        const d = String(o.date || '').slice(0, 10);
        const cur = byDay.get(d) || { date: d, count: 0, net: 0, discount: 0 };
        cur.count += 1;
        if (o.status !== 'Cancelled') {
          cur.net += Number(o.total || 0);
          cur.discount += Number(o.discount || 0);
        }
        byDay.set(d, cur);
      });
      const rows = [...byDay.values()].sort((a, b) => b.date.localeCompare(a.date));
      return {
        title: 'NovaTech Sales Report',
        headers: ['Date', 'Orders', 'Net Sales (INR)', 'Discounts (INR)'],
        rows: rows.map((r) => [r.date, r.count, Math.round(r.net), Math.round(r.discount)]),
      };
    }

    case 'revenue': {
      const byMonth = new Map();
      orders.forEach((o) => {
        const m = String(o.date || '').slice(0, 7) || 'Unknown';
        const cur = byMonth.get(m) || { month: m, orders: 0, gross: 0, discounts: 0, net: 0 };
        cur.orders += 1;
        if (o.status !== 'Cancelled') {
          cur.gross += Number(o.subtotal ?? o.total ?? 0);
          cur.discounts += Number(o.discount || 0);
          cur.net += Number(o.total || 0);
        }
        byMonth.set(m, cur);
      });
      const rows = [...byMonth.values()].sort((a, b) => b.month.localeCompare(a.month));
      return {
        title: 'NovaTech Revenue Report',
        headers: ['Month', 'Orders', 'Gross (INR)', 'Discounts (INR)', 'Net Revenue (INR)'],
        rows: rows.map((r) => [r.month, r.orders, Math.round(r.gross), Math.round(r.discounts), Math.round(r.net)]),
      };
    }

    case 'customers': {
      return {
        title: 'NovaTech Customer Analytics Report',
        headers: ['Name', 'Email', 'Joined', 'Orders', 'Total Spend (INR)'],
        rows: users.map((u) => {
          const uo = (storage.get(userKey(u.id, 'orders'), []) || []).filter((o) => inDateRange(o.date, from, to));
          const spend = uo.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + Number(o.total || 0), 0);
          return [u.name, u.email, String(u.createdAt || '').slice(0, 10), uo.length, Math.round(spend)];
        }),
      };
    }

    case 'sellers': {
      return {
        title: 'NovaTech Seller Report',
        headers: ['Business', 'Contact', 'Email', 'Category', 'Status', 'Products', 'Orders', 'Sales (INR)'],
        rows: sellerData.sellers.map((s) => {
          const sp = sellerData.products.filter((p) => p.sellerId === s.userId);
          const so = sellerData.orders.filter((o) => o.sellerId === s.userId && inDateRange(o.date, from, to));
          const rev = so.filter((o) => o.status !== 'Cancelled').reduce((sum, o) => sum + Number(o.total || 0), 0);
          return [s.business, s.contact, s.email, s.category, s.status, sp.length, so.length, Math.round(rev)];
        }),
      };
    }

    case 'product_performance': {
      const perf = new Map();
      orders.filter((o) => o.status !== 'Cancelled').forEach((o) => {
        (o.items || []).forEach((it) => {
          const id = String(it.productId || it.id || it.name);
          const cur = perf.get(id) || { id, name: it.name, units: 0, revenue: 0 };
          cur.units += Number(it.quantity || 1);
          cur.revenue += Number(it.price || 0) * Number(it.quantity || 1);
          perf.set(id, cur);
        });
      });
      const rows = [...perf.values()].sort((a, b) => b.revenue - a.revenue);
      return {
        title: 'NovaTech Product Performance Report',
        headers: ['Product ID', 'Product Name', 'Units Sold', 'Revenue (INR)'],
        rows: rows.map((r) => [r.id, r.name, r.units, Math.round(r.revenue)]),
      };
    }

    case 'inventory': {
      return {
        title: 'NovaTech Inventory Report',
        headers: ['Product ID', 'Name', 'Category', 'Brand', 'Price (INR)', 'Stock', 'Type'],
        rows: sellerData.products.map((p) => [
          p.id, p.name, p.category, p.brand || '-', Math.round(Number(p.price || 0)), Number(p.stock || 0), p.sample ? 'Sample' : 'Listed',
        ]),
      };
    }

    case 'refunds': {
      const rets = platform.returns.filter((r) => inDateRange(r.createdAt, from, to));
      return {
        title: 'NovaTech Return & Refund Report',
        headers: ['Return ID', 'Order ID', 'Customer', 'Reason', 'Status', 'Refund Status', 'Amount (INR)', 'Date'],
        rows: rets.map((r) => [
          r.id, r.orderId, r.customerName || '-', r.reason, r.status, r.refundStatus, Math.round(r.refundAmount || 0), String(r.createdAt || '').slice(0, 10),
        ]),
      };
    }

    case 'orders':
    default: {
      return {
        title: 'NovaTech Order Report',
        headers: ['Order ID', 'Date', 'Customer', 'Status', 'Payment', 'Total (INR)'],
        rows: orders.map((o) => [
          o.id, o.date, o.customerName || '-', o.status, o.paymentMethod || o.payment || '-', Math.round(Number(o.total || 0)),
        ]),
      };
    }
  }
}

export function exportReportFile(type, format, filters = {}) {
  const { title, headers, rows } = generateReport(type, filters);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `novatech-${type}-report-${dateStamp}`;
  const subtitle = `Generated ${dateStamp}${filters.from ? ` | From ${filters.from}` : ''}${filters.to ? ` | To ${filters.to}` : ''}`;

  if (format === 'xlsx') downloadXlsx(`${filename}.xlsx`, title, headers, rows);
  else if (format === 'pdf') downloadPdf(`${filename}.pdf`, title, subtitle, headers, rows);
  else downloadCsv(`${filename}.csv`, headers, rows);
}
