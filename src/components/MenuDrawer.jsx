import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { useProducts } from '../hooks/useProducts.js';
import { useCompare } from '../hooks/useCompare.js';
import { useNotifications } from '../hooks/useNotifications.js';
import SidePanel from './SidePanel.jsx';

export default function MenuDrawer({ open, onClose }) {
  const { isAuthenticated, user, logout } = useAuth();
  const { products } = useProducts();
  const { count: compareCount } = useCompare();
  const { unreadCount } = useNotifications();
  const categories = [...new Set(products.map((p) => p.category))].sort();

  return (
    <SidePanel open={open} onClose={onClose} left id="menu-panel" title="Menu">
      <div className="all-menu-body drawer-nav-body">
        <p className="all-menu-heading">{isAuthenticated ? `Hello, ${user.name.split(' ')[0]}` : 'Welcome to NovaTech'}</p>
        <nav className="drawer-nav-group" aria-label="Product categories">
          <h3>Shop by category</h3>
          <Link className="drawer-nav-item" to="/products" onClick={onClose}>
            <span>All products</span>
            <small className="drawer-pill">{products.length}</small>
          </Link>
          {categories.map((c) => (
            <Link key={c} className="drawer-nav-item" to={`/products?category=${encodeURIComponent(c)}`} onClick={onClose}>
              <span>{c}</span>
              <small className="drawer-pill">{products.filter((p) => p.category === c).length}</small>
            </Link>
          ))}
        </nav>
        <nav className="drawer-nav-group" aria-label="Account and help">
          <h3>Account &amp; help</h3>
          {isAuthenticated ? (
            <>
              <Link className="drawer-nav-item" to="/account" onClick={onClose}><span>My account</span></Link>
              <Link className="drawer-nav-item" to="/notifications" onClick={onClose}>
                <span>Notifications</span>
                {unreadCount > 0 && <small className="drawer-pill active">{unreadCount}</small>}
              </Link>
              <Link className="drawer-nav-item" to="/orders" onClick={onClose}><span>Returns &amp; orders</span></Link>
              <button type="button" className="drawer-nav-item drawer-nav-logout" onClick={() => { logout(); onClose(); }}>Logout</button>
            </>
          ) : (
            <>
              <Link className="drawer-nav-item" to="/login" onClick={onClose}><span>Login</span></Link>
              <Link className="drawer-nav-item" to="/register" onClick={onClose}><span>Create account</span></Link>
            </>
          )}
          <Link className="drawer-nav-item" to="/compare" onClick={onClose}>
            <span>Compare products</span>
            {compareCount > 0 && <small className="drawer-pill active">{compareCount}</small>}
          </Link>
          <Link className="drawer-nav-item" to="/wishlist" onClick={onClose}><span>Wishlist</span></Link>
          <Link className="drawer-nav-item" to="/seller" onClick={onClose}><span>Sell Your Product</span></Link>
          <Link className="drawer-nav-item" to="/policies" onClick={onClose}><span>Store policies</span></Link>
        </nav>
      </div>
    </SidePanel>
  );
}
