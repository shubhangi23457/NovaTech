import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import { useTheme } from '../hooks/useTheme.js';
import { useWishlist } from '../hooks/useWishlist.js';
import { useStoredState } from '../hooks/useStoredState.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { useMediaQuery } from '../hooks/useMediaQuery.js';
import { getRewards, requestOrderReturn } from '../services/accountService.js';
import { getUserPriceAlerts, removePriceAlert } from '../services/priceHistoryService.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { userKey } from '../utils/storage.js';
import { formatCurrency } from '../utils/formatCurrency.js';
import { validateAddress, validateProfile } from '../utils/validation.js';
import { useRecentlyViewed } from '../hooks/useRecentlyViewed.js';
import { useNotifications } from '../hooks/useNotifications.js';
import FormInput from '../components/FormInput.jsx';
import EmptyState from '../components/EmptyState.jsx';
import OrderCard from '../components/OrderCard.jsx';
import ProductGrid from '../components/ProductGrid.jsx';
import Modal from '../components/Modal.jsx';
import AddressForm, { EMPTY_ADDRESS, formatAddress } from '../components/AddressForm.jsx';
import { BellIcon, ChevronLeftIcon, ChevronRightIcon, HeartIcon, PackageIcon, PinIcon, RefreshIcon, StarIcon, TagIcon, UserIcon } from '../components/Icons.jsx';

const TABS = [
  ['profile', 'Profile'], ['orders', 'Orders & Tracking'], ['returns', 'Returns & Refund'],
  ['recent', 'Recently Viewed'], ['alerts', 'Price Alerts & Notices'],
  ['wishlist', 'Saved Wishlist'], ['rewards', 'Rewards & Badges'], ['addresses', 'Saved Addresses'], ['preferences', 'Preferences'],
];
const asArray = (v) => (Array.isArray(v) ? v : []);

function ProfileTab() {
  const { user, updateProfile } = useAuth();
  const { showToast } = useToast();
  const [values, setValues] = useState({ name: user.name, email: user.email, phone: user.phone || '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const errs = validateProfile(values);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      await updateProfile(values);
      showToast('Profile updated successfully.');
    } catch (err) {
      setErrors(err.field ? { [err.field]: err.message } : { form: err.message });
    } finally { setSaving(false); }
  };

  return (
    <>
      <h3>Personal Profile</h3>
      <p className="muted" style={{ marginBottom: 20 }}>Manage your account details and contact information.</p>
      <form className="form-stack" style={{ maxWidth: 540 }} onSubmit={submit} noValidate>
        {errors.form && <div className="form-alert" role="alert">{errors.form}</div>}
        <FormInput id="prof-name" label="Full name" value={values.name} onChange={set('name')} error={errors.name} disabled={saving} />
        <FormInput id="prof-email" type="email" label="Email address" value={values.email} onChange={set('email')} error={errors.email} disabled={saving} />
        <FormInput id="prof-phone" type="tel" label="Phone number (optional)" value={values.phone} onChange={set('phone')} error={errors.phone} disabled={saving} />
        <button className="button button-lime" type="submit" disabled={saving} style={{ alignSelf: 'flex-start' }}>{saving ? 'Saving…' : 'Save Profile Changes'}</button>
      </form>
    </>
  );
}

function OrdersTab({ orders, onReturn, returnsMode }) {
  if (!orders.length) return <p className="empty-panel">{returnsMode ? 'No eligible orders for return.' : 'No orders placed yet.'}</p>;
  return (
    <>
      <h3>{returnsMode ? 'Returns & Exchanges' : 'Order History & Tracking'}</h3>
      <p className="muted" style={{ marginBottom: 20 }}>{returnsMode ? 'Eligible for 14-day easy return.' : 'View active order status and past purchases.'}</p>
      {orders.map((o) => <OrderCard key={o.id} order={o} onReturn={returnsMode ? onReturn : undefined} />)}
    </>
  );
}

function RewardsTab({ userId }) {
  const rewards = getRewards(userId);
  const unlocked = new Set(rewards.unlockedAchievements);
  return (
    <>
      <h3>NovaTech Rewards &amp; Badges</h3>
      <div className="rewards-banner">
        <div><p className="eyebrow" style={{ color: '#111', marginBottom: 4 }}><span></span> Current Balance</p><h2 style={{ fontSize: 36, margin: 0 }}>{rewards.points} Points</h2></div>
        <span style={{ fontWeight: 800, fontSize: 14 }}>Earn 10% back on every order</span>
      </div>
      <h4>Achievement Badges</h4>
      <div className="achievement-badge-grid">
        {ACHIEVEMENTS.map((a) => {
          const on = unlocked.has(a.id);
          return (
            <div key={a.id} className={`achievement-badge ${on ? 'unlocked' : 'locked'}`}>
              <div className="icon">{a.icon}</div><strong>{a.name}</strong><p>{a.desc}</p>
              <span style={{ font: '700 10px var(--mono)', color: 'var(--lime-text)' }}>{on ? 'Unlocked ✓' : `Locked (+${a.points} pts)`}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

function AddressesTab({ userId }) {
  const { showToast } = useToast();
  const [addresses, setAddresses] = useStoredState(userKey(userId, 'addresses'), [], asArray);
  const [draft, setDraft] = useState(EMPTY_ADDRESS);
  const [errors, setErrors] = useState({});
  const [adding, setAdding] = useState(false);
  const [toDelete, setToDelete] = useState(null);

  const add = (e) => {
    e.preventDefault();
    const errs = validateAddress(draft);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setAddresses((prev) => [...prev, { ...draft, id: `addr-${Date.now()}`, isDefault: prev.length === 0 }]);
    setDraft(EMPTY_ADDRESS); setAdding(false);
    showToast('Address saved.');
  };
  const makeDefault = (id) => setAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === id })));
  const remove = () => {
    setAddresses((prev) => {
      const rest = prev.filter((a) => a.id !== toDelete.id);
      return rest.length && !rest.some((a) => a.isDefault) ? rest.map((a, i) => ({ ...a, isDefault: i === 0 })) : rest;
    });
    setToDelete(null); showToast('Address deleted.');
  };

  return (
    <>
      <h3>Saved Delivery Addresses</h3>
      <p className="muted" style={{ marginBottom: 20 }}>Manage delivery addresses for fast checkout.</p>
      <div style={{ display: 'grid', gap: 14 }}>
        {addresses.length === 0 && <p className="empty-panel">No saved addresses yet.</p>}
        {addresses.map((a) => (
          <div key={a.id} className="address-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
              <strong>{a.name} {a.isDefault && <mark className="default-tag">Default</mark>}</strong>
              <span>
                {!a.isDefault && <button type="button" className="link-button" onClick={() => makeDefault(a.id)}>Make default</button>}{' '}
                <button type="button" className="link-button" onClick={() => setToDelete(a)}>Delete</button>
              </span>
            </div>
            <p style={{ margin: '8px 0 0', color: 'var(--soft-ink)', fontSize: 12 }}>{formatAddress(a)}</p>
          </div>
        ))}
      </div>
      {adding ? (
        <form onSubmit={add} noValidate style={{ marginTop: 20, maxWidth: 540 }}>
          <AddressForm idPrefix="addr" values={draft} errors={errors} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} />
          <div className="state-actions" style={{ justifyContent: 'flex-start', marginTop: 12 }}>
            <button className="button button-lime" type="submit">Save address</button>
            <button className="button button-outline" type="button" onClick={() => { setAdding(false); setErrors({}); }}>Cancel</button>
          </div>
        </form>
      ) : (
        <button type="button" className="button button-outline" style={{ marginTop: 20 }} onClick={() => setAdding(true)}>+ Add new address</button>
      )}
      <Modal open={Boolean(toDelete)} title="Delete this address?" onClose={() => setToDelete(null)}>
        <p className="muted">{toDelete && formatAddress(toDelete)}</p>
        <div className="state-actions">
          <button type="button" className="button button-lime" onClick={remove}>Delete</button>
          <button type="button" className="button button-outline" onClick={() => setToDelete(null)}>Cancel</button>
        </div>
      </Modal>
    </>
  );
}

function PreferencesTab({ userId }) {
  const { theme, toggleTheme } = useTheme();
  const [prefs, setPrefs] = useStoredState(userKey(userId, 'prefs'), { notifications: true }, (v) => ({ notifications: v?.notifications !== false }));
  return (
    <>
      <h3>Account Preferences</h3>
      <p className="muted" style={{ marginBottom: 20 }}>Manage website theme and notification settings.</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontWeight: 700, flexWrap: 'wrap' }}>
          <span>Light and dark preference ({theme}):</span>
          <button type="button" className="button button-outline" onClick={toggleTheme}>Switch to {theme === 'dark' ? 'light' : 'dark'} mode</button>
        </div>
        <label className="inline-check"><input type="checkbox" checked={prefs.notifications} onChange={(e) => setPrefs({ notifications: e.target.checked })} /> Receive drop notifications &amp; deal emails</label>
      </div>
    </>
  );
}

function RecentTab() {
  const { items } = useRecentlyViewed();
  if (!items.length) return <EmptyState title="No recently viewed products" message="Products you browse will appear here automatically." />;
  return (
    <>
      <h3>Recently Viewed Products</h3>
      <p className="muted" style={{ marginBottom: 16 }}>Pick up right where you left off.</p>
      <ProductGrid products={items.slice(0, 8)} />
    </>
  );
}

function AlertsTab({ userId }) {
  const { unreadCount } = useNotifications();
  const { showToast } = useToast();
  const [alerts, setAlerts] = useState(() => getUserPriceAlerts(userId));
  return (
    <>
      <h3>Price Alerts &amp; Notifications</h3>
      <p className="muted" style={{ marginBottom: 16 }}>
        You have <strong>{unreadCount}</strong> unread notifications. <Link to="/notifications" className="link-button">Open Notification Center</Link>
      </p>
      {alerts.length === 0 ? (
        <p className="empty-panel">No active price alerts. Set a target price on any product page to track drops.</p>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {alerts.map((a) => (
            <div key={a.id} className="address-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <Link to={`/products/${a.productId}`}><strong>{a.productName}</strong></Link>
                <div className="muted" style={{ fontSize: 12 }}>Alert when price ≤ {formatCurrency(a.targetPrice)}</div>
              </div>
              <button type="button" className="link-button" onClick={() => { removePriceAlert(userId, a.productId); setAlerts(getUserPriceAlerts(userId)); showToast('Alert removed.'); }}>Remove</button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default function Account() {
  useDocumentTitle('My account');
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const { items: wishItems } = useWishlist();
  const navigate = useNavigate();
  const isMobile = useMediaQuery('(max-width: 767px)', false);
  const [tab, setTab] = useState('profile');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [orders, setOrders] = useStoredState(userKey(user.id, 'orders'), [], asArray);

  const requestReturn = (id, reason = 'Defect / Replacement') => {
    const order = orders.find((o) => o.id === id);
    if (!order) return;
    const next = requestOrderReturn(user, order, reason);
    if (next) setOrders(next);
    showToast(`Return request (demo) submitted for Order #${id}. Pickup scheduled.`);
  };
  const handleLogout = async () => { await logout(); showToast('Logged out.'); navigate('/'); };

  const activeTabLabel = TABS.find(([k]) => k === tab)?.[1] || 'My Account';
  const initials = (user.name || 'U').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const tabIcons = {
    profile: UserIcon,
    orders: PackageIcon,
    returns: RefreshIcon,
    recent: TagIcon,
    alerts: BellIcon,
    wishlist: HeartIcon,
    rewards: StarIcon,
    addresses: PinIcon,
    preferences: UserIcon,
  };

  const renderTabPanel = () => (
    <div className="account-tab-content" role="tabpanel">
      {tab === 'profile' && <ProfileTab />}
      {tab === 'orders' && <OrdersTab orders={orders} />}
      {tab === 'returns' && <OrdersTab orders={orders} onReturn={requestReturn} returnsMode />}
      {tab === 'recent' && <RecentTab />}
      {tab === 'alerts' && <AlertsTab userId={user.id} />}
      {tab === 'wishlist' && (
        <>
          <h3>Saved Wishlist</h3>
          <p className="muted" style={{ marginBottom: 20 }}>Saved items ready for purchase.</p>
          {wishItems.length === 0
            ? <EmptyState title="Your wishlist is currently empty"><Link to="/products" className="button button-lime">Explore products</Link></EmptyState>
            : <ProductGrid products={wishItems} />}
        </>
      )}
      {tab === 'rewards' && <RewardsTab userId={user.id} />}
      {tab === 'addresses' && <AddressesTab userId={user.id} />}
      {tab === 'preferences' && <PreferencesTab userId={user.id} />}
    </div>
  );

  if (isMobile) {
    return (
      <div className="section-wrap account-page-wrap mobile-account-wrap">
        {!mobileDetailOpen ? (
          <>
            <div className="mobile-account-header">
              <h1>My Account</h1>
            </div>
            <div className="mobile-profile-card">
              <div className="mobile-profile-avatar" aria-hidden="true">{initials}</div>
              <div className="mobile-profile-meta">
                <strong>{user.name}</strong>
                <span>{user.email}</span>
              </div>
              <button
                type="button"
                className="mobile-profile-edit"
                onClick={() => { setTab('profile'); setMobileDetailOpen(true); }}
                aria-label="Edit profile"
              >
                Edit
              </button>
            </div>

            <nav className="mobile-account-menu" aria-label="Account sections">
              {TABS.filter(([key]) => key !== 'profile').map(([key, label]) => {
                const Icon = tabIcons[key] || UserIcon;
                return (
                  <button
                    key={key}
                    type="button"
                    className="mobile-account-row"
                    onClick={() => { setTab(key); setMobileDetailOpen(true); }}
                  >
                    <span className="mobile-account-row-icon"><Icon width="18" height="18" /></span>
                    <span className="mobile-account-row-label">{label}</span>
                    <ChevronRightIcon className="mobile-account-row-chevron" />
                  </button>
                );
              })}
              <button type="button" className="mobile-account-row mobile-account-logout" onClick={handleLogout}>
                <span className="mobile-account-row-icon"><UserIcon width="18" height="18" /></span>
                <span className="mobile-account-row-label">Logout</span>
              </button>
            </nav>
          </>
        ) : (
          <div className="mobile-account-detail">
            <button type="button" className="mobile-back-bar" onClick={() => setMobileDetailOpen(false)}>
              <ChevronLeftIcon />
              <span>{activeTabLabel}</span>
            </button>
            {renderTabPanel()}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="section-wrap account-page-wrap">
      <div className="section-heading"><div><p className="eyebrow"><span></span> Customer Portal</p><h2>My Account</h2></div></div>
      <div className="account-layout">
        <div className="account-nav" role="tablist" aria-label="Account sections">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{label}</button>
          ))}
          <button type="button" style={{ marginTop: 15, color: '#e63946' }} onClick={handleLogout}>Logout</button>
        </div>
        {renderTabPanel()}
      </div>
    </div>
  );
}
