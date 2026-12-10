import { memo, useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSeller } from '../../hooks/useSeller.js';
import { useToast } from '../../hooks/useToast.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { LOW_STOCK_LIMIT, SELLER_CATEGORIES } from '../../services/sellerService.js';
import { SYNC_ENABLED, SYNC_LABELS, syncCreate, syncDelete, syncUpdate } from '../../services/sellerApi.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { PLACEHOLDER_IMAGE, onSellerImageError, photoBytes } from '../../utils/image.js';
import EmptyState from '../../components/EmptyState.jsx';
import Modal from '../../components/Modal.jsx';
import Pagination from '../../components/Pagination.jsx';
import StatusBadge from '../../components/seller/StatusBadge.tsx';
import ProductForm from '../../components/seller/ProductForm.jsx';

const PAGE_SIZE = 8;
const STORAGE_BUDGET = 4_200_000; // ~4 MB of the browser's ~5 MB localStorage
const SORTS = {
  newest: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)),
  name: (a, b) => a.name.localeCompare(b.name),
  'price-asc': (a, b) => a.price - b.price,
  'price-desc': (a, b) => b.price - a.price,
  'stock-asc': (a, b) => a.stock - b.stock,
};

const stockLabel = (stock) => (stock <= 0 ? 'Out of stock' : stock <= LOW_STOCK_LIMIT ? 'Low stock' : 'In stock');
const mainPhoto = (p) => p.images?.[0] || p.image || PLACEHOLDER_IMAGE;

// memo: a row only re-renders when its own product changes, not when you type in the search box
const ProductRow = memo(function ProductRow({ product: p, onEdit, onDelete }) {
  const syncLabel = p.sample ? '' : SYNC_LABELS[p.sync?.status] || '';
  return (
    <tr>
      <td>
        <div className="cell-product">
          <img src={mainPhoto(p)} alt="" onError={onSellerImageError} />
          <div>
            <strong>{p.name}</strong>
            {p.brand && <div className="muted" style={{ fontSize: 11 }}>{p.brand}</div>}
            {(p.images?.length || 0) > 1 && <div className="muted" style={{ fontSize: 11 }}>{p.images.length} photos</div>}
          </div>
        </div>
      </td>
      <td>{p.category}</td>
      <td>{formatCurrency(p.price)}</td>
      <td>{p.stock} <StatusBadge status={stockLabel(p.stock)} /></td>
      <td><span className="muted">{p.sample ? 'Demo only' : 'Listed'}</span></td>
      <td>{syncLabel ? <StatusBadge status={syncLabel} /> : <span className="muted">—</span>}</td>
      <td>
        <div className="row-actions">
          <button type="button" className="button button-outline" onClick={() => onEdit(p)} aria-label={`Edit ${p.name}`}>Edit</button>
          <button type="button" className="button button-outline danger" onClick={() => onDelete(p)} aria-label={`Delete ${p.name}`}>Delete</button>
        </div>
      </td>
    </tr>
  );
});

export default function SellerProducts() {
  const { data, mine, addProduct, updateProduct, deleteProduct } = useSeller();
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(params.get('add') === '1' ? 'new' : null); // null | 'new' | product
  const [toDelete, setToDelete] = useState(null);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const dq = useDebounce(q, 250).trim().toLowerCase();

  const rows = useMemo(() => mine.products
    .filter((p) => (!dq || `${p.name} ${p.brand}`.toLowerCase().includes(dq)) && (!category || p.category === category))
    .sort(SORTS[sort]), [mine.products, dq, category, sort]);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visible = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const onEdit = useCallback((p) => setEditing(p), []);
  const onDelete = useCallback((p) => setToDelete(p), []);

  const closeForm = () => {
    setEditing(null);
    if (params.has('add')) { const next = new URLSearchParams(params); next.delete('add'); setParams(next, { replace: true }); }
  };

  const lowStockNote = (v) => (v.stock <= 0 ? ' It is out of stock.' : v.stock <= LOW_STOCK_LIMIT ? ` Low stock: only ${v.stock} left.` : '');

  const save = (values) => {
    const used = JSON.stringify(data).length;
    const oldPhotos = editing !== 'new' ? photoBytes(editing.images?.length ? editing.images : [editing.image]) : 0;
    if (used - oldPhotos + photoBytes(values.images) > STORAGE_BUDGET) {
      showToast('Browser storage is almost full. Remove a photo or an old product and try again.');
      return;
    }
    if (editing === 'new') {
      const product = addProduct({ ...values, sync: { status: SYNC_ENABLED ? 'pending' : 'local' } });
      if (!product) { showToast('Could not save: your browser storage is full.'); return; }
      showToast(`“${values.name}” added.${lowStockNote(values)}`);
      // POST to the demo API in the background; the badge in the table shows the result
      if (SYNC_ENABLED) syncCreate(product).then((sync) => updateProduct(product.id, { sync }));
    } else {
      const merged = { ...editing, ...values };
      if (!updateProduct(editing.id, { ...values, ...(editing.sample ? {} : { sync: { ...editing.sync, status: SYNC_ENABLED ? 'pending' : 'local' } }) })) { showToast('Could not save: your browser storage is full.'); return; }
      showToast(`“${values.name}” updated.${lowStockNote(values)}`);
      if (SYNC_ENABLED && !editing.sample) {
        // PUT when the API already knows this product, otherwise create it now
        (editing.sync?.apiId != null ? syncUpdate(merged) : syncCreate(merged)).then((sync) => updateProduct(editing.id, { sync }));
      }
    }
    closeForm();
  };

  const confirmDelete = () => {
    const { id, name, sample, sync } = toDelete;
    deleteProduct(id);
    showToast(`“${name}” deleted.`);
    if (!sample && sync?.apiId != null) syncDelete(sync.apiId); // DELETE on the demo API, fire and forget
    setToDelete(null);
  };

  return (
    <>
      <div className="seller-toolbar">
        <div className="catalog-search">
          <input type="search" placeholder="Search your products" aria-label="Search your products" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        </div>
        <select aria-label="Filter by category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
          <option value="">All categories</option>
          {SELLER_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select aria-label="Sort products" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">Newest first</option>
          <option value="name">Name A–Z</option>
          <option value="price-asc">Price: low to high</option>
          <option value="price-desc">Price: high to low</option>
          <option value="stock-asc">Lowest stock</option>
        </select>
        {!editing && <button type="button" className="button button-lime" onClick={() => setEditing('new')}>＋ Add product</button>}
      </div>

      {editing && (
        // key forces a fresh form when switching between "add" and "edit another product"
        <ProductForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? null : editing} onSubmit={save} onCancel={closeForm} />
      )}

      {mine.products.length === 0 ? (
        <EmptyState title="No products yet" message="Click “Add product”, take a photo of what you want to sell, and set a price." />
      ) : rows.length === 0 ? (
        <EmptyState title="No products match" message="Try a different search or category." />
      ) : (
        <>
          <p className="muted" aria-live="polite">{rows.length} product{rows.length === 1 ? '' : 's'}</p>
          <div className="table-scroll">
            <table className="data-table" data-testid="products-table">
              <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>In shop</th><th>Demo API</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {visible.map((p) => <ProductRow key={p.id} product={p} onEdit={onEdit} onDelete={onDelete} />)}
              </tbody>
            </table>
          </div>
          <Pagination page={safePage} totalPages={totalPages} onChange={setPage} />
        </>
      )}

      <Modal open={Boolean(toDelete)} title="Delete product?" onClose={() => setToDelete(null)}>
        <p className="muted">“{toDelete?.name}” will be removed from your store{toDelete && !toDelete.sample ? ' and from the NovaTech shop' : ''}. Past orders keep their record. This cannot be undone.</p>
        <div className="state-actions" style={{ justifyContent: 'flex-start', marginTop: 20 }}>
          <button type="button" className="button button-outline" onClick={() => setToDelete(null)}>Keep it</button>
          <button type="button" className="button button-lime" onClick={confirmDelete}>Yes, delete</button>
        </div>
      </Modal>
    </>
  );
}
