/**
 * Extracts normalized hardware specs from explicit product.specs or text fields.
 * Never invents specifications that do not appear in the product record.
 */
export function extractProductSpecs(product) {
  if (!product) return {};
  const explicit = product.specs && typeof product.specs === 'object' ? product.specs : {};
  const hay = [product.name, product.description, ...(product.tags || [])].filter(Boolean).join(' ');

  const matchFirst = (regex) => {
    const m = hay.match(regex);
    return m ? m[0].trim() : '';
  };

  return {
    ram: explicit.ram || matchFirst(/\b\d{1,3}\s?GB\s?(?:RAM|LPDDR\d?X?|Unified Memory)\b/i) || '',
    storage: explicit.storage || matchFirst(/\b(?:\d{2,4}\s?GB|\d\s?TB)\s?(?:SSD|NVMe|UFS|ROM|Storage)\b/i) || '',
    processor: explicit.processor || matchFirst(/\b(?:Apple\s+M[1-4](?:\s+(?:Pro|Max))?|Intel\s+Core\s+i[3579](?:-\w+)?|AMD\s+Ryzen\s+[3579](?:\s+\w+)?|Snapdragon\s+\d+\s?(?:Gen\s?\d)?|Dimensity\s+\d+|A\d{2}\s+(?:Bionic|Pro))\b/i) || '',
    battery: explicit.battery || matchFirst(/\b\d{3,5}\s?mAh\b|\bup to \d{1,2}\s?hours?\b/i) || '',
    display: explicit.display || matchFirst(/\b\d{1,2}(?:\.\d)?\s?(?:-?\s?inch|")\s?(?:OLED|AMOLED|Retina|LCD|IPS|Display|HD|4K)?\b/i) || '',
    camera: explicit.camera || matchFirst(/\b\d{2,3}\s?MP(?:\s+(?:Triple|Dual|Main|Pro))?\b/i) || '',
    warranty: explicit.warranty || product.warranty || '',
  };
}

/** Evaluates a product's scheduled discount against `now` (defaults to current time). */
export function resolveScheduledOffer(product, now = new Date()) {
  const sd = product?.scheduledDiscount;
  const basePrice = Number(product?.basePrice ?? product?.price ?? 0);
  if (!sd || !sd.active || !(basePrice > 0)) {
    return {
      effectivePrice: Number(product?.price ?? 0),
      oldPrice: product?.oldPrice ?? null,
      discount: Number(product?.discount ?? 0),
      activeOffer: null,
    };
  }
  const t = now.getTime();
  const start = sd.startAt ? new Date(sd.startAt).getTime() : 0;
  const end = sd.endAt ? new Date(sd.endAt).getTime() : Infinity;
  const pct = Number(sd.discountPct || 0);
  if (pct <= 0 || pct >= 95 || Number.isNaN(start) || Number.isNaN(end) || t < start || t > end) {
    return {
      effectivePrice: basePrice,
      oldPrice: null,
      discount: 0,
      activeOffer: null,
    };
  }
  const effectivePrice = Math.max(1, Math.round(basePrice * (1 - pct / 100)));
  return {
    effectivePrice,
    oldPrice: basePrice,
    discount: Math.round(pct),
    activeOffer: {
      label: sd.label || `${Math.round(pct)}% OFF`,
      discountPct: Math.round(pct),
      startAt: sd.startAt || '',
      endAt: sd.endAt || '',
    },
  };
}
