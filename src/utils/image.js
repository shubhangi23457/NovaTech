// Image helpers for the seller camera / upload flow. Everything runs in the browser.
// Photos are shrunk and re-encoded as JPEG so they fit in localStorage (about 5 MB per site).

export const MAX_IMAGE_SIDE = 720;
export const IMAGE_QUALITY = 0.72;
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // refuse absurdly large source files

/** Size to fit inside maxSide x maxSide while keeping the aspect ratio (never upscales). */
export function fitSize(width, height, maxSide = MAX_IMAGE_SIDE) {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 };
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Draw a <video>, <img> or ImageBitmap onto a canvas and return a compressed JPEG data URL. */
export function drawToDataUrl(source, sourceWidth, sourceHeight) {
  const { width, height } = fitSize(sourceWidth, sourceHeight);
  if (!width) throw new Error('The image has no size.');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing is not supported in this browser.');
  ctx.fillStyle = '#ffffff'; // JPEG has no transparency
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', IMAGE_QUALITY);
}

const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That file is not a readable image.'));
    img.src = src;
  });

/** Validate + compress an image File (from the gallery or the phone camera input). */
export async function compressImageFile(file) {
  if (!file || !String(file.type).startsWith('image/')) throw new Error('Please choose an image file (JPG, PNG or WebP).');
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('That image is larger than 8 MB. Please choose a smaller one.');
  const img = await loadImage(await readAsDataUrl(file));
  return drawToDataUrl(img, img.naturalWidth, img.naturalHeight);
}

/** Placeholder that also works when the site is hosted under a sub-path (e.g. /NovaTech/). */
export const PLACEHOLDER_IMAGE = `${import.meta.env?.BASE_URL || '/'}placeholder.svg`;
export const onSellerImageError = (e) => {
  if (!e.currentTarget.src.endsWith('placeholder.svg')) e.currentTarget.src = PLACEHOLDER_IMAGE;
};

export const MAX_PRODUCT_PHOTOS = 4;
/** Total characters of a list of data-URL photos (used to stay inside the localStorage budget). */
export const photoBytes = (images) => (Array.isArray(images) ? images.reduce((n, s) => n + String(s).length, 0) : 0);
