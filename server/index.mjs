import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Stripe } from "stripe";
import { db, UPLOADS_DIR } from "./db.mjs";
import {
  createSession,
  getSessionFromRequest,
  hashSecret,
  listUserDevices,
  serializeUser,
  verifySecret,
} from "./auth.mjs";
import {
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
} from "./security.mjs";

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || "0.0.0.0";
const DIST_DIR = path.resolve(process.cwd(), "dist");

// Map of userId -> Set<{ res, token }>
const sseClients = new Map();

function broadcastToUser(userId, eventName, payload, excludeToken = null) {
  const clients = sseClients.get(userId);
  if (!clients) return;
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    if (excludeToken && client.token === excludeToken) continue;
    try {
      client.res.write(data);
    } catch {
      clients.delete(client);
    }
  }
}

function sendJson(req, res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...securityHeaders(),
    ...getCorsHeaders(req),
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error("Request payload is too large."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error("Invalid JSON request body."), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function setSessionCookie(token, maxAgeSec = 60 * 60 * 24 * 60) {
  return sessionCookie(token, maxAgeSec);
}

function clearSessionCookie() {
  return `journal_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${IS_PRODUCTION ? "; Secure" : ""}`;
}

function serializeEntry(row) {
  let feelings = [];
  let contexts = [];
  try {
    feelings = JSON.parse(row.feelings_json || "[]");
  } catch {
    feelings = [];
  }
  try {
    contexts = JSON.parse(row.contexts_json || "[]");
  } catch {
    contexts = [];
  }
  return {
    id: row.id,
    title: sanitizeString(row.title, 300),
    body: sanitizeString(row.body, 100_000),
    entryDate: row.entry_date,
    moodValence: row.mood_valence,
    moodKind: row.mood_kind,
    feelings,
    contexts,
    promptId: row.prompt_id,
    promptText: sanitizeString(row.prompt_text, 400),
    locationLabel: sanitizeString(row.location_label, 120),
    isBookmarked: Boolean(row.is_bookmarked),
    isPinned: Boolean(row.is_pinned),
    wordCount: row.word_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

function serializeAttachment(row) {
  let waveform = null;
  try {
    waveform = row.waveform_json ? JSON.parse(row.waveform_json) : null;
  } catch {
    waveform = null;
  }
  return {
    id: row.id,
    entryId: row.entry_id,
    kind: row.kind,
    mimeType: row.mime_type,
    fileName: sanitizeString(row.file_name, 160),
    sizeBytes: row.size_bytes,
    durationSec: row.duration_sec,
    caption: sanitizeString(row.caption, 300),
    waveform,
    url: `/api/attachments/${row.id}`,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

function countWords(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function generateFallbackReply(message) {
  const lower = message.toLowerCase();
  const templates = [
    "I hear you, and I'm glad you're sharing this with me. It sounds like a lot to carry right now.",
    "Thank you for trusting me with this. What you're feeling makes sense, and you don't have to go through it alone.",
    "I'm here with you. It sounds like this has been weighing on you — would you like to tell me more about what's hardest right now?",
    "That sounds really difficult. I can hear how much this matters to you, and I want you to know your feelings are valid.",
    "I'm listening. Sometimes just putting words to what's going on can help a little. What's been on your mind the most today?",
  ];

  if (lower.includes("sad") || lower.includes("depress") || lower.includes("down")) {
    return "I can hear the sadness in what you're sharing, and I want you to know it's okay to feel this way. You're not alone in this — would you like to tell me more about what's been feeling heavy?";
  }
  if (lower.includes("anxious") || lower.includes("worry") || lower.includes("worried") || lower.includes("stress")) {
    return "It sounds like you're carrying a lot of worry right now. That's a really human thing to feel, especially when there's a lot on your plate. What's one thing that's been on your mind the most?";
  }
  if (lower.includes("angry") || lower.includes("mad") || lower.includes("frustrat")) {
    return "I can hear the frustration in your words, and that's completely valid. It sounds like something important to you isn't going the way you hoped. What happened?";
  }
  if (lower.includes("lonely") || lower.includes("alone")) {
    return "I hear how lonely that can feel, and I'm glad you reached out. Even though it might not feel like it right now, there are people who care about you. Would you like to talk more about what's been going on?";
  }
  if (lower.includes("crisis") || lower.includes("suicide") || lower.includes("self-harm") || lower.includes("kill myself")) {
    return "I'm really concerned about you right now. Please consider reaching out to a trusted friend, family member, or a professional helpline. You matter, and there are people who want to support you. In the US, you can call or text 988 to connect with the Suicide & Crisis Lifeline.";
  }

  return templates[Math.floor(Math.random() * templates.length)];
}

function seedStarterEntriesForUser(userId) {
  const now = Date.now();
  const day = 86_400_000;
  const starters = [
    {
      id: crypto.randomUUID(),
      title: "Checking in with myself tonight",
      body: "Everything felt a little noisy earlier today, so I sat quietly for ten minutes before writing this down. Naming that I was mostly feeling stretched thin—not actually failing—already took half the pressure off.\n\nSmall win: stepping outside for fresh air instead of scrolling through messages.",
      entryDate: now - 1000 * 60 * 90,
      moodValence: 0.28,
      moodKind: "moment",
      feelings: ["Relieved", "Reflective", "Calm"],
      contexts: ["Self-Care", "Work"],
      promptId: "unpack-weight",
      promptText: "What feels heaviest right now, and what part of it can wait until tomorrow?",
      locationLabel: "Home",
      isBookmarked: 1,
      isPinned: 0,
    },
    {
      id: crypto.randomUUID(),
      title: "Morning coffee without rushing",
      body: "Woke up twenty minutes earlier than usual and noticed how much softer the morning feels when I'm not immediately chasing the clock. Hoping to carry that steadiness into the afternoon.",
      entryDate: now - day - 1000 * 60 * 60 * 3,
      moodValence: 0.72,
      moodKind: "daily",
      feelings: ["Grateful", "Peaceful", "Hopeful"],
      contexts: ["Morning", "Rest"],
      promptId: "small-joy",
      promptText: "Describe one quiet moment from today you want to remember.",
      locationLabel: "Kitchen Table",
      isBookmarked: 0,
      isPinned: 0,
    },
  ];

  const stmt = db.prepare(`
    INSERT INTO entries (
      id, user_id, title, body, entry_date, mood_valence, mood_kind,
      feelings_json, contexts_json, prompt_id, prompt_text, location_label,
      is_bookmarked, is_pinned, word_count, created_at, updated_at, deleted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
  `);

  for (const item of starters) {
    stmt.run(
      item.id,
      userId,
      item.title,
      item.body,
      item.entryDate,
      item.moodValence,
      item.moodKind,
      JSON.stringify(item.feelings),
      JSON.stringify(item.contexts),
      item.promptId,
      item.promptText,
      item.locationLabel,
      item.isBookmarked,
      item.isPinned,
      countWords(`${item.title} ${item.body}`),
      item.entryDate,
      now
    );
  }
}

const MIME_BY_EXT = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

const ALLOWED_IMAGE_MIMES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp"];
const ALLOWED_AUDIO_MIMES = ["audio/webm", "audio/mp4", "audio/m4a", "audio/ogg", "audio/wav", "audio/mpeg"];
const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(DIST_DIR)) {
    sendJson(req, res, 404, { error: "Frontend build not found. Run Vite dev server or npm run build." });
    return;
  }
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  let filePath = path.join(DIST_DIR, safePath === "/" ? "index.html" : safePath);
  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, "index.html");
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_BY_EXT[ext] || "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": mime,
    ...securityHeaders(),
    ...getCorsHeaders(req),
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = urlObj.pathname;
  const method = req.method || "GET";
  const clientIp = req.socket.remoteAddress || "unknown";

  // Global rate limiting
  const limit = rateLimit(clientIp);
  if (!limit.allowed) {
    res.writeHead(429, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...securityHeaders(),
      ...getCorsHeaders(req),
      "Retry-After": String(limit.retryAfter || 60),
    });
    res.end(JSON.stringify({ error: "Too many requests. Please slow down." }));
    return;
  }

  if (method === "OPTIONS") {
    res.writeHead(204, {
      ...securityHeaders(),
      ...getCorsHeaders(req),
      "Access-Control-Max-Age": "86400",
    });
    res.end();
    return;
  }

  try {
    if (pathname === "/api/health" && method === "GET") {
      sendJson(req, res, 200, { ok: true, db: "sqlite", time: Date.now() });
      return;
    }

    // BILLING: Create a Stripe Checkout session for Pro subscription
    if (pathname === "/api/billing/checkout" && method === "POST") {
      const stripeKey = process.env.STRIPE_SECRET_KEY;
      if (!stripeKey) {
        sendJson(req, res, 503, { error: "Stripe is not configured on the server." });
        return;
      }
      const body = await readJsonBody(req);
      const plan = String(body.plan || "pro");
      const origin = IS_PRODUCTION
        ? `https://${req.headers.host || "localhost"}`
        : `http://${req.headers.host || "localhost:3001"}`;

      const priceIds = {
        monthly: process.env.STRIPE_PRO_MONTHLY_PRICE_ID || "price_pro_monthly",
        annual: process.env.STRIPE_PRO_ANNUAL_PRICE_ID || "price_pro_annual",
        lifetime: process.env.STRIPE_PRO_LIFETIME_PRICE_ID || "price_pro_lifetime",
      };
      const priceId = priceIds[plan];
      if (!priceId) {
        sendJson(req, res, 400, { error: "Invalid plan." });
        return;
      }

      const isSubscription = plan !== "lifetime";
      const mode = isSubscription ? "subscription" : "payment";

      try {
        const stripe = new Stripe(stripeKey);
        const session = await stripe.checkout.sessions.create({
          mode,
          line_items: [{ price: priceId, quantity: 1 }],
          success_url: `${origin}/?billing=success&plan=${encodeURIComponent(plan)}`,
          cancel_url: `${origin}/?billing=cancelled`,
          metadata: { plan, userId: session.user.id },
          client_reference_id: session.user.id,
        });
        sendJson(req, res, 200, { clientSecret: session.client_secret, url: session.url });
        return;
      } catch (err) {
        sendJson(req, res, 500, { error: "Checkout session failed." });
        return;
      }
    }

    // BILLING: Stripe webhook for subscription events
    if (pathname === "/api/billing/webhook" && method === "POST") {
      const stripeKey = process.env.STRIPE_SECRET_KEY;
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
      if (!stripeKey || !webhookSecret) {
        sendJson(req, res, 503, { error: "Stripe webhook not configured." });
        return;
      }
      const body = await readJsonBody(req);
      const eventType = body.type || "";
      const data = body.data?.object || {};

      if (eventType === "checkout.session.completed") {
        const plan = data.metadata?.plan || "pro";
        const userId = data.client_reference_id || data.metadata?.userId;
        if (userId) {
          const isPro = plan !== "free";
          const planType = plan === "lifetime" ? "lifetime" : plan;
          const now = Date.now();
          let periodEnd = null;
          if (plan === "monthly") periodEnd = now + 30 * 86_400_000;
          if (plan === "annual") periodEnd = now + 365 * 86_400_000;
          if (plan === "lifetime") periodEnd = now + 100 * 365 * 86_400_000;

          db.prepare(
            `UPDATE users SET is_pro = ?, plan_type = ?, subscription_status = 'active', subscription_current_period_end = ? WHERE id = ?`
          ).run(isPro ? 1 : 0, planType, periodEnd, userId);
        }
      }
      sendJson(req, res, 200, { received: true });
      return;
    }

    // BILLING: Confirm subscription status for client
    if (pathname === "/api/billing/confirm" && method === "GET") {
      const plan = String(urlObj.searchParams.get("plan") || "");
      const userId = session.user.id;
      if (plan) {
        const isPro = plan !== "free";
        const planType = plan === "lifetime" ? "lifetime" : plan;
        const now = Date.now();
        let periodEnd = null;
        if (plan === "monthly") periodEnd = now + 30 * 86_400_000;
        if (plan === "annual") periodEnd = now + 365 * 86_400_000;
        if (plan === "lifetime") periodEnd = now + 100 * 365 * 86_400_000;

        db.prepare(
          `UPDATE users SET is_pro = ?, plan_type = ?, subscription_status = 'active', subscription_current_period_end = ? WHERE id = ?`
        ).run(isPro ? 1 : 0, planType, periodEnd, userId);
        const row = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
        sendJson(req, res, 200, { user: serializeUser(row), ok: true });
        return;
      }
      sendJson(req, res, 400, { error: "No plan specified." });
      return;
    }

    // AUTH: Register
    if (pathname === "/api/auth/register" && method === "POST") {
      const body = await readJsonBody(req);
      const authLimit = authRateLimit(clientIp, String(body.email || ""));
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const displayName = String(body.displayName || "").trim() || email.split("@")[0] || "Journaler";
      const deviceName = String(body.deviceName || "Browser").trim();
      const seedStarter = body.seedStarterEntries !== false;

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        sendJson(req, res, 400, { error: "Enter a valid email address so your entries can sync across devices." });
        return;
      }
      if (password.length < 8) {
        sendJson(req, res, 400, { error: "Choose a password with at least 8 characters." });
        return;
      }
      if (displayName.length > 60) {
        sendJson(req, res, 400, { error: "Display name is too long." });
        return;
      }

      const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
      if (existing) {
        sendJson(req, res, 409, { error: "An account with this email already exists. Sign in instead." });
        return;
      }

      const userId = crypto.randomUUID();
      const now = Date.now();
      const passwordHash = hashSecret(password);

      db.prepare(
        `INSERT INTO users (id, email, display_name, password_hash, auto_lock_minutes, theme_preference, created_at, updated_at)
         VALUES (?, ?, ?, ?, 5, 'system', ?, ?)`
      ).run(userId, email, displayName.slice(0, 60), passwordHash, now, now);

      if (seedStarter) {
        seedStarterEntriesForUser(userId);
      }

      const { token } = createSession(userId, deviceName);
      const userRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);

      sendJson(
        req,
        res,
        201,
        {
          token,
          user: serializeUser(userRow),
          devices: listUserDevices(userId, token),
        },
        { "Set-Cookie": setSessionCookie(token) }
      );
      return;
    }

    // AUTH: Login
    if (pathname === "/api/auth/login" && method === "POST") {
      const body = await readJsonBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const deviceName = String(body.deviceName || "Browser").trim();

      // Check lockout before any lookup
      const lockStatus = getFailedLoginStatus(email);
      if (lockStatus.locked) {
        sendJson(req, res, 429, {
          error: `Too many failed sign-in attempts. Try again in ${lockStatus.remaining} seconds.`,
        });
        return;
      }

      if (!email || !password) {
        recordFailedLogin(email);
        sendJson(req, res, 400, { error: "Enter both your email and password to sign in." });
        return;
      }

      const userRow = db.prepare(`SELECT * FROM users WHERE email = ?`).get(email);
      if (!userRow || !verifySecret(password, userRow.password_hash)) {
        recordFailedLogin(email);
        sendJson(req, res, 401, { error: "Email or password didn’t match. Check your details and try again." });
        return;
      }

      clearFailedLogins(email);

      const { token } = createSession(userRow.id, deviceName);
      sendJson(
        req,
        res,
        200,
        {
          token,
          user: serializeUser(userRow),
          devices: listUserDevices(userRow.id, token),
        },
        { "Set-Cookie": setSessionCookie(token) }
      );
      return;
    }

    // AUTH: Logout
    if (pathname === "/api/auth/logout" && method === "POST") {
      const session = getSessionFromRequest(req, urlObj);
      if (session) {
        db.prepare(`DELETE FROM sessions WHERE token = ?`).run(session.token);
      }
      sendJson(req, res, 200, { ok: true }, { "Set-Cookie": clearSessionCookie() });
      return;
    }

    // Require session for all remaining /api/* routes
    if (pathname.startsWith("/api/")) {
      const session = getSessionFromRequest(req, urlObj);
      if (!session) {
        sendJson(req, res, 401, { error: "Sign in to access synced journal entries." });
        return;
      }

      // AUTH: Me
      if (pathname === "/api/auth/me" && method === "GET") {
        const userRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(session.user.id);
        sendJson(req, res, 200, {
          user: serializeUser(userRow),
          devices: listUserDevices(session.user.id, session.token),
        });
        return;
      }

      // ACCOUNT: Update preferences & passcode lock
      if (pathname === "/api/account/preferences" && method === "PATCH") {
        const body = await readJsonBody(req);
        const currentRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(session.user.id);
        if (!currentRow) {
          sendJson(req, res, 404, { error: "Account not found." });
          return;
        }

        const displayName =
          typeof body.displayName === "string" && body.displayName.trim()
            ? body.displayName.trim().slice(0, 60)
            : currentRow.display_name;
        const themePreference = ["system", "light", "dark"].includes(body.themePreference)
          ? body.themePreference
          : currentRow.theme_preference;
        const autoLockMinutes =
          typeof body.autoLockMinutes === "number" && [0, 1, 5, 15].includes(body.autoLockMinutes)
            ? body.autoLockMinutes
            : currentRow.auto_lock_minutes;

        let nextPasscodeHash = currentRow.passcode_hash;
        if (body.removePasscode === true) {
          if (currentRow.passcode_hash && !verifySecret(String(body.currentPasscode || ""), currentRow.passcode_hash)) {
            sendJson(req, res, 403, { error: "Enter your current 4-digit passcode to turn off privacy lock." });
            return;
          }
          nextPasscodeHash = null;
        } else if (typeof body.passcode === "string" && body.passcode.length > 0) {
          if (!/^\d{4}$/.test(body.passcode)) {
            sendJson(req, res, 400, { error: "Choose a 4-digit numeric passcode." });
            return;
          }
          if (currentRow.passcode_hash && !verifySecret(String(body.currentPasscode || ""), currentRow.passcode_hash)) {
            sendJson(req, res, 403, { error: "Enter your current 4-digit passcode before setting a new one." });
            return;
          }
          nextPasscodeHash = hashSecret(body.passcode);
        }

        const now = Date.now();
        db.prepare(
          `UPDATE users
           SET display_name = ?, theme_preference = ?, auto_lock_minutes = ?, passcode_hash = ?, updated_at = ?
           WHERE id = ?`
        ).run(displayName, themePreference, autoLockMinutes, nextPasscodeHash, now, session.user.id);

        const updatedRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(session.user.id);
        const userPayload = serializeUser(updatedRow);
        broadcastToUser(session.user.id, "sync", { reason: "preferences", serverTime: now }, session.token);
        sendJson(req, res, 200, { user: userPayload });
        return;
      }

      // ACCOUNT: Update MySpace-style profile
      if (pathname === "/api/account/profile" && method === "PATCH") {
        const body = await readJsonBody(req);
        const now = Date.now();
        const bio = typeof body.bio === "string" ? body.bio.trim().slice(0, 500) : null;
        const avatarUrl = isValidUrl(body.avatarUrl) ? body.avatarUrl.trim().slice(0, 500) : null;
        const bannerUrl = isValidUrl(body.bannerUrl) ? body.bannerUrl.trim().slice(0, 500) : null;
        const profileColor =
          typeof body.profileColor === "string" && /^#[0-9A-Fa-f]{6}$/.test(body.profileColor)
            ? body.profileColor
            : null;
        const profileSongUrl = isValidUrl(body.profileSongUrl)
          ? body.profileSongUrl.trim().slice(0, 500)
          : null;
        const topConnections = Array.isArray(body.topConnections)
          ? body.topConnections.slice(0, 8).map((c) => sanitizeString(String(c), 80)).filter(Boolean)
          : [];

        db.prepare(
          `UPDATE users
           SET bio = ?, avatar_url = ?, banner_url = ?, profile_color = ?, profile_song_url = ?,
               top_connections_json = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          bio,
          avatarUrl,
          bannerUrl,
          profileColor,
          profileSongUrl,
          JSON.stringify(topConnections),
          now,
          session.user.id
        );

        const updatedRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(session.user.id);
        const userPayload = serializeUser(updatedRow);
        broadcastToUser(session.user.id, "sync", { reason: "profile", serverTime: now }, session.token);
        sendJson(req, res, 200, { user: userPayload });
        return;
      }

      // SAVED LINKS: List user's scrapbook links
      if (pathname === "/api/saved-links" && method === "GET") {
        const status = urlObj.searchParams.get("status") || null;
        const validStatuses = ["want", "remember", "got"];
        const statusFilter = validStatuses.includes(status) ? status : null;
        const rows = statusFilter
          ? db.prepare(`SELECT * FROM saved_links WHERE user_id = ? AND status = ? ORDER BY created_at DESC`).all(session.user.id, statusFilter)
          : db.prepare(`SELECT * FROM saved_links WHERE user_id = ? ORDER BY created_at DESC`).all(session.user.id);
        sendJson(req, res, 200, {
          links: rows.map((r) => ({
            id: r.id,
            url: sanitizeString(r.url, 500),
            title: sanitizeString(r.title, 200),
            description: sanitizeString(r.description, 1000),
            sourcePlatform: sanitizeString(r.source_platform, 50),
            tags: r.tags_json ? JSON.parse(r.tags_json) : [],
            status: r.status,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          })),
        });
        return;
      }

      // SAVED LINKS: Create a new link
      if (pathname === "/api/saved-links" && method === "POST") {
        const body = await readJsonBody(req);
        const now = Date.now();
        const id = crypto.randomUUID();
        const url = String(body.url || "").trim();
        const title = String(body.title || "").trim().slice(0, 200);
        const description = String(body.description || "").trim().slice(0, 1000);
        const sourcePlatform = String(body.sourcePlatform || "").trim().slice(0, 50);
        const tags = Array.isArray(body.tags) ? body.tags.slice(0, 10).map((t) => sanitizeString(String(t), 80)).filter(Boolean) : [];
        const status = ["want", "remember", "got"].includes(body.status) ? body.status : "want";
        if (!url || !isValidUrl(url)) {
          sendJson(req, res, 400, { error: "A valid URL is required." });
          return;
        }
        db.prepare(
          `INSERT INTO saved_links (id, user_id, url, title, description, source_platform, tags_json, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(id, session.user.id, url, title, description, sourcePlatform, JSON.stringify(tags), status, now, now);
        sendJson(req, res, 201, {
          id,
          url,
          title,
          description,
          sourcePlatform,
          tags,
          status,
          createdAt: now,
          updatedAt: now,
        });
        return;
      }

      // SAVED LINKS: Update a link
      if (pathname.startsWith("/api/saved-links/") && method === "PATCH") {
        const linkId = pathname.split("/").pop();
        if (!linkId || !isValidUUID(linkId)) {
          sendJson(req, res, 400, { error: "Invalid link ID." });
          return;
        }
        const body = await readJsonBody(req);
        const now = Date.now();
        const fields = [];
        const params = [];
        if (typeof body.title === "string") { fields.push("title = ?"); params.push(body.title.trim().slice(0, 200)); }
        if (typeof body.description === "string") { fields.push("description = ?"); params.push(body.description.trim().slice(0, 1000)); }
        if (typeof body.sourcePlatform === "string") { fields.push("source_platform = ?"); params.push(body.sourcePlatform.trim().slice(0, 50)); }
        if (Array.isArray(body.tags)) { fields.push("tags_json = ?"); params.push(JSON.stringify(body.tags.slice(0, 10))); }
        if (["want", "remember", "got"].includes(body.status)) { fields.push("status = ?"); params.push(body.status); }
        if (typeof body.url === "string") {
          if (!isValidUrl(body.url)) {
            sendJson(req, res, 400, { error: "Invalid URL." });
            return;
          }
          fields.push("url = ?"); params.push(body.url.trim());
        }
        if (fields.length === 0) {
          sendJson(req, res, 400, { error: "Nothing to update." });
          return;
        }
        fields.push("updated_at = ?");
        params.push(now);
        params.push(linkId);
        params.push(session.user.id);
        const result = db.prepare(`UPDATE saved_links SET ${fields.join(", ")} WHERE id = ? AND user_id = ?`).run(...params);
        if (result.changes === 0) {
          sendJson(req, res, 404, { error: "Link not found." });
          return;
        }
        const row = db.prepare(`SELECT * FROM saved_links WHERE id = ?`).get(linkId);
        sendJson(req, res, 200, {
          id: row.id,
          url: sanitizeString(row.url, 500),
          title: sanitizeString(row.title, 200),
          description: sanitizeString(row.description, 1000),
          sourcePlatform: sanitizeString(row.source_platform, 50),
          tags: row.tags_json ? JSON.parse(row.tags_json) : [],
          status: row.status,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        });
        return;
      }

      // SAVED LINKS: Delete a link
      if (pathname.startsWith("/api/saved-links/") && method === "DELETE") {
        const linkId = pathname.split("/").pop();
        if (!linkId || !isValidUUID(linkId)) {
          sendJson(req, res, 400, { error: "Invalid link ID." });
          return;
        }
        const result = db.prepare(`DELETE FROM saved_links WHERE id = ? AND user_id = ?`).run(linkId, session.user.id);
        if (result.changes === 0) {
          sendJson(req, res, 404, { error: "Link not found." });
          return;
        }
      sendJson(req, res, 200, { ok: true });
      return;
    }

    // AI CONFIDANT: Chat with an empathetic AI (Pro feature)
    if (pathname === "/api/ai/chat" && method === "POST") {
      if (!session.user.isPro) {
        sendJson(req, res, 403, { error: "AI Confidant is a Pro feature. Upgrade to unlock." });
        return;
      }
      const body = await readJsonBody(req);
      const message = String(body.message || "").trim();
      const history = Array.isArray(body.history) ? body.history.slice(0, 20) : [];

      if (!message) {
        sendJson(req, res, 400, { error: "Please share what's on your mind." });
        return;
      }

      const openaiKey = process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY;
      let reply;

      if (openaiKey) {
        try {
          const aiRes = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${openaiKey}`,
            },
            body: JSON.stringify({
              model: "gpt-3.5-turbo",
              messages: [
                {
                  role: "system",
                  content: "You are a compassionate, empathetic AI confidant for a journaling app. The user is sharing something personal and may be going through a difficult time. Be warm, gentle, non-judgmental, and supportive. Listen first, validate their feelings, and offer gentle reflection rather than advice. Keep responses concise (2-4 sentences). Do not provide medical or crisis intervention advice; if the user mentions self-harm or crisis, gently suggest reaching out to a trusted person or professional helpline.",
                },
                ...history.map((h) => ({ role: h.role, content: h.content })),
                { role: "user", content: message },
              ],
              temperature: 0.7,
              max_tokens: 300,
            }),
          });
          if (aiRes.ok) {
            const aiData = await aiRes.json();
            reply = aiData.choices?.[0]?.message?.content || "";
          } else {
            reply = generateFallbackReply(message);
          }
        } catch {
          reply = generateFallbackReply(message);
        }
      } else {
        reply = generateFallbackReply(message);
      }

      sendJson(req, res, 200, { reply, timestamp: Date.now() });
      return;
    }

    // ACCOUNT: Verify passcode
      if (pathname === "/api/account/verify-passcode" && method === "POST") {
        const body = await readJsonBody(req);
        const passcode = String(body.passcode || "");
        const row = db.prepare(`SELECT passcode_hash FROM users WHERE id = ?`).get(session.user.id);
        if (!row?.passcode_hash) {
          sendJson(req, res, 200, { valid: true });
          return;
        }
        const valid = verifySecret(passcode, row.passcode_hash);
        if (!valid) {
          sendJson(req, res, 403, { valid: false, error: "Incorrect passcode. Try again." });
          return;
        }
        sendJson(req, res, 200, { valid: true });
        return;
      }

      // ACCOUNT: Revoke a device session by token prefix
      if (pathname.startsWith("/api/account/sessions/") && method === "DELETE") {
        const prefix = pathname.slice("/api/account/sessions/".length).trim();
        if (!prefix || prefix.length < 6) {
          sendJson(req, res, 400, { error: "Invalid device identifier." });
          return;
        }
        db.prepare(`DELETE FROM sessions WHERE user_id = ? AND token LIKE ? AND token != ?`).run(
          session.user.id,
          `${prefix}%`,
          session.token
        );
        sendJson(req, res, 200, { devices: listUserDevices(session.user.id, session.token) });
        return;
      }

      // SYNC: SSE stream for live cross-device updates
      if (pathname === "/api/sync/stream" && method === "GET") {
        // Reject token-in-query-params (leaks in logs/Referer); require cookie or Bearer
        const hasAuthHeader = req.headers.authorization && req.headers.authorization.startsWith("Bearer ");
        const hasCookie = req.headers.cookie && req.headers.cookie.includes("journal_session=");
        if (!hasAuthHeader && !hasCookie) {
          sendJson(req, res, 401, { error: "Authentication required via cookie or Bearer token." });
          return;
        }
        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          ...securityHeaders(),
          ...getCorsHeaders(req),
        });
        res.write(`event: connected\ndata: ${JSON.stringify({ serverTime: Date.now() })}\n\n`);

        let clients = sseClients.get(session.user.id);
        if (!clients) {
          clients = new Set();
          sseClients.set(session.user.id, clients);
        }
        const client = { res, token: session.token };
        clients.add(client);

        const keepAlive = setInterval(() => {
          try {
            res.write(`: ping\n\n`);
          } catch {
            clearInterval(keepAlive);
          }
        }, 25_000);

        req.on("close", () => {
          clearInterval(keepAlive);
          clients.delete(client);
          if (clients.size === 0) {
            sseClients.delete(session.user.id);
          }
        });
        return;
      }

      // SYNC: Delta pull
      if (pathname === "/api/sync" && method === "GET") {
        const since = Number(urlObj.searchParams.get("since") || 0);
        const safeSince = Number.isFinite(since) && since > 0 ? since : 0;
        const serverTime = Date.now();

        const entryRows = db
          .prepare(`SELECT * FROM entries WHERE user_id = ? AND updated_at > ? ORDER BY entry_date DESC`)
          .all(session.user.id, safeSince);

        const attachmentRows = db
          .prepare(`SELECT * FROM attachments WHERE user_id = ? AND updated_at > ? ORDER BY created_at ASC`)
          .all(session.user.id, safeSince);

        sendJson(req, res, 200, {
          serverTime,
          user: session.user,
          entries: entryRows.map(serializeEntry),
          attachments: attachmentRows.map(serializeAttachment),
        });
        return;
      }

      // SYNC: Push entry mutations (LWW)
      if (pathname === "/api/sync/push" && method === "POST") {
        const body = await readJsonBody(req, 4 * 1024 * 1024);
        const incomingEntries = Array.isArray(body.entries) ? body.entries : [];
        const serverTime = Date.now();
        const acceptedIds = [];

        const getExisting = db.prepare(`SELECT id, updated_at FROM entries WHERE id = ? AND user_id = ?`);
        const checkOwnerConflict = db.prepare(`SELECT user_id FROM entries WHERE id = ?`);
        const upsertStmt = db.prepare(`
          INSERT INTO entries (
            id, user_id, title, body, entry_date, mood_valence, mood_kind,
            feelings_json, contexts_json, prompt_id, prompt_text, location_label,
            is_bookmarked, is_pinned, word_count, created_at, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            body = excluded.body,
            entry_date = excluded.entry_date,
            mood_valence = excluded.mood_valence,
            mood_kind = excluded.mood_kind,
            feelings_json = excluded.feelings_json,
            contexts_json = excluded.contexts_json,
            prompt_id = excluded.prompt_id,
            prompt_text = excluded.prompt_text,
            location_label = excluded.location_label,
            is_bookmarked = excluded.is_bookmarked,
            is_pinned = excluded.is_pinned,
            word_count = excluded.word_count,
            updated_at = excluded.updated_at,
            deleted_at = excluded.deleted_at
          WHERE entries.user_id = excluded.user_id
        `);

        db.exec("BEGIN IMMEDIATE");
        try {
          for (const raw of incomingEntries) {
            if (!raw || typeof raw.id !== "string" || raw.id.length < 8) continue;
            const ownerRow = checkOwnerConflict.get(raw.id);
            if (ownerRow && ownerRow.user_id !== session.user.id) continue;

            const existing = getExisting.get(raw.id, session.user.id);
            const incomingUpdatedAt = Number(raw.updatedAt) || serverTime;
            if (existing && existing.updated_at > incomingUpdatedAt) {
              continue; // Server already holds a newer revision
            }

            const title = sanitizeString(String(raw.title || ""), 300);
            const entryBody = sanitizeString(String(raw.body || ""), 100_000);
            const entryDate = Number(raw.entryDate) || serverTime;
            const moodValence =
              raw.moodValence === null || raw.moodValence === undefined
                ? null
                : Math.max(-1, Math.min(1, Number(raw.moodValence)));
            const moodKind = raw.moodKind === "moment" || raw.moodKind === "daily" ? raw.moodKind : null;
            const feelings = Array.isArray(raw.feelings) ? raw.feelings.slice(0, 12).map(String) : [];
            const contexts = Array.isArray(raw.contexts) ? raw.contexts.slice(0, 12).map(String) : [];
            const promptId = raw.promptId ? sanitizeString(String(raw.promptId), 80) : null;
            const promptText = raw.promptText ? sanitizeString(String(raw.promptText), 400) : null;
            const locationLabel = sanitizeString(String(raw.locationLabel || ""), 120);
            const isBookmarked = raw.isBookmarked ? 1 : 0;
            const isPinned = raw.isPinned ? 1 : 0;
            const wordCount = countWords(`${title} ${entryBody}`);
            const createdAt = Number(raw.createdAt) || entryDate;
            const deletedAt = raw.deletedAt ? Number(raw.deletedAt) : null;

            upsertStmt.run(
              raw.id,
              session.user.id,
              title,
              entryBody,
              entryDate,
              moodValence,
              moodKind,
              JSON.stringify(feelings),
              JSON.stringify(contexts),
              promptId,
              promptText,
              locationLabel,
              isBookmarked,
              isPinned,
              wordCount,
              createdAt,
              Math.max(incomingUpdatedAt, serverTime),
              deletedAt
            );
            acceptedIds.push(raw.id);
          }
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }

        if (acceptedIds.length > 0) {
          broadcastToUser(
            session.user.id,
            "sync",
            { reason: "entries", serverTime, count: acceptedIds.length },
            session.token
          );
        }

        const updatedRows = db
          .prepare(`SELECT * FROM entries WHERE user_id = ? AND updated_at >= ?`)
          .all(session.user.id, serverTime - 1000);

        sendJson(req, res, 200, {
          serverTime,
          acceptedIds,
          entries: updatedRows.map(serializeEntry),
        });
        return;
      }

      // ATTACHMENTS: Upload photo or audio memo
      if (pathname === "/api/attachments" && method === "POST") {
        const body = await readJsonBody(req, 20 * 1024 * 1024);
        const id = String(body.id || crypto.randomUUID());
        const entryId = String(body.entryId || "");
        const kind = body.kind === "audio" ? "audio" : body.kind === "photo" ? "photo" : null;
        const mimeType = String(body.mimeType || "").toLowerCase();
        const fileName = sanitizeString(String(body.fileName || "attachment"), 160);
        const durationSec = typeof body.durationSec === "number" ? body.durationSec : null;
        const caption = sanitizeString(String(body.caption || ""), 300);
        const waveform = Array.isArray(body.waveform) ? body.waveform.slice(0, 80).map(Number) : null;
        const dataBase64 = String(body.dataBase64 || "");

        if (!isValidUUID(id)) {
          sendJson(req, res, 400, { error: "Invalid attachment ID." });
          return;
        }
        if (!entryId || !kind || !dataBase64) {
          sendJson(req, res, 400, { error: "Attachment upload is missing required file data." });
          return;
        }
        if (kind === "photo" && !isValidMimeType(mimeType, ALLOWED_IMAGE_MIMES)) {
          sendJson(req, res, 400, { error: "Only image files can be attached as photos." });
          return;
        }
        if (kind === "audio" && !isValidMimeType(mimeType, ALLOWED_AUDIO_MIMES)) {
          sendJson(req, res, 400, { error: "Unsupported voice memo audio format." });
          return;
        }

        const entryOwner = db.prepare(`SELECT id FROM entries WHERE id = ? AND user_id = ?`).get(entryId, session.user.id);
        if (!entryOwner) {
          sendJson(req, res, 404, { error: "Save or create the entry before attaching files." });
          return;
        }

        const buffer = Buffer.from(dataBase64, "base64");
        if (buffer.length === 0 || buffer.length > MAX_ATTACHMENT_BYTES) {
          sendJson(req, res, 400, { error: "Attachment must be between 1 byte and 15 MB." });
          return;
        }

        const userDir = path.join(UPLOADS_DIR, session.user.id);
        fs.mkdirSync(userDir, { recursive: true });
        const ext = mimeType.includes("png")
          ? ".png"
          : mimeType.includes("webp")
            ? ".webp"
            : mimeType.includes("mp4") || mimeType.includes("m4a")
              ? ".m4a"
              : mimeType.includes("ogg")
                ? ".ogg"
                : mimeType.includes("wav")
                  ? ".wav"
                  : kind === "audio"
                    ? ".webm"
                    : ".jpg";

        const fileKey = `${id}${ext}`;
        const storagePath = path.join(userDir, fileKey);
        fs.writeFileSync(storagePath, buffer);

        const now = Date.now();
        db.prepare(`
          INSERT INTO attachments (
            id, entry_id, user_id, kind, mime_type, file_name, size_bytes,
            duration_sec, caption, waveform_json, storage_path, created_at, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
          ON CONFLICT(id) DO UPDATE SET
            caption = excluded.caption,
            updated_at = excluded.updated_at,
            deleted_at = NULL
        `).run(
          id,
          entryId,
          session.user.id,
          kind,
          mimeType,
          fileName,
          buffer.length,
          durationSec,
          caption,
          waveform ? JSON.stringify(waveform) : null,
          storagePath,
          now,
          now
        );

        const row = db.prepare(`SELECT * FROM attachments WHERE id = ?`).get(id);
        broadcastToUser(session.user.id, "sync", { reason: "attachment", serverTime: now }, session.token);
        sendJson(req, res, 201, { attachment: serializeAttachment(row) });
        return;
      }

      // ATTACHMENTS: Serve or delete specific attachment
      if (pathname.startsWith("/api/attachments/")) {
        const attachmentId = pathname.slice("/api/attachments/".length).trim();
        if (!isValidUUID(attachmentId)) {
          sendJson(req, res, 400, { error: "Invalid attachment ID." });
          return;
        }
        const row = db
          .prepare(`SELECT * FROM attachments WHERE id = ? AND user_id = ? AND deleted_at IS NULL`)
          .get(attachmentId, session.user.id);

        if (!row) {
          sendJson(req, res, 404, { error: "Attachment not found." });
          return;
        }

        if (method === "DELETE") {
          const now = Date.now();
          db.prepare(`UPDATE attachments SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?`).run(
            now,
            now,
            attachmentId,
            session.user.id
          );
          if (row.storage_path && fs.existsSync(row.storage_path)) {
            try {
              fs.unlinkSync(row.storage_path);
            } catch {
              // ignore unlink failures
            }
          }
          broadcastToUser(session.user.id, "sync", { reason: "attachment_deleted", serverTime: now }, session.token);
          sendJson(req, res, 200, { ok: true, id: attachmentId, updatedAt: now });
          return;
        }

        if (method === "GET") {
          if (!fs.existsSync(row.storage_path)) {
            sendJson(req, res, 404, { error: "Attachment file is missing on disk." });
            return;
          }
          const stat = fs.statSync(row.storage_path);
          const range = req.headers.range;
          if (range) {
            const match = /^bytes=(\d*)-(\d*)$/.exec(range);
            if (match) {
              const start = match[1] ? Number(match[1]) : 0;
              const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
              if (start <= end && start < stat.size) {
                res.writeHead(206, {
                  "Content-Type": row.mime_type,
                  "Content-Range": `bytes ${start}-${end}/${stat.size}`,
                  "Accept-Ranges": "bytes",
                  "Content-Length": end - start + 1,
                  "Cache-Control": "private, max-age=31536000, immutable",
                  "X-Content-Type-Options": "nosniff",
                  ...getCorsHeaders(req),
                });
                fs.createReadStream(row.storage_path, { start, end }).pipe(res);
                return;
              }
            }
          }
          res.writeHead(200, {
            "Content-Type": row.mime_type,
            "Content-Length": stat.size,
            "Accept-Ranges": "bytes",
            "Cache-Control": "private, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
            ...getCorsHeaders(req),
          });
          fs.createReadStream(row.storage_path).pipe(res);
          return;
        }
      }

      // EXPORT: Download JSON or Markdown
      if (pathname === "/api/export" && method === "GET") {
        const format = urlObj.searchParams.get("format") === "markdown" ? "markdown" : "json";
        const rows = db
          .prepare(`SELECT * FROM entries WHERE user_id = ? AND deleted_at IS NULL ORDER BY entry_date DESC`)
          .all(session.user.id);
        const entries = rows.map(serializeEntry);

        if (format === "markdown") {
          const md = entries
            .map((e) => {
              const dateLabel = new Date(e.entryDate).toLocaleString("en-US", {
                dateStyle: "full",
                timeStyle: "short",
              });
              const meta = [
                e.feelings.length ? `Feelings: ${e.feelings.join(", ")}` : "",
                e.contexts.length ? `Contexts: ${e.contexts.join(", ")}` : "",
                e.locationLabel ? `Location: ${e.locationLabel}` : "",
              ]
                .filter(Boolean)
                .join(" · ");
              return [
                `# ${e.title || dateLabel}`,
                `*${dateLabel}*${meta ? ` — ${meta}` : ""}`,
                e.promptText ? `> Reflection prompt: ${e.promptText}` : "",
                e.body,
              ]
                .filter(Boolean)
                .join("\n\n");
            })
            .join("\n\n---\n\n");

          res.writeHead(200, {
            "Content-Type": "text/markdown; charset=utf-8",
            "Content-Disposition": `attachment; filename="journal-export.md"`,
            "X-Content-Type-Options": "nosniff",
            ...getCorsHeaders(req),
          });
          res.end(md);
          return;
        }

        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="journal-export.json"`,
          "X-Content-Type-Options": "nosniff",
          ...getCorsHeaders(req),
        });
        res.end(JSON.stringify({ exportedAt: new Date().toISOString(), entries }, null, 2));
        return;
      }

      sendJson(req, res, 404, { error: "API route not found." });
      return;
    }

    serveStatic(req, res, pathname);
  } catch (err) {
    const status = err?.status || 500;
    const message = status < 500 ? err.message : "Something went wrong while saving your journal data.";
    if (status >= 500) {
      console.error("[Journal Server Error]", err);
    }
    if (!res.headersSent) {
      sendJson(req, res, status, { error: message });
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Journal sync server running on http://${HOST}:${PORT}`);
});
