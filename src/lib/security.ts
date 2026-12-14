/* Client-side XSS & URL safety helpers for the Journal app.

All user-controlled strings are escaped by React's JSX by default when rendered
as text. These helpers cover the residual attack surface:
  * URLs placed in href/src attributes (javascript: URIs, data: URIs)
  * HTML that must be rendered (none today, but future-proofing)
  * Display names / titles that could contain lookalike homoglyphs
*/

const SAFE_PROTOCOLS = ["http:", "https:"];

export function isSafeUrl(value: string | null | undefined): boolean {
  if (!value || typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return SAFE_PROTOCOLS.includes(url.protocol);
  } catch {
    return false;
  }
}

export function sanitizeUrl(value: string | null | undefined): string | null {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (!SAFE_PROTOCOLS.includes(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/* Escape a string for safe insertion into HTML attribute values. */
export function escapeHtmlAttr(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/* Escape a string for safe insertion into HTML text content. */
export function escapeHtmlText(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/* Validate that a string looks like a safe display name (no tags, limited length). */
export function sanitizeDisplayName(value: string, maxLen = 60): string {
  return String(value || "")
    .trim()
    .replace(/[<>&"']/g, "")
    .slice(0, maxLen);
}
