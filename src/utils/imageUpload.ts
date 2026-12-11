import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../firebase';

const MAX_DIMENSION = 900;
const MAX_INLINE_LENGTH = 115000; // allows up to 6 inline gallery photos comfortably below Firestore 1 MiB cap

function readFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file.'));
    };
    img.src = objectUrl;
  });
}

function renderCompressedCanvas(
  img: HTMLImageElement,
  maxSize: number,
): HTMLCanvasElement {
  const ratio = Math.min(1, maxSize / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * ratio));
  const height = Math.max(1, Math.round(img.height * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas compression is unavailable in this browser.');
  ctx.fillStyle = '#F4F4F5';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode image.'));
      },
      'image/jpeg',
      quality,
    );
  });
}

export interface UploadedImageResult {
  url: string;
  mode: 'storage' | 'optimized-inline';
}

/**
 * Compresses an uploaded product image to a crisp retail 4:3/proportional JPEG,
 * tries uploading to Firebase Storage first, and falls back to a compact inline
 * JPEG (< 200 KB) if the Storage bucket isn't enabled yet so photo uploads always work.
 */
export async function processAndUploadProductImage(
  file: File,
  skuOrSlug: string,
): Promise<UploadedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image is too large (max 15 MB before compression).');
  }

  const img = await readFileAsImage(file);
  const safeSlug = skuOrSlug.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'item';

  // First try Firebase Storage with a crisp 900px JPEG
  try {
    const canvas = renderCompressedCanvas(img, MAX_DIMENSION);
    const blob = await canvasToBlob(canvas, 0.82);
    const rand = Math.random().toString(36).slice(2, 6);
    const storageRef = ref(storage, `products/${safeSlug}_${Date.now()}_${rand}.jpg`);
    await Promise.race([
      uploadBytes(storageRef, blob, { contentType: 'image/jpeg' }),
      new Promise((_, reject) =>
        window.setTimeout(() => reject(new Error('storage-timeout')), 4500),
      ),
    ]);
    const url = await getDownloadURL(storageRef);
    return { url, mode: 'storage' };
  } catch {
    // Fallback: compress cleanly so up to 6 photos fit inside one Firestore document
    const attempts: [number, number][] = [
      [720, 0.74],
      [640, 0.68],
      [560, 0.62],
      [480, 0.58],
      [400, 0.52],
    ];
    for (const [size, quality] of attempts) {
      const canvas = renderCompressedCanvas(img, size);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= MAX_INLINE_LENGTH) {
        return { url: dataUrl, mode: 'optimized-inline' };
      }
    }
    throw new Error(
      'Could not compress image small enough. Try a smaller photo or paste an HTTPS image link.',
    );
  }
}
