import { useEffect, useMemo, useState } from 'react';
import { useSeller } from '../../hooks/useSeller.js';
import { useToast } from '../../hooks/useToast.js';
import { listUsers } from '../../services/authService.js';
import { formatDate } from '../../utils/formatDate.ts';
import EmptyState from '../../components/EmptyState.jsx';
import LoadingSpinner from '../../components/LoadingSpinner.jsx';
import Modal from '../../components/Modal.jsx';
import StatusBadge from '../../components/seller/StatusBadge.tsx';

export default function SellerUsers() {
  const { data, sellerId, setSellerStatus, removeSeller } = useSeller();
  const { showToast } = useToast();
  const [tab, setTab] = useState('users'); // 'users' | 'sellers'
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [toRemove, setToRemove] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listUsers().then((u) => { if (!cancelled) setUsers(u); }).catch(() => { if (!cancelled) setError('Could not load the registered users.'); });
    return () => { cancelled = true; };
  }, []);

  const sellerIds = useMemo(() => new Set(data.sellers.map((s) => s.userId)), [data.sellers]);
  const needle = q.trim().toLowerCase();
  const shownUsers = useMemo(() => (users || []).filter((u) => !needle || `${u.name} ${u.email}`.toLowerCase().includes(needle)), [users, needle]);
  const shownSellers = useMemo(() => data.sellers.filter((s) => !needle || `${s.business} ${s.contact} ${s.email}`.toLowerCase().includes(needle)), [data.sellers, needle]);

  const change = (s, status, verb) => { setSellerStatus(s.userId, status); showToast(`${s.business} ${verb}.`); };
  const confirmRemove = () => { removeSeller(toRemove.userId); showToast(`${toRemove.business} removed.`); setToRemove(null); };

  return (
    <>
      <div className="tabs" role="tablist" aria-label="User management">
        {[['users', `Registered users${users ? ` (${users.length})` : ''}`], ['sellers', `Seller accounts (${data.sellers.length})`]].map(([id, label]) => (
          <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls={`panel-${id}`} className={`tab ${tab === id ? 'active' : ''}`} onClick={() => { setTab(id); setQ(''); }}>{label}</button>
        ))}
      </div>
      <div className="seller-toolbar">
        <div className="catalog-search">
          <input type="search" placeholder={tab === 'users' ? 'Search users by name or email' : 'Search sellers'} aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {tab === 'users' && (
        <div role="tabpanel" id="panel-users" aria-labelledby="tab-users">
          {error ? <div className="form-alert" role="alert">{error}</div> : users === null ? <LoadingSpinner label="Loading users…" /> : shownUsers.length === 0 ? (
            <EmptyState title="No users found" message={needle ? 'Try a different search.' : 'Nobody has registered yet.'} />
          ) : (
            <div className="table-scroll">
              <table className="data-table" data-testid="users-table">
                <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th>Seller</th></tr></thead>
                <tbody>
                  {shownUsers.map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.name}</strong>{u.id === sellerId && <span className="muted"> (you)</span>}</td>
                      <td>{u.email}</td>
                      <td>{u.phone || '—'}</td>
                      <td>{formatDate(u.createdAt)}</td>
                      <td>{sellerIds.has(u.id) ? <StatusBadge status="Active" /> : <span className="muted">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="muted" style={{ marginTop: 12 }}>Shows accounts registered in this browser. Passwords are never displayed.</p>
        </div>
      )}

      {tab === 'sellers' && (
        <div role="tabpanel" id="panel-sellers" aria-labelledby="tab-sellers">
          {shownSellers.length === 0 ? <EmptyState title="No sellers found" /> : (
            <div className="table-scroll">
              <table className="data-table" data-testid="sellers-table">
                <thead><tr><th>Business</th><th>Contact</th><th>Category</th><th>Joined</th><th>Status</th><th>Manage</th></tr></thead>
                <tbody>
                  {shownSellers.map((s) => {
                    const me = s.userId === sellerId;
                    return (
                      <tr key={s.userId}>
                        <td><strong>{s.business}</strong>{me && <span className="muted"> (you)</span>}<div className="muted" style={{ fontSize: 11 }}>{s.email}</div></td>
                        <td>{s.contact}<div className="muted" style={{ fontSize: 11 }}>{s.phone}</div></td>
                        <td>{s.category}</td>
                        <td>{formatDate(s.createdAt)}</td>
                        <td><StatusBadge status={s.status} /></td>
                        <td><div className="row-actions">
                          {me ? <span className="muted">Your account</span> : (
                            <>
                              {s.status === 'Pending' && <button type="button" className="button button-lime" onClick={() => change(s, 'Active', 'approved')} aria-label={`Approve ${s.business}`}>Approve</button>}
                              {s.status === 'Active' && <button type="button" className="button button-outline" onClick={() => change(s, 'Suspended', 'suspended')} aria-label={`Suspend ${s.business}`}>Suspend</button>}
                              {s.status === 'Suspended' && <button type="button" className="button button-outline" onClick={() => change(s, 'Active', 'reactivated')} aria-label={`Reactivate ${s.business}`}>Reactivate</button>}
                              <button type="button" className="button button-outline danger" onClick={() => setToRemove(s)} aria-label={`Remove ${s.business}`}>Remove</button>
                            </>
                          )}
                        </div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="muted" style={{ marginTop: 12 }}>Demo: any signed-in seller can manage accounts here. In a real store this screen would be limited to administrators and enforced on a server.</p>
        </div>
      )}

      <Modal open={Boolean(toRemove)} title="Remove seller?" onClose={() => setToRemove(null)}>
        <p className="muted"><strong>{toRemove?.business}</strong> will lose access, and its products and orders will be deleted from this browser. This cannot be undone.</p>
        <div className="state-actions" style={{ justifyContent: 'flex-start', marginTop: 20 }}>
          <button type="button" className="button button-outline" onClick={() => setToRemove(null)}>Keep seller</button>
          <button type="button" className="button button-lime" onClick={confirmRemove}>Yes, remove</button>
        </div>
      </Modal>
    </>
  );
}
