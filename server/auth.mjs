import crypto from "node:crypto";
import { db } from "./db.mjs";

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 60; // 60 days

export function hashSecret(secret) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(secret, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifySecret(secret, storedHash) {
  if (!storedHash || typeof storedHash !== "string" || !storedHash.includes(":")) {
    return false;
  }
  const [salt, hexHash] = storedHash.split(":");
  if (!salt || !hexHash) return false;
  const expected = Buffer.from(hexHash, "hex");
  const actual = crypto.scryptSync(secret, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function createSession(userId, deviceName = "Browser") {
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const cleanDevice = String(deviceName || "Browser").slice(0, 80);

  db.prepare(
    `INSERT INTO sessions (token, user_id, device_name, created_at, last_seen_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(token, userId, cleanDevice, now, now, expiresAt);

  return { token, expiresAt };
}

export function getSessionFromRequest(req, urlObj) {
  const authHeader = req.headers.authorization || "";
  let token = "";
  if (authHeader.startsWith("Bearer ")) {
    token = authHeader.slice(7).trim();
  }
  if (!token && req.headers.cookie) {
    const cookies = req.headers.cookie.split(";");
    for (const part of cookies) {
      const [rawKey, ...rest] = part.trim().split("=");
      if (rawKey === "journal_session") {
        token = decodeURIComponent(rest.join("="));
        break;
      }
    }
  }
  if (!token && urlObj) {
    token = urlObj.searchParams.get("token") || "";
  }
  if (!token) return null;

  const now = Date.now();
  const row = db
    .prepare(
      `SELECT s.token, s.user_id, s.device_name, s.expires_at,
              u.id, u.email, u.display_name, u.passcode_hash, u.auto_lock_minutes, u.theme_preference, u.created_at, u.updated_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);

  if (!row) return null;
  if (row.expires_at < now) {
    db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
    return null;
  }

  // Throttle last_seen_at updates to once per minute
  db.prepare(`UPDATE sessions SET last_seen_at = ? WHERE token = ? AND last_seen_at < ?`).run(
    now,
    token,
    now - 60_000
  );

  return {
    token: row.token,
    deviceName: row.device_name,
    user: {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      hasPasscode: Boolean(row.passcode_hash),
      autoLockMinutes: row.auto_lock_minutes,
      themePreference: row.theme_preference,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
  };
}

export function listUserDevices(userId, currentToken) {
  const now = Date.now();
  const rows = db
    .prepare(
      `SELECT token, device_name, created_at, last_seen_at
       FROM sessions
       WHERE user_id = ? AND expires_at > ?
       ORDER BY last_seen_at DESC`
    )
    .all(userId, now);

  return rows.map((r) => ({
    id: r.token.slice(0, 12),
    deviceName: r.device_name,
    createdAt: r.created_at,
    lastSeenAt: r.last_seen_at,
    isCurrent: r.token === currentToken,
  }));
}

export function serializeUser(row) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    bio: row.bio || null,
    avatarUrl: row.avatar_url || null,
    bannerUrl: row.banner_url || null,
    profileColor: row.profile_color || null,
    profileSongUrl: row.profile_song_url || null,
    topConnections: row.top_connections_json ? JSON.parse(row.top_connections_json) : [],
    isPro: Boolean(row.is_pro),
    planType: row.plan_type || "free",
    subscriptionStatus: row.subscription_status || "active",
    stripeCustomerId: row.stripe_customer_id || null,
    subscriptionCurrentPeriodEnd: row.subscription_current_period_end || null,
    hasPasscode: Boolean(row.passcode_hash),
    autoLockMinutes: row.auto_lock_minutes,
    themePreference: row.theme_preference,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
