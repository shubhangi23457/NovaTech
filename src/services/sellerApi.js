/**
 * Demo REST calls for the seller dashboard (POST / PUT / DELETE with fetch).
 *
 * DummyJSON is a *simulated* API: it answers write requests as if they worked but never stores
 * anything (and answers 404 to PUT/DELETE for ids it does not already know). So:
 *   - the product is ALWAYS saved locally first (that is the real storage in this front-end-only app);
 *   - then it is sent to the API, and the result is shown as a small badge:
 *       synced    the API accepted it (2xx)
 *       simulated the API replied 404: it is a demo server that keeps no new records
 *       local     the API could not be reached or refused it: kept in this browser only
 * Requests are retried on network errors / 5xx / 429 through the same withRetry() as the catalog.
 */
import { API_BASE, ApiError, withRetry } from './productService.js';

export const SYNC_ENABLED = import.meta.env?.VITE_SELLER_API_SYNC !== 'false';

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const now = () => new Date().toISOString();

// Photos are data URLs (hundreds of KB) so they are not sent to the demo API.
const toPayload = (p) => ({ title: p.name, description: p.description || '', price: p.price, stock: p.stock, brand: p.brand || '', category: slug(p.category) });

async function send(method, path, body) {
  const res = await withRetry(async () => {
    let r;
    try {
      r = await fetch(`${API_BASE}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    } catch {
      throw new ApiError('Could not reach the demo API.', { kind: 'network' });
    }
    if (r.status >= 500 || r.status === 429) throw new ApiError(`The demo API returned an error (${r.status}).`, { status: r.status, kind: 'http' });
    return r;
  });
  let data = null;
  try { data = await res.json(); } catch { /* some replies have no body */ }
  return { ok: res.ok, status: res.status, data };
}

/** POST /products/add */
export async function syncCreate(product) {
  if (!SYNC_ENABLED) return { status: 'local' };
  try {
    const r = await send('POST', '/products/add', toPayload(product));
    return r.ok ? { status: 'synced', apiId: r.data?.id, at: now() } : { status: 'local' };
  } catch {
    return { status: 'local' };
  }
}

/** PUT /products/:apiId */
export async function syncUpdate(product) {
  const apiId = product.sync?.apiId;
  if (!SYNC_ENABLED || apiId == null) return { status: 'local' };
  try {
    const r = await send('PUT', `/products/${encodeURIComponent(apiId)}`, toPayload(product));
    if (r.ok) return { status: 'synced', apiId, at: now() };
    return r.status === 404 ? { status: 'simulated', apiId, at: now() } : { status: 'local', apiId };
  } catch {
    return { status: 'local', apiId };
  }
}

/** DELETE /products/:apiId (fire and forget: the product is already gone locally). */
export async function syncDelete(apiId) {
  if (!SYNC_ENABLED || apiId == null) return { status: 'local' };
  try {
    const r = await send('DELETE', `/products/${encodeURIComponent(apiId)}`);
    return r.ok ? { status: 'synced' } : r.status === 404 ? { status: 'simulated' } : { status: 'local' };
  } catch {
    return { status: 'local' };
  }
}

export const SYNC_LABELS = { pending: 'Syncing', synced: 'Synced', simulated: 'Simulated', local: 'Local only' };
