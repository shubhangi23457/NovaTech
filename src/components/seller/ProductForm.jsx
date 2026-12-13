import { useMemo, useRef, useState } from 'react';
import { validateProduct } from '../../utils/validation.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { MAX_PRODUCT_PHOTOS, PLACEHOLDER_IMAGE, compressImageFile } from '../../utils/image.js';
import { SELLER_CATEGORIES } from '../../services/sellerService.js';
import FormInput from '../FormInput.jsx';
import Modal from '../Modal.jsx';
import CameraCapture from '../CameraCapture.jsx';

const EMPTY = { name: '', category: '', price: '', costPrice: '', stock: '', brand: '', description: '' };
const EMPTY_SPECS = { ram: '', storage: '', processor: '', battery: '', display: '', warranty: '' };
const EMPTY_DISCOUNT = { active: false, discountPct: '', label: '', startAt: '', endAt: '' };

/** Products made before multi-photo support only have `image`; treat that as a one-photo list. */
const photosOf = (p) => (Array.isArray(p?.images) && p.images.length ? p.images : p?.image ? [p.image] : []);

/** Add / edit product form: photos, optional cost price, hardware specs, variants, and scheduled discounts. */
export default function ProductForm({ initial, onSubmit, onCancel }) {
  const [values, setValues] = useState(() => (initial ? {
    ...EMPTY,
    name: initial.name,
    category: initial.category,
    price: String(initial.price),
    costPrice: initial.costPrice != null ? String(initial.costPrice) : '',
    stock: String(initial.stock),
    brand: initial.brand || '',
    description: initial.description || '',
  } : EMPTY));
  const [specs, setSpecs] = useState(() => ({ ...EMPTY_SPECS, ...(initial?.specs || {}) }));
  const [variants, setVariants] = useState(() => (Array.isArray(initial?.variants) ? initial.variants : []));
  const [variantDraft, setVariantDraft] = useState({ color: '', ram: '', storage: '', size: '', price: '', stock: '', image: '' });
  const [discount, setDiscount] = useState(() => ({ ...EMPTY_DISCOUNT, ...(initial?.scheduledDiscount || {}) }));
  const [images, setImages] = useState(() => photosOf(initial));
  const [errors, setErrors] = useState({});
  const [cameraOpen, setCameraOpen] = useState(false);
  const [imageError, setImageError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const variantFileRef = useRef(null);
  const editing = Boolean(initial);
  const full = images.length >= MAX_PRODUCT_PHOTOS;
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

  const profitPreview = useMemo(() => {
    const sp = Number(values.price);
    const cp = values.costPrice !== '' ? Number(values.costPrice) : null;
    const stock = variants.length
      ? variants.reduce((s, v) => s + Math.max(0, Number(v.stock) || 0), 0)
      : Math.max(0, Math.floor(Number(values.stock) || 0));
    const discPct = discount.active && Number(discount.discountPct) > 0
      ? Math.min(90, Math.max(0, Number(discount.discountPct)))
      : 0;
    const hasSp = Number.isFinite(sp) && sp > 0;
    const effectiveSp = hasSp ? Math.max(1, Math.round(sp * (1 - discPct / 100))) : 0;
    const hasCost = cp !== null && Number.isFinite(cp) && cp >= 0;
    const unitProfit = hasSp && hasCost ? Math.round(effectiveSp - cp) : null;
    const marginPct = unitProfit !== null && effectiveSp > 0 ? Math.round((unitProfit / effectiveSp) * 100) : null;
    const totalProfit = unitProfit !== null ? Math.round(unitProfit * stock) : null;
    return { sp: hasSp ? sp : 0, effectiveSp, cp, hasCost, discPct, stock, unitProfit, marginPct, totalProfit };
  }, [values.price, values.costPrice, values.stock, discount.active, discount.discountPct, variants]);
  const addImage = (src) => setImages((list) => (list.length >= MAX_PRODUCT_PHOTOS ? list : [...list, src]));
  const removeAt = (i) => setImages((list) => list.filter((_, idx) => idx !== i));
  const makeMain = (i) => setImages((list) => [list[i], ...list.filter((_, idx) => idx !== i)]);

  const onFiles = async (e) => {
    const files = [...(e.target.files || [])].slice(0, MAX_PRODUCT_PHOTOS - images.length);
    e.target.value = ''; // allows choosing the same file again
    if (!files.length) return;
    setBusy(true);
    setImageError('');
    try {
      for (const file of files) addImage(await compressImageFile(file));
    } catch (err) {
      setImageError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const onVariantFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const src = await compressImageFile(file);
      setVariantDraft((d) => ({ ...d, image: src }));
    } catch (err) {
      setImageError(err.message);
    }
  };

  const addVariant = () => {
    const labelParts = [variantDraft.color, variantDraft.ram, variantDraft.storage, variantDraft.size].map((s) => s.trim()).filter(Boolean);
    const vPrice = Number(variantDraft.price || values.price);
    const vStock = Number(variantDraft.stock || 0);
    if (!labelParts.length || !(vPrice > 0) || !Number.isInteger(vStock) || vStock < 0) {
      setImageError('Variant requires at least one attribute (colour/RAM/storage/size), a valid price, and whole-number stock.');
      return;
    }
    setImageError('');
    setVariants((prev) => [
      ...prev,
      {
        id: `var_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
        color: variantDraft.color.trim(),
        ram: variantDraft.ram.trim(),
        storage: variantDraft.storage.trim(),
        size: variantDraft.size.trim(),
        label: labelParts.join(' / '),
        price: vPrice,
        stock: vStock,
        image: variantDraft.image || images[0] || '',
      },
    ]);
    setVariantDraft({ color: '', ram: '', storage: '', size: '', price: '', stock: '', image: '' });
  };

  const submit = (e) => {
    e.preventDefault();
    const errs = validateProduct(values);
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const cleanSpecs = Object.fromEntries(Object.entries(specs).map(([k, v]) => [k, String(v || '').trim()]).filter(([, v]) => v));
    const totalVariantStock = variants.length ? variants.reduce((s, v) => s + Number(v.stock || 0), 0) : Number(values.stock);
    const scheduledDiscount = discount.active && Number(discount.discountPct) > 0
      ? {
          active: true,
          discountPct: Math.min(90, Math.max(1, Number(discount.discountPct))),
          label: discount.label.trim() || `${Math.round(Number(discount.discountPct))}% OFF`,
          startAt: discount.startAt || '',
          endAt: discount.endAt || '',
        }
      : null;

    onSubmit({
      name: values.name.trim(),
      category: values.category,
      price: Number(values.price),
      costPrice: values.costPrice !== '' ? Number(values.costPrice) : null,
      stock: totalVariantStock,
      brand: values.brand.trim(),
      description: values.description.trim(),
      specs: cleanSpecs,
      variants,
      scheduledDiscount,
      images,
      image: images[0] || '',
    });
  };

  return (
    <>
      <form className="box seller-form" onSubmit={submit} noValidate aria-label={editing ? 'Edit product' : 'Add product'}>
        <h3>{editing ? 'Edit product' : 'Add a new product'}</h3>

        <div className="photo-field">
          <div className="photo-strip" role="list" aria-label="Product photos">
            {images.length === 0 && (
              <div className="photo-thumb" role="listitem"><img src={PLACEHOLDER_IMAGE} alt="No photo yet" /></div>
            )}
            {images.map((src, i) => (
              <div className="photo-thumb" role="listitem" key={`${i}-${src.length}`}>
                <img src={src} alt={`Product photo ${i + 1}`} />
                {i === 0 && <span className="photo-main">Main</span>}
                <div className="photo-thumb-actions">
                  {i > 0 && <button type="button" onClick={() => makeMain(i)} aria-label={`Make photo ${i + 1} the main photo`}>★</button>}
                  <button type="button" onClick={() => removeAt(i)} aria-label={`Remove photo ${i + 1}`}>×</button>
                </div>
              </div>
            ))}
          </div>
          <div className="photo-actions">
            <strong>Product photos ({images.length}/{MAX_PRODUCT_PHOTOS})</strong>
            <p className="muted">Take photos with your camera or upload them. The first photo is the main one. Photos are resized to keep the page fast.</p>
            <div className="state-actions" style={{ justifyContent: 'flex-start' }}>
              <button type="button" className="button button-lime" onClick={() => setCameraOpen(true)} disabled={full}>📷 Take photo</button>
              <button type="button" className="button button-outline" onClick={() => fileRef.current?.click()} disabled={busy || full}>{busy ? 'Processing…' : 'Upload photo'}</button>
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onFiles} data-testid="photo-input" />
            {full && <small className="field-hint">You have reached the {MAX_PRODUCT_PHOTOS}-photo limit. Remove one to add another.</small>}
            {imageError && <small className="field-error" role="alert">{imageError}</small>}
          </div>
        </div>

        <div className="form-row">
          <FormInput id="prod-name" label="Product name" value={values.name} onChange={set('name')} error={errors.name} />
          <FormInput id="prod-cat" as="select" label="Category" value={values.category} onChange={set('category')} error={errors.category}>
            <option value="">Select category</option>
            {SELLER_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </FormInput>
          <FormInput id="prod-brand" label="Brand (optional)" value={values.brand} onChange={set('brand')} error={errors.brand} />
        </div>

        <section className="box" style={{ padding: 16 }} aria-labelledby="pricing-profit-title">
          <h4 id="pricing-profit-title" style={{ margin: '0 0 12px' }}>Pricing &amp; Profit Calculator</h4>
          <div className="form-row">
            <FormInput id="prod-price" type="number" step="0.01" min="0" inputMode="decimal" label="Price (₹)" hint="Selling Price (SP)" value={values.price} onChange={set('price')} error={errors.price} />
            <FormInput id="prod-cost" type="number" step="0.01" min="0" inputMode="decimal" label="Cost price (₹, optional)" hint="Cost Price (CP)" value={values.costPrice} onChange={set('costPrice')} error={errors.costPrice} />
            <FormInput
              id="prod-disc-pct"
              type="number"
              step="1"
              min="0"
              max="90"
              inputMode="numeric"
              label="Discount (% optional)"
              hint="Offer off SP"
              value={discount.discountPct}
              onChange={(e) => {
                const val = e.target.value;
                setDiscount((d) => ({ ...d, discountPct: val, active: Number(val) > 0 }));
              }}
            />
            <FormInput id="prod-stock" type="number" step="1" min="0" inputMode="numeric" label="Stock units" value={values.stock} onChange={set('stock')} error={errors.stock} />
          </div>

          <div className="price-summary-strip" data-testid="product-profit-preview" style={{ marginTop: 14, marginBottom: 0 }}>
            <div>
              <small className="muted">Selling Price (SP)</small>
              <strong>
                {profitPreview.effectiveSp > 0 ? formatCurrency(profitPreview.effectiveSp) : '—'}
                {profitPreview.discPct > 0 && profitPreview.sp > 0 && (
                  <del className="muted" style={{ marginLeft: 6, fontSize: 12 }}>{formatCurrency(profitPreview.sp)}</del>
                )}
              </strong>
            </div>
            <div>
              <small className="muted">Cost Price (CP)</small>
              <strong>{profitPreview.hasCost ? formatCurrency(profitPreview.cp) : 'Not set'}</strong>
            </div>
            <div>
              <small className="muted">Profit / Unit</small>
              <strong style={{ color: profitPreview.unitProfit == null ? 'inherit' : profitPreview.unitProfit >= 0 ? '#2a9d4b' : '#e63946' }}>
                {profitPreview.unitProfit != null ? `${formatCurrency(profitPreview.unitProfit)} (${profitPreview.marginPct}%)` : 'Enter SP & CP'}
              </strong>
            </div>
            <div>
              <small className="muted">Total Est. Profit ({profitPreview.stock} units)</small>
              <strong style={{ color: profitPreview.totalProfit == null ? 'inherit' : profitPreview.totalProfit >= 0 ? '#2a9d4b' : '#e63946' }}>
                {profitPreview.totalProfit != null ? formatCurrency(profitPreview.totalProfit) : '—'}
              </strong>
            </div>
          </div>
        </section>
        <FormInput id="prod-desc" as="textarea" rows={3} label="Description (optional)" value={values.description} onChange={set('description')} error={errors.description} hint={`${values.description.length}/500 characters`} />

        <details className="box" style={{ padding: 14 }}>
          <summary style={{ fontWeight: 700, cursor: 'pointer' }}>Hardware Specifications (optional — used in comparison &amp; Ask Nova)</summary>
          <div className="form-row" style={{ marginTop: 12 }}>
            <FormInput id="spec-ram" label="RAM" placeholder="e.g. 16GB LPDDR5" value={specs.ram} onChange={(e) => setSpecs((s) => ({ ...s, ram: e.target.value }))} />
            <FormInput id="spec-storage" label="Storage" placeholder="e.g. 512GB SSD" value={specs.storage} onChange={(e) => setSpecs((s) => ({ ...s, storage: e.target.value }))} />
            <FormInput id="spec-proc" label="Processor" placeholder="e.g. Apple M3" value={specs.processor} onChange={(e) => setSpecs((s) => ({ ...s, processor: e.target.value }))} />
          </div>
          <div className="form-row" style={{ marginTop: 12 }}>
            <FormInput id="spec-bat" label="Battery" placeholder="e.g. 5000mAh" value={specs.battery} onChange={(e) => setSpecs((s) => ({ ...s, battery: e.target.value }))} />
            <FormInput id="spec-disp" label="Display" placeholder="e.g. 6.7-inch OLED" value={specs.display} onChange={(e) => setSpecs((s) => ({ ...s, display: e.target.value }))} />
            <FormInput id="spec-war" label="Warranty" placeholder="e.g. 1 Year Official" value={specs.warranty} onChange={(e) => setSpecs((s) => ({ ...s, warranty: e.target.value }))} />
          </div>
        </details>

        <details className="box" style={{ padding: 14 }}>
          <summary style={{ fontWeight: 700, cursor: 'pointer' }}>Product Variants ({variants.length}) — colour, RAM, storage, size, price &amp; stock</summary>
          <div style={{ marginTop: 12, display: 'grid', gap: 10 }}>
            <div className="form-row">
              <FormInput id="var-color" label="Colour" placeholder="e.g. Midnight Black" value={variantDraft.color} onChange={(e) => setVariantDraft((v) => ({ ...v, color: e.target.value }))} />
              <FormInput id="var-ram" label="RAM" placeholder="e.g. 8GB" value={variantDraft.ram} onChange={(e) => setVariantDraft((v) => ({ ...v, ram: e.target.value }))} />
              <FormInput id="var-storage" label="Storage" placeholder="e.g. 256GB" value={variantDraft.storage} onChange={(e) => setVariantDraft((v) => ({ ...v, storage: e.target.value }))} />
              <FormInput id="var-size" label="Size" placeholder="e.g. 44mm" value={variantDraft.size} onChange={(e) => setVariantDraft((v) => ({ ...v, size: e.target.value }))} />
            </div>
            <div className="form-row">
              <FormInput id="var-price" type="number" min="1" label="Variant Price (₹)" value={variantDraft.price} onChange={(e) => setVariantDraft((v) => ({ ...v, price: e.target.value }))} />
              <FormInput id="var-stock" type="number" min="0" label="Variant Stock" value={variantDraft.stock} onChange={(e) => setVariantDraft((v) => ({ ...v, stock: e.target.value }))} />
              <div className="form-field" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="button button-outline" onClick={() => variantFileRef.current?.click()} style={{ minHeight: 42 }}>
                  {variantDraft.image ? '✓ Image ready' : 'Variant image'}
                </button>
                <input ref={variantFileRef} type="file" accept="image/*" hidden onChange={onVariantFile} />
              </div>
              <div className="form-field" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="button button-outline" onClick={addVariant} style={{ minHeight: 42 }}>+ Add variant</button>
              </div>
            </div>
            {variants.length > 0 && (
              <ul className="review-list">
                {variants.map((v) => (
                  <li key={v.id} className="review" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span><strong>{v.label}</strong> — ₹{v.price} · Stock: {v.stock}</span>
                    <button type="button" className="link-button" onClick={() => setVariants((prev) => prev.filter((x) => x.id !== v.id))}>Remove</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>

        <details className="box" style={{ padding: 14 }}>
          <summary style={{ fontWeight: 700, cursor: 'pointer' }}>Scheduled Discount Offer</summary>
          <div style={{ marginTop: 12, display: 'grid', gap: 12 }}>
            <label className="inline-check" style={{ marginTop: 0 }}>
              <input type="checkbox" checked={discount.active} onChange={(e) => setDiscount((d) => ({ ...d, active: e.target.checked }))} />
              Enable scheduled discount
            </label>
            <div className="form-row">
              <FormInput id="disc-pct" type="number" min="1" max="90" label="Discount (%)" value={discount.discountPct} onChange={(e) => setDiscount((d) => ({ ...d, discountPct: e.target.value }))} />
              <FormInput id="disc-label" label="Offer badge label" placeholder="e.g. Weekend Deal" value={discount.label} onChange={(e) => setDiscount((d) => ({ ...d, label: e.target.value }))} />
              <FormInput id="disc-start" type="date" label="Start date" value={String(discount.startAt || '').slice(0, 10)} onChange={(e) => setDiscount((d) => ({ ...d, startAt: e.target.value }))} />
              <FormInput id="disc-end" type="date" label="End date" value={String(discount.endAt || '').slice(0, 10)} onChange={(e) => setDiscount((d) => ({ ...d, endAt: e.target.value }))} />
            </div>
          </div>
        </details>

        <div className="state-actions" style={{ justifyContent: 'flex-start' }}>
          <button type="submit" className="button button-lime" disabled={busy}>{editing ? 'Save changes' : 'Add product'}</button>
          <button type="button" className="button button-outline" onClick={onCancel}>Cancel</button>
        </div>
      </form>

      <Modal open={cameraOpen} title="Take a product photo" onClose={() => setCameraOpen(false)}>
        <CameraCapture
          onCapture={(image) => { addImage(image); setImageError(''); setCameraOpen(false); }}
          onCancel={() => setCameraOpen(false)}
        />
      </Modal>
    </>
  );
}
