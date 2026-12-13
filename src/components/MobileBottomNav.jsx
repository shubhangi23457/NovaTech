import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { GridIcon, HomeIcon, PackageIcon, TagIcon, UserIcon } from './Icons.jsx';

/**
 * Fixed app-like bottom navigation bar shown only on mobile (< 768px).
 * Hidden on tablet/desktop via `.mobile-only`.
 */
export default function MobileBottomNav() {
  const { pathname, search } = useLocation();
  const { isAuthenticated } = useAuth();
  const params = new URLSearchParams(search);

  const isDeals = pathname === '/products' && params.get('sort') === 'discount';
  const isHome = pathname === '/';
  const isCategories = pathname === '/categories' || (pathname === '/products' && !isDeals);
  const isOrders = pathname === '/orders';
  const isAccount = pathname === '/account' || pathname === '/login' || pathname === '/register';

  const items = [
    { key: 'home', label: 'Home', to: '/', active: isHome, Icon: HomeIcon },
    { key: 'categories', label: 'Categories', to: '/categories', active: isCategories, Icon: GridIcon },
    { key: 'deals', label: 'Deals', to: '/products?sort=discount', active: isDeals, Icon: TagIcon },
    { key: 'orders', label: 'Orders', to: '/orders', active: isOrders, Icon: PackageIcon },
    { key: 'account', label: isAuthenticated ? 'Account' : 'Login', to: isAuthenticated ? '/account' : '/login', active: isAccount, Icon: UserIcon },
  ];

  return (
    <nav className="mobile-bottom-nav mobile-only" aria-label="Mobile navigation">
      {items.map(({ key, label, to, active, Icon }) => (
        <Link
          key={key}
          to={to}
          className={`mobile-bottom-link ${active ? 'active' : ''}`}
          aria-current={active ? 'page' : undefined}
        >
          <Icon width="20" height="20" />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
