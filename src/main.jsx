import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './styles/style.css';
import './styles/app.css';
import './styles/seller.css';
import './styles/mobile.css';

// BASE_URL comes from VITE_BASE (see vite.config.js): "/" locally and on Vercel/Netlify, "/<repo>/" on GitHub Pages.
const basename = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <App />
    </BrowserRouter>
  </StrictMode>
);

// Progressive Web App: offline support + installable (production builds only, so dev hot-reload is never cached).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => { /* offline support is optional */ });
  });
}

// Core Web Vitals: logged in dev, or in production when the URL contains ?vitals
if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('vitals')) {
  import('./utils/webVitals.js').then((m) => m.reportWebVitals());
}
