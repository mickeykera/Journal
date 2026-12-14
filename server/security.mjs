import crypto from "node:crypto";

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Security hardening for the Journal sync server
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/* ── Rate limiting (sliding window per IP + per identifier) ──────────────── */

const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 60; // 60 requests per minute per IP

const AUTH_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const AUTH_RATE_LIMIT_MAX_REQUESTS = 10; // 10 auth attempts per 5 min per IP+email

const ipHits = new Map(); // ip -> { count, resetAt }
const authHits = new Map(); // key (ip:email) -> { count, resetAt }

function rateLimit(ip, maxRequests = RATE_LIMIT_MAX_REQUESTS, windowMs = RATE_LIMIT_WINDOW_MS) {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now >= entry.resetAt) {
    ipHits.set(ip, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1 };
  }
  entry.count += 1;
  if (entry.count > maxRequests) {
    return { allowed: false, remaining: 0, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, remaining: maxRequests - entry.count };
}

function authRateLimit(ip, identifier) {
  const key = `${ip}:${identifier}`;
  const now = Date.now();
  const entry = authHits.get(key);
  if (!entry || now >= entry.resetAt) {
    authHits.set(key, { count: 1, resetAt: now + AUTH_RATE_LIMIT_WINDOW_MS });
    return { allowed: true, remaining: AUTH_RATE_LIMIT_MAX_REQUESTS - 1 };
  }
  entry.count += 1;
  if (entry.count > AUTH_RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, remaining: 0, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, remaining: AUTH_RATE_LIMIT_MAX_REQUESTS - entry.count };
}

/* ── Failed login tracking & lockout ─────────────────────────────────────── */

const FAILED_LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_LOGINS = 5; // lock out after 5 failures

const failedLogins = new Map(); // email -> { count, lockedUntil }

function recordFailedLogin(email) {
  const now = Date.now();
  const entry = failedLogins.get(email) || { count: 0, lockedUntil: 0 };
  entry.count += 1;
  if (entry.count >= MAX_FAILED_LOGINS) {
    entry.lockedUntil = now + FAILED_LOGIN_WINDOW_MS;
  }
  failedLogins.set(email, entry);
  return entry;
}

function clearFailedLogins(email) {
  failedLogins.delete(email);
}

function getFailedLoginStatus(email) {
  const entry = failedLogins.get(email);
  if (!entry) return { locked: false, remaining: 0, count: 0 };
  const now = Date.now();
  if (now >= entry.lockedUntil) {
    failedLogins.delete(email);
    return { locked: false, remaining: 0, count: entry.count };
  }
  return { locked: true, remaining: Math.ceil((entry.lockedUntil - now) / 1000), count: entry.count };
}

/* ── Security headers ────────────────────────────────────────────────────── */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

function securityHeaders(extraHeaders = {}) {
  return {
    // Prevent MIME sniffing
    "X-Content-Type-Options": "nosniff",
    // Clickjacking protection
    "X-Frame-Options": "DENY",
    // Referrer policy
    "Referrer-Policy": "strict-origin-when-cross-origin",
    // Permissions / Feature policy — disable powerful APIs by default
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()",
    // Content Security Policy — strict, inline scripts blocked unless nonce/hash
    "Content-Security-Policy":
      "default-src 'self'; " +
      "script-src 'self'; " +
      "style-src 'self' 'unsafe-inline'; " + // Tailwind v4 needs inline styles
      "img-src 'self' data: blob: https:; " +
      "font-src 'self'; " +
      "connect-src 'self' ws: wss:; " +
      "frame-ancestors 'none'; " +
      "base-uri 'self'; " +
      "form-action 'self';",
    ...extraHeaders,
  };
}

function sessionCookie(token, maxAgeSec = 60 * 60 * 24 * 60) {
  const parts = [
    `journal_session=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (IS_PRODUCTION) {
    parts.push("Secure");
    parts.push("__Host-"); // __Host- prefix forces Path=/ and Secure, no domain
  }
  return parts.join("; ");
}

/* ── CORS origin validation ─────────────────────────────────────────────── */

function getAllowedOrigins() {
  const envOrigins = process.env.ALLOWED_ORIGINS || "";
  const origins = envOrigins.split(",").map((o) => o.trim()).filter(Boolean);
  // Always allow localhost for development
  if (!IS_PRODUCTION) {
    origins.push("http://localhost:3001", "http://127.0.0.1:3001", "capacitor://localhost", "http://localhost");
  }
  return origins;
}

function getCorsHeaders(req) {
  const origin = req.headers.origin;
  const allowedOrigins = getAllowedOrigins();
  const echoOrigin = allowedOrigins.includes(origin) ? origin : allowedOrigins[0] || null;

  if (!echoOrigin) return {};

  return {
    "Access-Control-Allow-Origin": echoOrigin,
    Vary: "Origin",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

/* ── Input validation helpers ───────────────────────────────────────────── */

const URL_REGEX = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;

function isValidUrl(value) {
  if (!value || typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function sanitizeString(value, maxLength = 1000) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function isValidUUID(value) {
  if (typeof value !== "string") return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isValidMimeType(mime, allowed) {
  if (!mime || typeof mime !== "string") return false;
  return allowed.includes(mime.toLowerCase());
}

export {
  rateLimit,
  authRateLimit,
  recordFailedLogin,
  clearFailedLogins,
  getFailedLoginStatus,
  securityHeaders,
  sessionCookie,
  getCorsHeaders,
  isValidUrl,
  sanitizeString,
  isValidUUID,
  isValidMimeType,
  IS_PRODUCTION,
};
