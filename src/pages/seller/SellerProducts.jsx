import { memo, useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSeller } from '../../hooks/useSeller.js';
import { useToast } from '../../hooks/useToast.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { LOW_STOCK_LIMIT, SELLER_CATEGORIES } from '../../services/sellerService.js';
import { SYNC_ENABLED, SYNC_LABELS, syncCreate, syncDelete, syncUpdate } from '../../services/sellerApi.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { PLACEHOLDER_IMAGE, onSellerImageError, photoBytes } from '../../utils/image.js';
import { resolveScheduledOffer } from '../../utils/specs.js';
import EmptyState from '../../components/EmptyState.jsx';
import Modal from '../../components/Modal.jsx';
import Pagination from '../../components/Pagination.jsx';
import StatusBadge from '../../components/seller/StatusBadge.jsx';
import ProductForm from '../../components/seller/ProductForm.jsx';
import BulkImportModal from '../../components/seller/BulkImportModal.jsx';
import BulkPriceModal from '../../components/seller/BulkPriceModal.jsx';

const PAGE_SIZE = 8;
const STORAGE_BUDGET = 4_200_000;
const SORTS = {
  newest: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)),
  name: (a, b) => a.name.localeCompare(b.name),
  'price-asc': (a, b) => a.price - b.price,
  'price-desc': (a, b) => b.price - a.price,
  'stock-asc': (a, b) => a.stock - b.stock,
};

const stockLabel = (stock) => (stock <= 0 ? 'Out of stock' : stock <= LOW_STOCK_LIMIT ? 'Low stock' : 'In stock');
const mainPhoto = (p) => p.images?.[0] || p.image || PLACEHOLDER_IMAGE;

const ProductRow = memo(function ProductRow({ product: p, checked, onCheck, onEdit, onDelete }) {
  const syncLabel = p.sample ? '' : SYNC_LABELS[p.sync?.status] || '';
  const offer = resolveScheduledOffer({ basePrice: p.price, price: p.price, scheduledDiscount: p.scheduledDiscount });
  return (
    <tr>
      <td>
        <input type="checkbox" checked={checked} onChange={() => onCheck(p.id)} aria-label={`Select ${p.name}`} />
      </td>
      <td>
        <div className="cell-product">
          <img src={mainPhoto(p)} alt="" onError={onSellerImageError} />
          <div>
            <strong>{p.name}</strong>
            {p.brand && <div className="muted" style={{ fontSize: 11 }}>{p.brand}</div>}
            <div className="muted" style={{ fontSize: 11 }}>
              {(p.images?.length || 0) > 1 && `${p.images.length} photos · `}
              {(p.variants?.length || 0) > 0 && `${p.variants.length} variants · `}
              {offer.activeOffer && <span className="badge badge-delivered">{offer.activeOffer.label}</span>}
            </div>
          </div>
        </div>
      </td>
      <td>{p.category}</td>
      <td>
        {formatCurrency(offer.effectivePrice)}
        {offer.oldPrice && <div className="muted struck" style={{ fontSize: 11 }}>{formatCurrency(offer.oldPrice)}</div>}
      </td>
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
  const { data, mine, addProduct, updateProduct, bulkUpdatePrices, deleteProduct } = useSeller();
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(params.get('add') === '1' ? 'new' : null);
  const [toDelete, setToDelete] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [bulkPriceOpen, setBulkPriceOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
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
  const toggleSelect = useCallback((id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const allVisibleSelected = visible.length > 0 && visible.every((p) => selectedIds.includes(p.id));
  const toggleAllVisible = () => {
    if (allVisibleSelected) setSelectedIds((prev) => prev.filter((id) => !visible.some((v) => v.id === id)));
    else setSelectedIds((prev) => [...new Set([...prev, ...visible.map((v) => v.id)])]);
  };

  const selectedProducts = useMemo(() => mine.products.filter((p) => selectedIds.includes(p.id)), [mine.products, selectedIds]);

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
      if (SYNC_ENABLED) syncCreate(product).then((sync) => updateProduct(product.id, { sync }));
    } else {
      const merged = { ...editing, ...values };
      if (!updateProduct(editing.id, { ...values, ...(editing.sample ? {} : { sync: { ...editing.sync, status: SYNC_ENABLED ? 'pending' : 'local' } }) })) { showToast('Could not save: your browser storage is full.'); return; }
      showToast(`“${values.name}” updated.${lowStockNote(values)}`);
      if (SYNC_ENABLED && !editing.sample) {
        (editing.sync?.apiId != null ? syncUpdate(merged) : syncCreate(merged)).then((sync) => updateProduct(editing.id, { sync }));
      }
    }
    closeForm();
  };

  const handleBulkImport = (validRows) => {
    let imported = 0;
    let failed = 0;
    for (const r of validRows) {
      const created = addProduct({
        name: r.name,
        category: r.category,
        price: r.price,
        costPrice: r.costPrice,
        stock: r.stock,
        brand: r.brand,
        description: r.description,
        specs: r.specs,
        images: [],
        image: '',
        sync: { status: 'local' },
      });
      if (created) imported += 1;
      else failed += 1;
    }
    showToast(`Imported ${imported} product${imported === 1 ? '' : 's'}.`);
    return { imported, failed };
  };

  const confirmDelete = () => {
    const { id, name, sample, sync } = toDelete;
    deleteProduct(id);
    setSelectedIds((prev) => prev.filter((x) => x !== id));
    showToast(`“${name}” deleted.`);
    if (!sample && sync?.apiId != null) syncDelete(sync.apiId);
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
        {selectedProducts.length > 0 && (
          <button type="button" className="button button-outline" onClick={() => setBulkPriceOpen(true)}>
            Bulk Price ({selectedProducts.length})
          </button>
        )}
        <button type="button" className="button button-outline" onClick={() => setImportOpen(true)}>
          Bulk Import (CSV/XLSX)
        </button>
        {!editing && <button type="button" className="button button-lime" onClick={() => setEditing('new')}>＋ Add product</button>}
      </div>

      {editing && (
        <ProductForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? null : editing} onSubmit={save} onCancel={closeForm} />
      )}

      {mine.products.length === 0 ? (
        <EmptyState title="No products yet" message="Click “Add product” or use Bulk Import (CSV/XLSX) to list products." />
      ) : rows.length === 0 ? (
        <EmptyState title="No products match" message="Try a different search or category." />
      ) : (
        <>
          <p className="muted" aria-live="polite">{rows.length} product{rows.length === 1 ? '' : 's'}</p>
          <div className="table-scroll">
            <table className="data-table" data-testid="products-table">
              <thead>
                <tr>
                  <th><input type="checkbox" checked={allVisibleSelected} onChange={toggleAllVisible} aria-label="Select all visible products" /></th>
                  <th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>In shop</th><th>Demo API</th><th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <ProductRow
                    key={p.id}
                    product={p}
                    checked={selectedIds.includes(p.id)}
                    onCheck={toggleSelect}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={safePage} totalPages={totalPages} onChange={setPage} />
        </>
      )}

      <BulkImportModal open={importOpen} onClose={() => setImportOpen(false)} existingProducts={mine.products} onImport={handleBulkImport} />
      <BulkPriceModal
        open={bulkPriceOpen}
        onClose={() => setBulkPriceOpen(false)}
        products={selectedProducts}
        onApply={(updates) => {
          bulkUpdatePrices(updates);
          setSelectedIds([]);
          showToast(`Updated prices for ${updates.length} product${updates.length === 1 ? '' : 's'}.`);
        }}
      />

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
