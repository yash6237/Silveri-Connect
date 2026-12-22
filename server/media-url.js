/**
 * Media URL helpers.
 *
 * Uploaded images are immutable blobs addressed by a random `img_...` id.
 * `/api/media/...` was served with a bad binary encoding through the Netlify
 * function adapter and cached as immutable, so every stored logo/menu URL is
 * emitted under the binary-safe `/api/media2/...` namespace instead. The old
 * route stays readable for direct links, while writes canonicalize to v2.
 */
export const MEDIA_URL_RE = /^\/api\/media2?\/[A-Za-z0-9_]+$/;

/** Canonical media URL, or "" when the value is not an uploaded media path. */
export function normalizeMediaUrl(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!MEDIA_URL_RE.test(trimmed)) return "";
  return trimmed.replace(/^\/api\/media\//, "/api/media2/").slice(0, 500);
}

/** Uploaded media path or an https URL; anything else becomes "". */
export function cleanLogoUrl(value) {
  const media = normalizeMediaUrl(value);
  if (media) return media;
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return /^https:\/\//i.test(trimmed) ? trimmed.slice(0, 500) : "";
}
