import type {
  DeviceSession,
  JournalAttachment,
  JournalEntry,
  SavedLink,
  ThemePreference,
  UserProfile,
} from "../types/journal";

const TOKEN_STORAGE_KEY = "journal_auth_token";
const API_URL_STORAGE_KEY = "journal_api_base_url";
const DEFAULT_API_BASE_URL = String(import.meta.env.VITE_API_BASE_URL || "")
  .trim()
  .replace(/\/+$/, "");

export function isNativeAppRuntime(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.() || window.location.protocol === "capacitor:");
}

export function getApiBaseUrl(): string {
  try {
    const stored = localStorage.getItem(API_URL_STORAGE_KEY);
    if (stored !== null) return stored.trim().replace(/\/+$/, "");
  } catch {
    // ignore
  }
  return DEFAULT_API_BASE_URL;
}

export function setApiBaseUrl(url: string): string {
  const clean = url.trim().replace(/\/+$/, "");
  try {
    if (clean) localStorage.setItem(API_URL_STORAGE_KEY, clean);
    else localStorage.removeItem(API_URL_STORAGE_KEY);
  } catch {
    // ignore
  }
  return clean;
}

export function buildApiUrl(path: string): string {
  const base = getApiBaseUrl();
  if (!base) return path;
  return `${base}${path}`;
}

export async function apiTestServerHealth(customBaseUrl?: string): Promise<boolean> {
  const base = (customBaseUrl !== undefined ? customBaseUrl : getApiBaseUrl()).trim().replace(/\/+$/, "");
  const target = base ? `${base}/api/health` : "/api/health";
  const res = await fetch(target, { method: "GET" });
  if (!res.ok) throw new Error("Server responded with an error.");
  const data = await res.json();
  return Boolean(data?.ok);
}

export function getStoredAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function getDeviceLabel(): string {
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return "iPhone Browser";
  if (/iPad/i.test(ua)) return "iPad Browser";
  if (/Android/i.test(ua)) return "Android Browser";
  if (/Macintosh/i.test(ua)) return "Mac Browser";
  if (/Linux/i.test(ua)) return "Linux Desktop";
  if (/Windows/i.test(ua)) return "Windows Browser";
  return "Web Browser";
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredAuthToken();
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (isNativeAppRuntime() && !getApiBaseUrl()) {
    throw new Error("Set your Sync Server URL in Account & Privacy before syncing.");
  }
  const res = await fetch(buildApiUrl(path), {
    ...options,
    headers,
    credentials: "include",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "Unable to reach journal server. Check your connection and try again.");
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return data as T;
}

export async function apiRegister(payload: {
  email: string;
  password: string;
  displayName: string;
  seedStarterEntries?: boolean;
}) {
  const data = await request<{ token: string; user: UserProfile; devices: DeviceSession[] }>(
    "/api/auth/register",
    {
      method: "POST",
      body: JSON.stringify({ ...payload, deviceName: getDeviceLabel() }),
    }
  );
  setStoredAuthToken(data.token);
  return data;
}

export async function apiLogin(payload: { email: string; password: string }) {
  const data = await request<{ token: string; user: UserProfile; devices: DeviceSession[] }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ ...payload, deviceName: getDeviceLabel() }),
  });
  setStoredAuthToken(data.token);
  return data;
}

export async function apiLogout() {
  try {
    await request("/api/auth/logout", { method: "POST" });
  } finally {
    setStoredAuthToken(null);
  }
}

export async function apiFetchMe() {
  return request<{ user: UserProfile; devices: DeviceSession[] }>("/api/auth/me");
}

export async function apiUpdatePreferences(payload: {
  displayName?: string;
  themePreference?: ThemePreference;
  autoLockMinutes?: number;
  passcode?: string;
  currentPasscode?: string;
  removePasscode?: boolean;
}) {
  return request<{ user: UserProfile }>("/api/account/preferences", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function apiUpdateProfile(payload: {
  bio?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  profileColor?: string | null;
  profileSongUrl?: string | null;
  topConnections?: string[];
}) {
  return request<{ user: UserProfile }>("/api/account/profile", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function apiListSavedLinks(status?: string) {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return request<{ links: SavedLink[] }>(`/api/saved-links${qs}`);
}

export async function apiCreateSavedLink(payload: {
  url: string;
  title?: string;
  description?: string;
  sourcePlatform?: string;
  tags?: string[];
  status?: "want" | "remember" | "got";
}) {
  return request<SavedLink>("/api/saved-links", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function apiUpdateSavedLink(linkId: string, payload: Partial<SavedLink>) {
  return request<SavedLink>(`/api/saved-links/${encodeURIComponent(linkId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function apiDeleteSavedLink(linkId: string) {
  return request<{ ok: boolean }>(`/api/saved-links/${encodeURIComponent(linkId)}`, {
    method: "DELETE",
  });
}

export async function apiVerifyPasscode(passcode: string) {
  return request<{ valid: boolean }>("/api/account/verify-passcode", {
    method: "POST",
    body: JSON.stringify({ passcode }),
  });
}

export async function apiRevokeDevice(devicePrefix: string) {
  return request<{ devices: DeviceSession[] }>(`/api/account/sessions/${encodeURIComponent(devicePrefix)}`, {
    method: "DELETE",
  });
}

export async function apiPullSync(since = 0) {
  return request<{
    serverTime: number;
    user: UserProfile;
    entries: JournalEntry[];
    attachments: JournalAttachment[];
  }>(`/api/sync?since=${encodeURIComponent(String(since))}`);
}

export async function apiPushEntries(entries: JournalEntry[]) {
  return request<{
    serverTime: number;
    acceptedIds: string[];
    entries: JournalEntry[];
  }>("/api/sync/push", {
    method: "POST",
    body: JSON.stringify({ entries }),
  });
}

export async function apiUploadAttachment(payload: {
  id: string;
  entryId: string;
  kind: "photo" | "audio";
  mimeType: string;
  fileName: string;
  durationSec?: number | null;
  caption?: string;
  waveform?: number[] | null;
  dataBase64: string;
}) {
  return request<{ attachment: JournalAttachment }>("/api/attachments", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function apiDeleteAttachment(attachmentId: string) {
  return request<{ ok: boolean; id: string; updatedAt: number }>(`/api/attachments/${encodeURIComponent(attachmentId)}`, {
    method: "DELETE",
  });
}

export function getAttachmentSrc(attachment: JournalAttachment): string {
  if (attachment.localDataUrl) return attachment.localDataUrl;
  const token = getStoredAuthToken();
  const path = token ? `${attachment.url}?token=${encodeURIComponent(token)}` : attachment.url;
  return buildApiUrl(path);
}

export function getExportDownloadUrl(format: "json" | "markdown"): string {
  const token = getStoredAuthToken();
  const path = token
    ? `/api/export?format=${format}&token=${encodeURIComponent(token)}`
    : `/api/export?format=${format}`;
  return buildApiUrl(path);
}

export function getSyncStreamUrl(): string {
  const token = getStoredAuthToken();
  const path = token ? `/api/sync/stream?token=${encodeURIComponent(token)}` : "/api/sync/stream";
  return buildApiUrl(path);
}

export interface AIMessage {
  role: "user" | "assistant";
  content: string;
}

export async function apiAIChat(message: string, history: AIMessage[] = []) {
  return request<{ reply: string; timestamp: number }>("/api/ai/chat", {
    method: "POST",
    body: JSON.stringify({ message, history }),
  });
}
