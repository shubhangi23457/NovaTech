import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { useSeller } from '../../hooks/useSeller.js';
import { useToast } from '../../hooks/useToast.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { SELLER_CATEGORIES } from '../../services/sellerService.js';
import { validateSeller } from '../../utils/validation.js';
import FormInput, { CheckboxField } from '../../components/FormInput.jsx';

function ApplicationForm({ user }) {
  const { registerSeller } = useSeller();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [values, setValues] = useState({ business: '', contact: user.name, email: user.email, phone: user.phone || '', category: '' });
  const [withSample, setWithSample] = useState(true);
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    const errs = validateSeller(values);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const saved = registerSeller({ business: values.business.trim(), contact: values.contact.trim(), email: values.email.trim(), phone: values.phone.trim(), category: values.category, withSample });
    if (!saved) { showToast('Could not save your seller account: browser storage is full.'); return; }
    showToast(`Welcome, ${values.business.trim()}! Your seller account is ready.`);
    navigate('/seller/dashboard');
  };

  return (
    <div className="account-tab-content" style={{ background: 'var(--card-bg)' }}>
      <h3>Seller registration</h3>
      <p className="muted" style={{ marginBottom: 20 }}>Tell us about your business. Your account opens instantly in this demo.</p>
      <form className="form-stack" onSubmit={submit} noValidate>
        <FormInput id="seller-biz" label="Business name" placeholder="e.g. Apex Electronics Ltd" value={values.business} onChange={set('business')} error={errors.business} />
        <FormInput id="seller-contact" label="Seller / contact name" value={values.contact} onChange={set('contact')} error={errors.contact} />
        <FormInput id="seller-email" type="email" label="Business email" placeholder="seller@business.com" value={values.email} onChange={set('email')} error={errors.email} />
        <FormInput id="seller-phone" type="tel" label="Phone number" placeholder="9876543210" value={values.phone} onChange={set('phone')} error={errors.phone} />
        <FormInput id="seller-cat" as="select" label="Primary product category" value={values.category} onChange={set('category')} error={errors.category}>
          <option value="">Select category</option>
          {SELLER_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </FormInput>
        <CheckboxField id="seller-sample" label="Start with sample sales data so I can see the charts" checked={withSample} onChange={(e) => setWithSample(e.target.checked)} />
        <button className="button button-lime" type="submit" style={{ marginTop: 10 }}>Open my seller account <span></span></button>
      </form>
    </div>
  );
}

export default function SellerLanding() {
  useDocumentTitle('Sell Your Product');
  const { isAuthenticated, user } = useAuth();
  const { mySeller } = useSeller();

  let panel;
  if (!isAuthenticated) {
    panel = (
      <div className="account-tab-content" style={{ background: 'var(--card-bg)' }}>
        <h3>Sign in to start selling</h3>
        <p className="muted" style={{ marginBottom: 20 }}>You need a NovaTech account before you can open a seller account.</p>
        <div className="state-actions" style={{ justifyContent: 'flex-start' }}>
          <Link to="/login" state={{ from: { pathname: '/seller' } }} className="button button-lime">Sign in <span></span></Link>
          <Link to="/register" className="button button-outline">Create an account</Link>
        </div>
      </div>
    );
  } else if (mySeller) {
    panel = (
      <div className="account-tab-content" style={{ background: 'var(--card-bg)' }}>
        <h3>Welcome back, {mySeller.business}</h3>
        <p className="muted" style={{ marginBottom: 20 }}>Account status: <strong>{mySeller.status}</strong></p>
        <div className="state-actions" style={{ justifyContent: 'flex-start' }}>
          <Link to="/seller/dashboard/products?add=1" className="button button-lime">📷 Photograph &amp; list a product <span></span></Link>
          <Link to="/seller/dashboard" className="button button-outline">Open dashboard</Link>
        </div>
      </div>
    );
  } else {
    panel = <ApplicationForm user={user} />;
  }

  return (
    <div className="section-wrap product-page-wrap">
      <div className="section-heading" style={{ marginBottom: 24 }}>
        <div><p className="eyebrow"><span></span> Partner With Us</p><h2>Sell Your Product on NovaTech</h2></div>
      </div>
      <div className="seller-landing-layout">
        <div style={{ lineHeight: 1.7 }}>
          <h3>Why sell with NovaTech?</h3>
          <p className="muted">Reach tech-savvy buyers across the country looking for verified, premium electronics.</p>
          <div style={{ display: 'grid', gap: 16, marginTop: 24 }}>
            {[['Photograph and list in a minute', 'Use your phone or laptop camera to capture the product, set a price and stock, and it is live in the shop.'],
              ['Track everything in one dashboard', 'Revenue, orders, customers and stock with charts, plus order status updates and cancellations.'],
              ['Low commission rates', 'Keep more of your profits with transparent, seller-friendly fee structures.']].map(([t, d]) => (
              <div key={t} className="box"><strong style={{ color: 'var(--lime-text)', fontSize: 18 }}>{t}</strong><p className="muted" style={{ margin: '6px 0 0', fontSize: 12 }}>{d}</p></div>
            ))}
          </div>
        </div>
        {panel}
      </div>
    </div>
  );
}
