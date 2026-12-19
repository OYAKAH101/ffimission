import { imageKind, MIME_BY_KIND } from './images.js';

// Scans and receipts: a photo or a PDF, judged by its first bytes, never by its name.
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export function fileKind(buf) {
  if (!Buffer.isBuffer(buf)) return null;
  if (buf.length > 5 && buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  return imageKind(buf);
}
export const FILE_MIME = { ...MIME_BY_KIND, pdf: 'application/pdf' };

export const cleanTitle = (value, fallback) => {
  const t = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
  return t || fallback;
};
