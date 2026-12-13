import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { useSeller } from '../../hooks/useSeller.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import EmptyState from '../../components/EmptyState.jsx';

const LINKS = [
  { to: '/seller/dashboard', label: 'Overview', end: true },
  { to: '/seller/dashboard/products', label: 'Products' },
  { to: '/seller/dashboard/orders', label: 'Orders' },
  { to: '/seller/dashboard/inventory', label: 'Inventory' },
  { to: '/seller/dashboard/returns', label: 'Returns & Refunds' },
  { to: '/seller/dashboard/profit', label: 'Profit Calculator' },
  { to: '/seller/dashboard/users', label: 'Users & sellers', adminOnly: true },
];

/** Dashboard shell: guards on the seller account, then shows a side menu + the nested page. */
export default function SellerLayout() {
  useDocumentTitle('Seller dashboard');
  const { user } = useAuth();
  const { mySeller } = useSeller();

  if (!mySeller) {
    return (
      <div className="section-wrap product-page-wrap">
        <EmptyState title="Become a seller first" message="Register your business to open the seller dashboard.">
          <Link to="/seller" className="button button-lime">Register as a seller <span></span></Link>
        </EmptyState>
      </div>
    );
  }
  if (mySeller.status !== 'Active') {
    return (
      <div className="section-wrap product-page-wrap">
        <EmptyState title={`Your seller account is ${mySeller.status.toLowerCase()}`} message={mySeller.status === 'Pending' ? 'Your account is waiting for approval. You will get access as soon as it is approved.' : 'Selling is switched off for this account. Contact NovaTech support to appeal.'}>
          <Link to="/policies?policy=faq" className="button button-outline">Contact support</Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="section-wrap product-page-wrap">
      <div className="section-heading" style={{ marginBottom: 24 }}>
        <div><p className="eyebrow"><span></span> Seller dashboard</p><h2>{mySeller.business}</h2></div>
        <Link to="/seller/dashboard/products?add=1" className="button button-lime">📷 Add a product <span></span></Link>
      </div>
      <div className="seller-layout">
        <nav className="seller-nav" aria-label="Seller dashboard sections">
          {LINKS.filter((l) => !l.adminOnly || user?.role === 'admin').map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `seller-nav-link ${isActive ? 'active' : ''}`}>{l.label}</NavLink>
          ))}
        </nav>
        <section className="seller-content" aria-live="polite"><Outlet /></section>
      </div>
    </div>
  );
}
