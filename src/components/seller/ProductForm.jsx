import { useRef, useState } from 'react';
import { validateProduct } from '../../utils/validation.js';
import { MAX_PRODUCT_PHOTOS, PLACEHOLDER_IMAGE, compressImageFile } from '../../utils/image.js';
import { SELLER_CATEGORIES } from '../../services/sellerService.js';
import FormInput from '../FormInput.jsx';
import Modal from '../Modal.jsx';
import CameraCapture from '../CameraCapture.jsx';

const EMPTY = { name: '', category: '', price: '', stock: '', brand: '', description: '' };

/** Products made before multi-photo support only have `image`; treat that as a one-photo list. */
const photosOf = (p) => (Array.isArray(p?.images) && p.images.length ? p.images : p?.image ? [p.image] : []);

/** Add / edit product form: up to 4 photos from the camera or the gallery; the first one is the main photo. */
export default function ProductForm({ initial, onSubmit, onCancel }) {
  const [values, setValues] = useState(() => (initial ? { ...EMPTY, name: initial.name, category: initial.category, price: String(initial.price), stock: String(initial.stock), brand: initial.brand || '', description: initial.description || '' } : EMPTY));
  const [images, setImages] = useState(() => photosOf(initial));
  const [errors, setErrors] = useState({});
  const [cameraOpen, setCameraOpen] = useState(false);
  const [imageError, setImageError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const editing = Boolean(initial);
  const full = images.length >= MAX_PRODUCT_PHOTOS;
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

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

  const submit = (e) => {
    e.preventDefault();
    const errs = validateProduct(values);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSubmit({
      name: values.name.trim(), category: values.category, price: Number(values.price), stock: Number(values.stock),
      brand: values.brand.trim(), description: values.description.trim(), images, image: images[0] || '',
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
        </div>
        <div className="form-row">
          <FormInput id="prod-price" type="number" step="0.01" min="0" inputMode="decimal" label="Price (₹)" value={values.price} onChange={set('price')} error={errors.price} />
          <FormInput id="prod-stock" type="number" step="1" min="0" inputMode="numeric" label="Stock units" value={values.stock} onChange={set('stock')} error={errors.stock} />
          <FormInput id="prod-brand" label="Brand (optional)" value={values.brand} onChange={set('brand')} error={errors.brand} />
        </div>
        <FormInput id="prod-desc" as="textarea" rows={3} label="Description (optional)" value={values.description} onChange={set('description')} error={errors.description} hint={`${values.description.length}/500 characters`} />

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
