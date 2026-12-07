import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "journal-test-"));
const port = 3419;
const baseUrl = `http://127.0.0.1:${port}`;

const server = spawn("node", ["server/index.mjs"], {
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", JOURNAL_DATA_DIR: tempDir },
  stdio: ["ignore", "pipe", "pipe"],
});

async function waitForHealth() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Server failed to start within timeout");
}

async function req(pathname, options = {}, token = null) {
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(`${baseUrl}${pathname}`, { ...options, headers });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, data: json };
}

try {
  await waitForHealth();

  // 1. Register Device A
  const reg = await req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: "alex@example.com",
      password: "quiet-password",
      displayName: "Alex",
      deviceName: "Linux Desktop",
      seedStarterEntries: true,
    }),
  });
  assert.equal(reg.status, 201);
  const tokenA = reg.data.token;
  assert.ok(tokenA);

  // 2. Login Device B with same account
  const loginB = await req("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: "alex@example.com",
      password: "quiet-password",
      deviceName: "iPhone Browser",
    }),
  });
  assert.equal(loginB.status, 200);
  const tokenB = loginB.data.token;
  assert.equal(loginB.data.devices.length, 2);

  // 3. Push a new entry from Device A
  const entryId = "11111111-1111-4111-8111-111111111111";
  const now = Date.now();
  const push = await req(
    "/api/sync/push",
    {
      method: "POST",
      body: JSON.stringify({
        entries: [
          {
            id: entryId,
            title: "Feeling lighter after our walk",
            body: "Talked openly about feeling overwhelmed lately, and naming it helped.",
            entryDate: now,
            moodValence: 0.45,
            moodKind: "moment",
            feelings: ["Relieved", "Hopeful"],
            contexts: ["Walk", "Self-Care"],
            promptId: "unpack-weight",
            promptText: "What feels heaviest right now?",
            locationLabel: "Park Trail",
            isBookmarked: true,
            isPinned: false,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          },
        ],
      }),
    },
    tokenA
  );
  assert.equal(push.status, 200);
  assert.deepEqual(push.data.acceptedIds, [entryId]);

  // 4. Upload a tiny PNG photo and WebM audio attachment on Device A
  const tinyPngBase64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const photoRes = await req(
    "/api/attachments",
    {
      method: "POST",
      body: JSON.stringify({
        id: "22222222-2222-4222-8222-222222222222",
        entryId,
        kind: "photo",
        mimeType: "image/png",
        fileName: "sunset.png",
        dataBase64: tinyPngBase64,
      }),
    },
    tokenA
  );
  assert.equal(photoRes.status, 201);

  const audioRes = await req(
    "/api/attachments",
    {
      method: "POST",
      body: JSON.stringify({
        id: "33333333-3333-4333-8333-333333333333",
        entryId,
        kind: "audio",
        mimeType: "audio/webm",
        fileName: "memo.webm",
        durationSec: 4.2,
        waveform: [0.3, 0.6, 0.8, 0.4],
        dataBase64: Buffer.from("fake-webm-audio-bytes").toString("base64"),
      }),
    },
    tokenA
  );
  assert.equal(audioRes.status, 201);

  // 5. Device B pulls sync and sees all 3 entries + 2 attachments
  const syncB = await req("/api/sync?since=0", {}, tokenB);
  assert.equal(syncB.status, 200);
  assert.equal(syncB.data.entries.length, 3);
  assert.equal(syncB.data.attachments.length, 2);
  const syncedEntry = syncB.data.entries.find((e) => e.id === entryId);
  assert.equal(syncedEntry.title, "Feeling lighter after our walk");
  assert.equal(syncedEntry.isBookmarked, true);

  // 6. Verify HTTP Range streaming on audio attachment
  const rangeRes = await fetch(`${baseUrl}/api/attachments/33333333-3333-4333-8333-333333333333`, {
    headers: { Authorization: `Bearer ${tokenB}`, Range: "bytes=0-3" },
  });
  assert.equal(rangeRes.status, 206);
  assert.equal(await rangeRes.text(), "fake");

  // 7. Passcode lock set + verify across devices
  const pinSet = await req(
    "/api/account/preferences",
    {
      method: "PATCH",
      body: JSON.stringify({ passcode: "2580", themePreference: "dark", autoLockMinutes: 1 }),
    },
    tokenA
  );
  assert.equal(pinSet.status, 200);
  assert.equal(pinSet.data.user.hasPasscode, true);
  assert.equal(pinSet.data.user.themePreference, "dark");

  const pinBad = await req(
    "/api/account/verify-passcode",
    { method: "POST", body: JSON.stringify({ passcode: "9999" }) },
    tokenB
  );
  assert.equal(pinBad.status, 403);

  const pinGood = await req(
    "/api/account/verify-passcode",
    { method: "POST", body: JSON.stringify({ passcode: "2580" }) },
    tokenB
  );
  assert.equal(pinGood.status, 200);
  assert.equal(pinGood.data.valid, true);

  // 8. Export Markdown & JSON
  const mdExport = await req("/api/export?format=markdown", {}, tokenB);
  assert.equal(mdExport.status, 200);
  assert.ok(mdExport.data.includes("Feeling lighter after our walk"));

  // 9. Soft delete entry on Device B -> sync tombstone to Device A
  const delTime = Date.now() + 50;
  await req(
    "/api/sync/push",
    {
      method: "POST",
      body: JSON.stringify({
        entries: [{ ...syncedEntry, updatedAt: delTime, deletedAt: delTime }],
      }),
    },
    tokenB
  );
  const syncA = await req(`/api/sync?since=${now - 10}`, {}, tokenA);
  const deletedRow = syncA.data.entries.find((e) => e.id === entryId);
  assert.ok(deletedRow.deletedAt);

  // 10. CORS preflight & origin headers for Capacitor iOS (capacitor://localhost) and Android (http://localhost)
  const preflight = await fetch(`${baseUrl}/api/sync`, {
    method: "OPTIONS",
    headers: {
      Origin: "capacitor://localhost",
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "Authorization, Content-Type",
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), "capacitor://localhost");

  const corsGet = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: "http://localhost" },
  });
  assert.equal(corsGet.status, 200);
  assert.equal(corsGet.headers.get("access-control-allow-origin"), "http://localhost");

  console.log("ALL MULTI-DEVICE DATABASE SYNC & API TESTS PASSED");
} finally {
  server.kill("SIGTERM");
  fs.rmSync(tempDir, { recursive: true, force: true });
}
