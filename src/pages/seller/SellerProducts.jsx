import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSeller } from '../../hooks/useSeller.js';
import { useToast } from '../../hooks/useToast.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { LOW_STOCK_LIMIT, SELLER_CATEGORIES } from '../../services/sellerService.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { onSellerImageError, PLACEHOLDER_IMAGE } from '../../utils/image.js';
import EmptyState from '../../components/EmptyState.jsx';
import Modal from '../../components/Modal.jsx';
import Pagination from '../../components/Pagination.jsx';
import StatusBadge from '../../components/seller/StatusBadge.jsx';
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
const stockBadge = (stock) => (stock <= 0 ? 'Cancelled' : stock <= LOW_STOCK_LIMIT ? 'Pending' : 'Delivered');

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

  const closeForm = () => {
    setEditing(null);
    if (params.has('add')) { const next = new URLSearchParams(params); next.delete('add'); setParams(next, { replace: true }); }
  };

  const save = (values) => {
    const used = JSON.stringify(data).length;
    const oldImage = editing !== 'new' ? (editing.image || '').length : 0;
    if (used - oldImage + (values.image || '').length > STORAGE_BUDGET) {
      showToast('Browser storage is almost full. Remove a photo or an old product and try again.');
      return;
    }
    if (editing === 'new') {
      addProduct(values);
      showToast(`“${values.name}” added.`);
    } else {
      updateProduct(editing.id, values);
      showToast(`“${values.name}” updated.`);
    }
    closeForm();
  };

  const confirmDelete = () => {
    deleteProduct(toDelete.id);
    showToast(`“${toDelete.name}” deleted.`);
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
              <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>In shop</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="cell-product">
                        <img src={p.image || PLACEHOLDER_IMAGE} alt="" onError={onSellerImageError} />
                        <div><strong>{p.name}</strong>{p.brand && <div className="muted" style={{ fontSize: 11 }}>{p.brand}</div>}</div>
                      </div>
                    </td>
                    <td>{p.category}</td>
                    <td>{formatCurrency(p.price)}</td>
                    <td>{p.stock} <StatusBadge status={stockLabel(p.stock)} /></td>
                    <td><span className="muted">{p.sample ? 'Demo only' : 'Listed'}</span></td>
                    <td><div className="row-actions">
                      <button type="button" className="button button-outline" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>Edit</button>
                      <button type="button" className="button button-outline danger" onClick={() => setToDelete(p)} aria-label={`Delete ${p.name}`}>Delete</button>
                    </div></td>
                  </tr>
                ))}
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
