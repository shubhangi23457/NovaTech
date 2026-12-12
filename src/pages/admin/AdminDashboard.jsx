import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { usePlatformData } from '../../hooks/usePlatformData.js';
import { listUsers } from '../../services/authService.js';
import { updatePlatformData } from '../../services/platformStore.js';
import { deleteCoupon, saveCoupon } from '../../services/couponService.js';
import { updateFraudFlagStatus } from '../../services/fraudService.js';
import { REPORT_TYPES, collectAllCustomerOrders, exportReportFile, generateReport } from '../../services/reportService.js';
import { monthlySeries, statusCounts } from '../../services/sellerService.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatDate } from '../../utils/formatDate.js';
import { storage, userKey } from '../../utils/storage.js';
import StatCard from '../../components/seller/StatCard.jsx';
import StatusBadge from '../../components/seller/StatusBadge.jsx';
import RevenueChart from '../../components/charts/RevenueChart.jsx';
import OrdersChart from '../../components/charts/OrdersChart.jsx';
import StatusDonut from '../../components/charts/StatusDonut.jsx';
import Modal from '../../components/Modal.jsx';
import EmptyState from '../../components/EmptyState.jsx';

const TABS = [
  ['analytics', 'Customer Analytics'],
  ['fraud', 'Fraud & Activity Monitor'],
  ['payments', 'Payments & Refunds'],
  ['marketing', 'Campaigns & Coupons'],
  ['reports', 'Advanced Reports'],
];

export default function AdminDashboard() {
  useDocumentTitle('Admin Dashboard');
  const { user: adminUser } = useAuth();
  const { showToast } = useToast();
  const { data: platform } = usePlatformData();
  const [tab, setTab] = useState('analytics');
  const [users, setUsers] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  // Payment filters
  const [payStatus, setPayStatus] = useState('All');
  const [payMethod, setPayMethod] = useState('All');

  // Campaign form
  const [campForm, setCampForm] = useState({ title: '', subtitle: '', type: 'flash_sale', discountPct: '15', bannerText: '', startAt: '', endAt: '' });
  // Coupon form
  const [couponForm, setCouponForm] = useState({ code: '', type: 'percent', value: '15', minOrder: '1000', maxDiscount: '2500', firstOrderOnly: false, expiresAt: '2027-12-31', usageLimit: '200', description: '' });

  // Reports
  const [reportType, setReportType] = useState('sales');
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');

  useEffect(() => {
    listUsers().then(setUsers).catch(() => setUsers([]));
  }, []);

  const allOrders = useMemo(() => collectAllCustomerOrders(), [platform]);

  const customerAnalytics = useMemo(() => {
    const thirtyDaysAgo = Date.now() - 30 * 86400000;
    const customerRows = users.map((u) => {
      const uOrders = (storage.get(userKey(u.id, 'orders'), []) || []).filter(Boolean);
      const liveOrders = uOrders.filter((o) => o.status !== 'Cancelled');
      const totalSpend = liveOrders.reduce((s, o) => s + Number(o.total || 0), 0);
      const recentOrder = uOrders.some((o) => Date.parse(o.createdAt || o.date) >= thirtyDaysAgo);
      return {
        ...u,
        orders: uOrders,
        orderCount: uOrders.length,
        liveOrderCount: liveOrders.length,
        totalSpend,
        isActive: recentOrder || Date.parse(u.createdAt) >= thirtyDaysAgo,
        isRepeat: liveOrders.length >= 2,
        isNew: Date.parse(u.createdAt) >= thirtyDaysAgo,
      };
    });

    return {
      rows: customerRows,
      totalCustomers: customerRows.length,
      activeCustomers: customerRows.filter((c) => c.isActive).length,
      newRegistrations: customerRows.filter((c) => c.isNew).length,
      repeatCustomers: customerRows.filter((c) => c.isRepeat).length,
    };
  }, [users, allOrders]);

  const filteredPayments = useMemo(
    () => (platform.payments || []).filter((p) => (payStatus === 'All' || p.status === payStatus) && (payMethod === 'All' || p.method === payMethod)),
    [platform.payments, payStatus, payMethod]
  );

  const reportPreview = useMemo(
    () => generateReport(reportType, { from: reportFrom, to: reportTo }),
    [reportType, reportFrom, reportTo, platform]
  );

  const chartSeries = useMemo(() => monthlySeries(allOrders, 6), [allOrders]);
  const orderDonut = useMemo(() => statusCounts(allOrders), [allOrders]);

  const saveCampaign = (e) => {
    e.preventDefault();
    if (!campForm.title.trim()) { showToast('Enter a campaign title.'); return; }
    const entry = {
      id: `cmp_${Date.now().toString(36)}`,
      title: campForm.title.trim(),
      subtitle: campForm.subtitle.trim(),
      type: campForm.type,
      discountPct: Number(campForm.discountPct || 0),
      bannerText: campForm.bannerText.trim() || campForm.title.trim().toUpperCase(),
      startAt: campForm.startAt || new Date().toISOString().slice(0, 10),
      endAt: campForm.endAt || '2027-12-31',
      active: true,
      createdAt: new Date().toISOString(),
    };
    updatePlatformData((d) => ({ ...d, campaigns: [entry, ...d.campaigns] }));
    setCampForm({ title: '', subtitle: '', type: 'flash_sale', discountPct: '15', bannerText: '', startAt: '', endAt: '' });
    showToast(`Campaign “${entry.title}” created.`);
  };

  const toggleCampaign = (id) => {
    updatePlatformData((d) => ({
      ...d,
      campaigns: d.campaigns.map((c) => (c.id === id ? { ...c, active: !c.active } : c)),
    }));
  };

  const removeCampaign = (id) => {
    updatePlatformData((d) => ({ ...d, campaigns: d.campaigns.filter((c) => c.id !== id) }));
    showToast('Campaign removed.');
  };

  const handleSaveCoupon = (e) => {
    e.preventDefault();
    if (!couponForm.code.trim()) { showToast('Enter a coupon code.'); return; }
    const saved = saveCoupon(couponForm);
    if (saved) {
      showToast(`Coupon ${saved.code} saved.`);
      setCouponForm({ code: '', type: 'percent', value: '15', minOrder: '1000', maxDiscount: '2500', firstOrderOnly: false, expiresAt: '2027-12-31', usageLimit: '200', description: '' });
    }
  };

  const openFlags = (platform.fraudFlags || []).filter((f) => f.status === 'Open').length;

  return (
    <div className="section-wrap product-page-wrap">
      <div className="section-heading" style={{ marginBottom: 20 }}>
        <div>
          <p className="eyebrow"><span></span> Admin Control Center</p>
          <h2>Platform Operations &amp; Analytics</h2>
        </div>
        <Link to="/seller/dashboard/users" className="button button-outline">Manage Sellers &amp; Users</Link>
      </div>

      <div className="tabs" role="tablist" aria-label="Admin dashboard sections" style={{ marginBottom: 20 }}>
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`tab ${tab === id ? 'active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}{id === 'fraud' && openFlags > 0 ? ` (${openFlags})` : ''}
          </button>
        ))}
      </div>

      {tab === 'analytics' && (
        <div style={{ display: 'grid', gap: 20 }}>
          <div className="stat-grid">
            <StatCard icon="👥" label="Registered customers" value={customerAnalytics.totalCustomers} note="Accounts in this browser" />
            <StatCard icon="⚡" label="Active customers" value={customerAnalytics.activeCustomers} note="Active in last 30 days" />
            <StatCard icon="🆕" label="New registrations" value={customerAnalytics.newRegistrations} note="Joined in last 30 days" />
            <StatCard icon="🔁" label="Repeat customers" value={customerAnalytics.repeatCustomers} note="2+ non-cancelled orders" />
          </div>

          <div className="chart-grid">
            <div className="box"><h4>Platform Revenue</h4><RevenueChart data={chartSeries} /></div>
            <div className="box"><h4>Order Volume</h4><OrdersChart data={chartSeries} /></div>
            <div className="box"><h4>Orders by Status</h4><StatusDonut counts={orderDonut} /></div>
          </div>

          <section className="box">
            <h3>Customer Activity &amp; Purchase History</h3>
            {customerAnalytics.rows.length === 0 ? (
              <EmptyState title="No customers registered yet" />
            ) : (
              <div className="table-scroll">
                <table className="data-table" data-testid="admin-customers-table">
                  <thead><tr><th>Customer</th><th>Email</th><th>Joined</th><th>Orders</th><th>Total Spend</th><th>Segment</th><th>History</th></tr></thead>
                  <tbody>
                    {customerAnalytics.rows.map((c) => (
                      <tr key={c.id}>
                        <td><strong>{c.name}</strong></td>
                        <td>{c.email}</td>
                        <td>{formatDate(c.createdAt)}</td>
                        <td>{c.orderCount}</td>
                        <td>{formatCurrency(c.totalSpend)}</td>
                        <td>
                          {c.isRepeat ? <span className="badge badge-delivered">Repeat</span>
                            : c.isNew ? <span className="badge badge-processing">New</span>
                            : <span className="badge">Standard</span>}
                        </td>
                        <td>
                          <button type="button" className="button button-outline" onClick={() => setSelectedCustomer(c)}>
                            View orders ({c.orderCount})
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'fraud' && (
        <section className="box">
          <h3>Suspicious Activity &amp; Fraud Signals ({(platform.fraudFlags || []).length})</h3>
          <p className="muted" style={{ marginBottom: 16 }}>
            Signals flag unusual patterns (repeated failed payments, high cancellation rates, rapid order bursts, high-volume spikes) for <strong>manual review only</strong>. Accounts are never automatically accused or blocked.
          </p>
          {(platform.fraudFlags || []).length === 0 ? (
            <EmptyState title="No suspicious activity flagged" message="Automated monitoring checks failed payments, cancellation spikes, and abnormal order activity." />
          ) : (
            <div className="table-scroll">
              <table className="data-table" data-testid="admin-fraud-table">
                <thead><tr><th>Severity</th><th>Customer</th><th>Signal</th><th>Reason</th><th>Status</th><th>Review</th></tr></thead>
                <tbody>
                  {platform.fraudFlags.map((f) => (
                    <tr key={f.id}>
                      <td><span className={`badge badge-${f.severity === 'High' ? 'cancelled' : f.severity === 'Medium' ? 'pending' : 'processing'}`}>{f.severity}</span></td>
                      <td><strong>{f.userName}</strong><div className="muted" style={{ fontSize: 11 }}>{f.userEmail}</div></td>
                      <td><code>{f.flagType}</code></td>
                      <td>{f.reason}<div className="muted" style={{ fontSize: 11 }}>{formatDate(f.createdAt)}</div></td>
                      <td><StatusBadge status={f.status} /></td>
                      <td>
                        <div className="row-actions">
                          {f.status === 'Open' ? (
                            <>
                              <button type="button" className="button button-lime" onClick={() => { updateFraudFlagStatus(f.id, 'Reviewed', adminUser?.name); showToast('Flag marked reviewed.'); }}>Mark Reviewed</button>
                              <button type="button" className="button button-outline" onClick={() => { updateFraudFlagStatus(f.id, 'Dismissed', adminUser?.name); showToast('Flag dismissed.'); }}>Dismiss</button>
                            </>
                          ) : (
                            <span className="muted">By {f.reviewedBy || 'Admin'}</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'payments' && (
        <section className="box">
          <h3>Payment Records &amp; Transaction History ({filteredPayments.length})</h3>
          <p className="muted" style={{ marginBottom: 14 }}>Raw card numbers, CVVs, and payment credentials are never collected or stored.</p>
          <div className="seller-toolbar" style={{ marginBottom: 14 }}>
            <select aria-label="Filter by payment status" value={payStatus} onChange={(e) => setPayStatus(e.target.value)}>
              <option value="All">All statuses</option>
              <option value="Success">Success</option>
              <option value="Failed">Failed</option>
              <option value="Refunded">Refunded</option>
              <option value="Pending">Pending</option>
            </select>
            <select aria-label="Filter by payment method" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
              <option value="All">All methods</option>
              <option value="UPI">UPI</option>
              <option value="Credit/Debit Card">Credit/Debit Card</option>
              <option value="Net Banking">Net Banking</option>
              <option value="Cash on Delivery">Cash on Delivery</option>
            </select>
          </div>
          {filteredPayments.length === 0 ? (
            <EmptyState title="No payment records match" message="Payments from customer checkouts appear here." />
          ) : (
            <div className="table-scroll">
              <table className="data-table" data-testid="admin-payments-table">
                <thead><tr><th>Transaction ID</th><th>Order</th><th>Customer</th><th>Method</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>
                  {filteredPayments.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.transactionId}</strong><div className="muted" style={{ fontSize: 11 }}>{p.maskedRef}</div></td>
                      <td>{p.orderId || '—'}</td>
                      <td>{p.customerName}<div className="muted" style={{ fontSize: 11 }}>{p.customerEmail}</div></td>
                      <td>{p.method}</td>
                      <td>{formatCurrency(p.amount)}</td>
                      <td>
                        <span className={`badge badge-${p.status === 'Success' ? 'delivered' : p.status === 'Failed' ? 'cancelled' : p.status === 'Refunded' ? 'shipped' : 'pending'}`}>{p.status}</span>
                        {p.failureReason && <div className="field-error" style={{ fontSize: 11 }}>{p.failureReason}</div>}
                      </td>
                      <td>{formatDate(p.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'marketing' && (
        <div style={{ display: 'grid', gap: 20 }}>
          <section className="box">
            <h3>Create Promotional Campaign</h3>
            <form onSubmit={saveCampaign} className="form-stack" style={{ marginTop: 12 }}>
              <div className="form-row">
                <div className="form-field"><label htmlFor="cmp-title">Campaign title</label><input id="cmp-title" value={campForm.title} onChange={(e) => setCampForm((c) => ({ ...c, title: e.target.value }))} placeholder="Mega Tech Flash Sale" /></div>
                <div className="form-field">
                  <label htmlFor="cmp-type">Type</label>
                  <select id="cmp-type" value={campForm.type} onChange={(e) => setCampForm((c) => ({ ...c, type: e.target.value }))}>
                    <option value="flash_sale">Flash Sale</option>
                    <option value="banner">Discount Banner</option>
                    <option value="seasonal">Seasonal Sale</option>
                    <option value="coupon">Coupon Campaign</option>
                  </select>
                </div>
                <div className="form-field"><label htmlFor="cmp-pct">Discount (%)</label><input id="cmp-pct" type="number" min="0" max="90" value={campForm.discountPct} onChange={(e) => setCampForm((c) => ({ ...c, discountPct: e.target.value }))} /></div>
              </div>
              <div className="form-row">
                <div className="form-field"><label htmlFor="cmp-banner">Homepage banner text</label><input id="cmp-banner" value={campForm.bannerText} onChange={(e) => setCampForm((c) => ({ ...c, bannerText: e.target.value }))} placeholder="FLASH SALE · EXTRA 15% OFF" /></div>
                <div className="form-field"><label htmlFor="cmp-start">Start date</label><input id="cmp-start" type="date" value={campForm.startAt} onChange={(e) => setCampForm((c) => ({ ...c, startAt: e.target.value }))} /></div>
                <div className="form-field"><label htmlFor="cmp-end">End date</label><input id="cmp-end" type="date" value={campForm.endAt} onChange={(e) => setCampForm((c) => ({ ...c, endAt: e.target.value }))} /></div>
              </div>
              <button type="submit" className="button button-lime" style={{ alignSelf: 'flex-start' }}>Create Campaign</button>
            </form>

            <div className="table-scroll" style={{ marginTop: 18 }}>
              <table className="data-table">
                <thead><tr><th>Title</th><th>Type</th><th>Dates</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {(platform.campaigns || []).map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.title}</strong><div className="muted" style={{ fontSize: 11 }}>{c.bannerText}</div></td>
                      <td>{c.type}</td>
                      <td>{c.startAt} → {c.endAt}</td>
                      <td><StatusBadge status={c.active ? 'Active' : 'Suspended'} /></td>
                      <td>
                        <div className="row-actions">
                          <button type="button" className="button button-outline" onClick={() => toggleCampaign(c.id)}>{c.active ? 'Deactivate' : 'Activate'}</button>
                          <button type="button" className="button button-outline danger" onClick={() => removeCampaign(c.id)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="box">
            <h3>Coupon Management</h3>
            <form onSubmit={handleSaveCoupon} className="form-stack" style={{ marginTop: 12 }}>
              <div className="form-row">
                <div className="form-field"><label htmlFor="cp-code">Code</label><input id="cp-code" value={couponForm.code} onChange={(e) => setCouponForm((c) => ({ ...c, code: e.target.value.toUpperCase() }))} placeholder="SAVE20" /></div>
                <div className="form-field">
                  <label htmlFor="cp-type">Discount Type</label>
                  <select id="cp-type" value={couponForm.type} onChange={(e) => setCouponForm((c) => ({ ...c, type: e.target.value }))}>
                    <option value="percent">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (₹)</option>
                  </select>
                </div>
                <div className="form-field"><label htmlFor="cp-val">Value</label><input id="cp-val" type="number" min="1" value={couponForm.value} onChange={(e) => setCouponForm((c) => ({ ...c, value: e.target.value }))} /></div>
                <div className="form-field"><label htmlFor="cp-min">Min Order (₹)</label><input id="cp-min" type="number" min="0" value={couponForm.minOrder} onChange={(e) => setCouponForm((c) => ({ ...c, minOrder: e.target.value }))} /></div>
              </div>
              <div className="form-row">
                <div className="form-field"><label htmlFor="cp-max">Max Discount Cap (₹)</label><input id="cp-max" type="number" min="0" value={couponForm.maxDiscount} onChange={(e) => setCouponForm((c) => ({ ...c, maxDiscount: e.target.value }))} /></div>
                <div className="form-field"><label htmlFor="cp-exp">Expiry Date</label><input id="cp-exp" type="date" value={couponForm.expiresAt} onChange={(e) => setCouponForm((c) => ({ ...c, expiresAt: e.target.value }))} /></div>
                <div className="form-field"><label htmlFor="cp-desc">Description</label><input id="cp-desc" value={couponForm.description} onChange={(e) => setCouponForm((c) => ({ ...c, description: e.target.value }))} placeholder="20% off orders ₹1,000+" /></div>
              </div>
              <label className="inline-check" style={{ marginTop: 0 }}>
                <input type="checkbox" checked={couponForm.firstOrderOnly} onChange={(e) => setCouponForm((c) => ({ ...c, firstOrderOnly: e.target.checked }))} />
                First-order customers only
              </label>
              <button type="submit" className="button button-lime" style={{ alignSelf: 'flex-start' }}>Save Coupon</button>
            </form>

            <div className="table-scroll" style={{ marginTop: 18 }}>
              <table className="data-table" data-testid="admin-coupons-table">
                <thead><tr><th>Code</th><th>Discount</th><th>Min Order</th><th>Expiry</th><th>Used</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {(platform.coupons || []).map((c) => (
                    <tr key={c.code}>
                      <td><strong>{c.code}</strong>{c.firstOrderOnly && <div className="muted" style={{ fontSize: 11 }}>First order only</div>}</td>
                      <td>{c.type === 'percent' ? `${c.value}%` : formatCurrency(c.value)}</td>
                      <td>{formatCurrency(c.minOrder)}</td>
                      <td>{c.expiresAt}</td>
                      <td>{c.usedCount || 0}</td>
                      <td><StatusBadge status={c.active ? 'Active' : 'Suspended'} /></td>
                      <td>
                        <div className="row-actions">
                          <button type="button" className="button button-outline" onClick={() => saveCoupon({ ...c, active: !c.active })}>{c.active ? 'Disable' : 'Enable'}</button>
                          <button type="button" className="button button-outline danger" onClick={() => { deleteCoupon(c.code); showToast(`Coupon ${c.code} deleted.`); }}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'reports' && (
        <section className="box">
          <h3>Downloadable Business Reports</h3>
          <div className="seller-toolbar" style={{ marginBlock: 16 }}>
            <select aria-label="Report type" value={reportType} onChange={(e) => setReportType(e.target.value)}>
              {REPORT_TYPES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            <input type="date" aria-label="Report start date" value={reportFrom} onChange={(e) => setReportFrom(e.target.value)} />
            <input type="date" aria-label="Report end date" value={reportTo} onChange={(e) => setReportTo(e.target.value)} />
            <button type="button" className="button button-lime" onClick={() => { exportReportFile(reportType, 'pdf', { from: reportFrom, to: reportTo }); showToast('PDF report downloaded.'); }}>
              Download PDF
            </button>
            <button type="button" className="button button-outline" onClick={() => { exportReportFile(reportType, 'xlsx', { from: reportFrom, to: reportTo }); showToast('Excel (.xlsx) report downloaded.'); }}>
              Download Excel
            </button>
            <button type="button" className="button button-outline" onClick={() => { exportReportFile(reportType, 'csv', { from: reportFrom, to: reportTo }); showToast('CSV report downloaded.'); }}>
              Download CSV
            </button>
          </div>

          <p className="muted" style={{ marginBottom: 10 }}>
            Preview: <strong>{reportPreview.title}</strong> ({reportPreview.rows.length} row{reportPreview.rows.length === 1 ? '' : 's'})
          </p>
          <div className="table-scroll">
            <table className="data-table" data-testid="admin-report-table">
              <thead><tr>{reportPreview.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {reportPreview.rows.length === 0 ? (
                  <tr><td colSpan={reportPreview.headers.length} className="muted">No records match this date range.</td></tr>
                ) : (
                  reportPreview.rows.slice(0, 50).map((row, idx) => (
                    <tr key={idx}>{row.map((cell, cIdx) => <td key={cIdx}>{cell}</td>)}</tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Modal open={Boolean(selectedCustomer)} title={`Purchase history: ${selectedCustomer?.name || ''}`} onClose={() => setSelectedCustomer(null)}>
        {selectedCustomer && (
          selectedCustomer.orders.length === 0 ? (
            <p className="muted">This customer has not placed any orders yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {selectedCustomer.orders.map((o) => (
                <div key={o.id} className="address-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong>#{o.id}</strong>
                    <span>{o.status}</span>
                  </div>
                  <div className="muted" style={{ fontSize: 12 }}>{o.date} · {o.paymentMethod} · <strong>{formatCurrency(o.total)}</strong></div>
                </div>
              ))}
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
