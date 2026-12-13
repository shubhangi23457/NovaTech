import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useNotifications } from '../hooks/useNotifications.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { NOTIFICATION_TYPES } from '../services/notificationService.js';
import { formatDate } from '../utils/formatDate.js';
import EmptyState from '../components/EmptyState.jsx';

const FILTERS = [
  ['all', 'All'],
  ['unread', 'Unread'],
  ['order', 'Orders'],
  ['delivery', 'Delivery'],
  ['payment', 'Payments'],
  ['price_drop', 'Price Drops'],
  ['stock', 'Back in Stock'],
  ['offer', 'Offers & Coupons'],
  ['return', 'Returns & Refunds'],
];

export default function Notifications() {
  useDocumentTitle('Notifications');
  const { notifications, unreadCount, markRead, markAllRead, remove, clearAll } = useNotifications();
  const [filter, setFilter] = useState('all');

  const visible = useMemo(() => notifications.filter((n) => {
    if (filter === 'all') return true;
    if (filter === 'unread') return !n.isRead;
    return n.type === filter;
  }), [notifications, filter]);

  return (
    <div className="section-wrap product-page-wrap">
      <div className="section-heading" style={{ marginBottom: 20 }}>
        <div>
          <p className="eyebrow"><span></span> Notification center</p>
          <h2>Alerts &amp; Updates ({unreadCount} unread)</h2>
        </div>
        {notifications.length > 0 && (
          <div className="state-actions">
            <button type="button" className="button button-outline" onClick={markAllRead} disabled={unreadCount === 0}>Mark all read</button>
            <button type="button" className="button button-outline" onClick={clearAll}>Clear history</button>
          </div>
        )}
      </div>

      <div className="chip-row" style={{ marginBottom: 20 }} role="group" aria-label="Filter notifications">
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`chip ${filter === key ? 'chip-on' : ''}`}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title={notifications.length ? 'No notifications in this filter' : 'All caught up'}
          message={notifications.length ? 'Try selecting All to view your full alert history.' : 'Order confirmations, delivery updates, price drops, and offer alerts will appear here.'}
        >
          <Link to="/products" className="button button-lime">Continue shopping <span></span></Link>
        </EmptyState>
      ) : (
        <ul className="notification-list" data-testid="notification-list">
          {visible.map((n) => (
            <li key={n.id} className={`notification-card ${n.isRead ? 'read' : 'unread'}`}>
              <div className="notification-body">
                <div className="notification-meta">
                  <span className="badge badge-processing">{NOTIFICATION_TYPES[n.type] || n.type}</span>
                  <small className="muted">{formatDate(n.createdAt)}</small>
                  {!n.isRead && <span className="default-tag">New</span>}
                </div>
                <h3>{n.title}</h3>
                <p className="muted">{n.message}</p>
                <div className="state-actions" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
                  {n.link && <Link to={n.link} className="link-button" onClick={() => markRead(n.id)}>View details</Link>}
                  {!n.isRead && <button type="button" className="link-button" onClick={() => markRead(n.id)}>Mark as read</button>}
                  <button type="button" className="link-button" onClick={() => remove(n.id)}>Delete</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
