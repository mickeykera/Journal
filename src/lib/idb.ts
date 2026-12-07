import type { JournalAttachment, JournalEntry } from "../types/journal";

const DB_NAME = "journal_offline_cache";
const DB_VERSION = 1;
const STORE_ENTRIES = "entries";
const STORE_ATTACHMENTS = "attachments";
const STORE_META = "meta";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ENTRIES)) {
        const store = db.createObjectStore(STORE_ENTRIES, { keyPath: "storageKey" });
        store.createIndex("scope", "scope", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_ATTACHMENTS)) {
        const store = db.createObjectStore(STORE_ATTACHMENTS, { keyPath: "storageKey" });
        store.createIndex("scope", "scope", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGetEntries(scope: string): Promise<JournalEntry[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ENTRIES, "readonly");
    const idx = tx.objectStore(STORE_ENTRIES).index("scope");
    const req = idx.getAll(scope);
    req.onsuccess = () => {
      const rows = (req.result || []).map((r: { entry: JournalEntry }) => r.entry);
      rows.sort((a, b) => b.entryDate - a.entryDate);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function idbPutEntries(scope: string, entries: JournalEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ENTRIES, "readwrite");
    const store = tx.objectStore(STORE_ENTRIES);
    for (const entry of entries) {
      store.put({ storageKey: `${scope}:${entry.id}`, scope, entry });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbGetAttachments(scope: string): Promise<JournalAttachment[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ATTACHMENTS, "readonly");
    const idx = tx.objectStore(STORE_ATTACHMENTS).index("scope");
    const req = idx.getAll(scope);
    req.onsuccess = () => {
      const rows = (req.result || []).map((r: { attachment: JournalAttachment }) => r.attachment);
      rows.sort((a, b) => a.createdAt - b.createdAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function idbPutAttachments(scope: string, attachments: JournalAttachment[]): Promise<void> {
  if (attachments.length === 0) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ATTACHMENTS, "readwrite");
    const store = tx.objectStore(STORE_ATTACHMENTS);
    for (const attachment of attachments) {
      store.put({ storageKey: `${scope}:${attachment.id}`, scope, attachment });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbGetMeta<T = unknown>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, "readonly");
    const req = tx.objectStore(STORE_META).get(key);
    req.onsuccess = () => resolve(req.result ? (req.result.value as T) : null);
    req.onerror = () => reject(req.error);
  });
}

export async function idbSetMeta(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, "readwrite");
    tx.objectStore(STORE_META).put({ key, value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
