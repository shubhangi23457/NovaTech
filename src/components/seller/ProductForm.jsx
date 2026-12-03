import { useRef, useState } from 'react';
import { validateProduct } from '../../utils/validation.js';
import { compressImageFile, onSellerImageError, PLACEHOLDER_IMAGE } from '../../utils/image.js';
import { SELLER_CATEGORIES } from '../../services/sellerService.js';
import FormInput from '../FormInput.jsx';
import Modal from '../Modal.jsx';
import CameraCapture from '../CameraCapture.jsx';

const EMPTY = { name: '', category: '', price: '', stock: '', brand: '', description: '', image: '' };

/** Add / edit product form with a camera button and a gallery upload fallback. */
export default function ProductForm({ initial, onSubmit, onCancel }) {
  const [values, setValues] = useState(() => (initial ? { ...EMPTY, ...initial, price: String(initial.price), stock: String(initial.stock) } : EMPTY));
  const [errors, setErrors] = useState({});
  const [cameraOpen, setCameraOpen] = useState(false);
  const [imageError, setImageError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const editing = Boolean(initial);
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allows choosing the same file again
    if (!file) return;
    setBusy(true);
    setImageError('');
    try {
      const image = await compressImageFile(file);
      setValues((v) => ({ ...v, image }));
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
      brand: values.brand.trim(), description: values.description.trim(), image: values.image,
    });
  };

  return (
    <>
      <form className="box seller-form" onSubmit={submit} noValidate aria-label={editing ? 'Edit product' : 'Add product'}>
        <h3>{editing ? 'Edit product' : 'Add a new product'}</h3>

        <div className="photo-field">
          <div className="photo-preview">
            <img src={values.image || PLACEHOLDER_IMAGE} alt={values.image ? 'Product preview' : 'No photo yet'} onError={onSellerImageError} />
          </div>
          <div className="photo-actions">
            <strong>Product photo</strong>
            <p className="muted">Take a photo with your camera or upload one. Photos are resized to keep the page fast.</p>
            <div className="state-actions" style={{ justifyContent: 'flex-start' }}>
              <button type="button" className="button button-lime" onClick={() => setCameraOpen(true)}>📷 Take photo</button>
              <button type="button" className="button button-outline" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? 'Processing…' : 'Upload photo'}</button>
              {values.image && <button type="button" className="button button-outline" onClick={() => setValues((v) => ({ ...v, image: '' }))}>Remove</button>}
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} data-testid="photo-input" />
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
          onCapture={(image) => { setValues((v) => ({ ...v, image })); setImageError(''); setCameraOpen(false); }}
          onCancel={() => setCameraOpen(false)}
        />
      </Modal>
    </>
  );
}
