import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type {
  DeviceSession,
  JournalAttachment,
  JournalEntry,
  SyncState,
  ThemePreference,
  UserProfile,
} from "../types/journal";
import {
  apiDeleteAttachment,
  apiFetchMe,
  apiLogin,
  apiLogout,
  apiPullSync,
  apiPushEntries,
  apiRegister,
  apiRevokeDevice,
  apiUpdatePreferences,
  apiUploadAttachment,
  apiVerifyPasscode,
  getStoredAuthToken,
  getSyncStreamUrl,
  setStoredAuthToken,
} from "../lib/api";
import {
  idbGetAttachments,
  idbGetEntries,
  idbGetMeta,
  idbPutAttachments,
  idbPutEntries,
  idbSetMeta,
} from "../lib/idb";
import { applyThemeWithSuppression, getStoredThemePreference } from "../lib/theme";

const GUEST_SCOPE = "guest";
const LOCK_VERIFIER_KEY = (userId: string) => `passcode_verifier:${userId}`;
const LAST_SYNC_KEY = (userId: string) => `last_sync:${userId}`;

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback FNV-1a mix for non-secure plain-HTTP LAN origins
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0");
}

function fileToBase64(dataUrl: string): string {
  const comma = dataUrl.indexOf(",");
  return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
}

export function useJournalStore() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [devices, setDevices] = useState<DeviceSession[]>([]);
  const [authReady, setAuthReady] = useState(false);

  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [attachments, setAttachments] = useState<JournalAttachment[]>([]);
  const [syncState, setSyncState] = useState<SyncState>("synced");
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [themePref, setThemePref] = useState<ThemePreference>(() => getStoredThemePreference());
  const [isLocked, setIsLocked] = useState(false);

  const scopeRef = useRef<string>(GUEST_SCOPE);
  const entriesRef = useRef<JournalEntry[]>([]);
  const attachmentsRef = useRef<JournalAttachment[]>([]);
  const themePrefRef = useRef<ThemePreference>(themePref);
  const syncingRef = useRef(false);
  const hiddenAtRef = useRef<number | null>(null);

  entriesRef.current = entries;
  attachmentsRef.current = attachments;
  themePrefRef.current = themePref;

  const activeScope = user?.id || GUEST_SCOPE;
  scopeRef.current = activeScope;

  // Apply theme preference and listen to OS changes when set to 'system'
  useEffect(() => {
    applyThemeWithSuppression(themePref);
    if (themePref !== "system") return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyThemeWithSuppression("system");
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [themePref]);

  const loadLocalScope = useCallback(async (scope: string) => {
    const [cachedEntries, cachedAttachments, savedSync] = await Promise.all([
      idbGetEntries(scope),
      idbGetAttachments(scope),
      idbGetMeta<number>(LAST_SYNC_KEY(scope)),
    ]);
    setEntries(cachedEntries);
    setAttachments(cachedAttachments);
    setLastSyncedAt(savedSync);
    return { cachedEntries, cachedAttachments, savedSync: savedSync || 0 };
  }, []);

  const syncWithServer = useCallback(
    async (currentUser: UserProfile | null, fullReset = false) => {
      if (!currentUser || syncingRef.current) return;

      syncingRef.current = true;
      setSyncState("syncing");
      const scope = currentUser.id;

      try {
        // 1. Push local dirty entries
        const dirtyEntries = entriesRef.current.filter((e) => e.dirty);
        if (dirtyEntries.length > 0) {
          await apiPushEntries(dirtyEntries);
          const cleaned = dirtyEntries.map((e) => ({ ...e, dirty: false }));
          await idbPutEntries(scope, cleaned);
        }

        // 2. Upload pending attachments
        const pendingAtts = attachmentsRef.current.filter((a) => a.pendingUpload && a.localDataUrl && !a.deletedAt);
        for (const att of pendingAtts) {
          try {
            const { attachment: uploaded } = await apiUploadAttachment({
              id: att.id,
              entryId: att.entryId,
              kind: att.kind,
              mimeType: att.mimeType,
              fileName: att.fileName,
              durationSec: att.durationSec,
              caption: att.caption,
              waveform: att.waveform,
              dataBase64: fileToBase64(att.localDataUrl!),
            });
            await idbPutAttachments(scope, [{ ...uploaded, pendingUpload: false }]);
          } catch {
            // Keep pending if entry wasn't pushed or attachment failed transiently
          }
        }

        // 3. Pull delta from server
        const lastSync = fullReset ? 0 : (await idbGetMeta<number>(LAST_SYNC_KEY(scope))) || 0;
        const delta = await apiPullSync(lastSync);

        // Merge entries (server wins unless local still dirty)
        const entryMap = new Map(entriesRef.current.map((e) => [e.id, { ...e, dirty: false }]));
        for (const serverEntry of delta.entries) {
          const local = entryMap.get(serverEntry.id);
          if (!local || !local.dirty || serverEntry.updatedAt >= local.updatedAt) {
            entryMap.set(serverEntry.id, { ...serverEntry, dirty: false });
          }
        }
        const mergedEntries = Array.from(entryMap.values()).sort((a, b) => b.entryDate - a.entryDate);
        await idbPutEntries(scope, mergedEntries);

        // Merge attachments
        const attMap = new Map(attachmentsRef.current.map((a) => [a.id, a]));
        for (const serverAtt of delta.attachments) {
          attMap.set(serverAtt.id, { ...serverAtt, pendingUpload: false });
        }
        const mergedAtts = Array.from(attMap.values()).sort((a, b) => a.createdAt - b.createdAt);
        await idbPutAttachments(scope, mergedAtts);

        await idbSetMeta(LAST_SYNC_KEY(scope), delta.serverTime);

        if (scopeRef.current === scope) {
          setEntries(mergedEntries);
          setAttachments(mergedAtts);
          setUser(delta.user);
          if (delta.user.themePreference !== themePrefRef.current) {
            setThemePref(delta.user.themePreference);
          }
          setLastSyncedAt(delta.serverTime);
          setSyncState("synced");
        }
      } catch (err) {
        const status = (err as Error & { status?: number })?.status;
        if (status === 401) {
          setStoredAuthToken(null);
          setUser(null);
          setDevices([]);
          setSyncState("offline");
        } else {
          setSyncState(navigator.onLine ? "error" : "offline");
        }
      } finally {
        syncingRef.current = false;
      }
    },
    []
  );

  // Initial bootstrap: check session & cached IndexedDB
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = getStoredAuthToken();
      if (token) {
        try {
          const me = await apiFetchMe();
          if (cancelled) return;
          scopeRef.current = me.user.id;
          setUser(me.user);
          setDevices(me.devices);
          setThemePref(me.user.themePreference);
          if (me.user.hasPasscode) {
            setIsLocked(true);
          }
          await loadLocalScope(me.user.id);
          await syncWithServer(me.user, false);
          setAuthReady(true);
          return;
        } catch {
          // If offline or unauthenticated, fall back gracefully
        }
      }
      if (!cancelled) {
        scopeRef.current = GUEST_SCOPE;
        await loadLocalScope(GUEST_SCOPE);
        setSyncState(navigator.onLine ? "synced" : "offline");
        setAuthReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadLocalScope, syncWithServer]);

  // Live SSE sync stream + online/visibility sync + automatic background sync
  useEffect(() => {
    if (!user) return;
    const streamUrl = getSyncStreamUrl();
    const es = new EventSource(streamUrl);

    es.addEventListener("sync", () => {
      syncWithServer(user, false);
    });

    const onOnline = () => syncWithServer(user, false);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === "visible") {
        if (user.hasPasscode && hiddenAtRef.current) {
          const elapsedMin = (Date.now() - hiddenAtRef.current) / 60_000;
          if (user.autoLockMinutes === 0 || (user.autoLockMinutes > 0 && elapsedMin >= user.autoLockMinutes)) {
            setIsLocked(true);
          }
        }
        hiddenAtRef.current = null;
        syncWithServer(user, false);
      }
    };

    // Auto-sync every 60 seconds in the background (no manual tap needed)
    const autoSyncInterval = setInterval(() => {
      if (navigator.onLine && document.visibilityState !== "hidden") {
        syncWithServer(user, false);
      }
    }, 60_000);

    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(autoSyncInterval);
      es.close();
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [user, syncWithServer]);

  const migrateGuestEntriesIfAny = useCallback(async (signedInUser: UserProfile) => {
    const guestEntries = await idbGetEntries(GUEST_SCOPE);
    const activeGuest = guestEntries.filter((e) => !e.deletedAt);
    if (activeGuest.length > 0) {
      const dirtyMigrated = activeGuest.map((e) => ({ ...e, dirty: true, updatedAt: Date.now() }));
      await idbPutEntries(signedInUser.id, dirtyMigrated);
      // Mark guest entries migrated cleanly
      await idbPutEntries(
        GUEST_SCOPE,
        activeGuest.map((e) => ({ ...e, deletedAt: Date.now(), dirty: false }))
      );
      const guestAtts = await idbGetAttachments(GUEST_SCOPE);
      if (guestAtts.length > 0) {
        await idbPutAttachments(
          signedInUser.id,
          guestAtts.map((a) => ({ ...a, pendingUpload: true }))
        );
      }
    }
  }, []);

  const registerAccount = useCallback(
    async (payload: { email: string; password: string; displayName: string; seedStarterEntries?: boolean }) => {
      const data = await apiRegister(payload);
      await migrateGuestEntriesIfAny(data.user);
      scopeRef.current = data.user.id;
      setUser(data.user);
      setDevices(data.devices);
      setThemePref(data.user.themePreference);
      await loadLocalScope(data.user.id);
      await syncWithServer(data.user, true);
      toast.success(`Welcome, ${data.user.displayName}. Your journal is synced.`);
      return data.user;
    },
    [loadLocalScope, migrateGuestEntriesIfAny, syncWithServer]
  );

  const loginAccount = useCallback(
    async (payload: { email: string; password: string }) => {
      const data = await apiLogin(payload);
      await migrateGuestEntriesIfAny(data.user);
      scopeRef.current = data.user.id;
      setUser(data.user);
      setDevices(data.devices);
      setThemePref(data.user.themePreference);
      setIsLocked(false);
      await loadLocalScope(data.user.id);
      await syncWithServer(data.user, true);
      toast.success(`Signed in as ${data.user.displayName}`);
      return data.user;
    },
    [loadLocalScope, migrateGuestEntriesIfAny, syncWithServer]
  );

  const logoutAccount = useCallback(async () => {
    await apiLogout();
    scopeRef.current = GUEST_SCOPE;
    setUser(null);
    setDevices([]);
    setIsLocked(false);
    await loadLocalScope(GUEST_SCOPE);
    toast("Signed out");
  }, [loadLocalScope]);

  const refreshDevices = useCallback(async () => {
    if (!user) return;
    const me = await apiFetchMe();
    setDevices(me.devices);
    setUser(me.user);
  }, [user]);

  const revokeDevice = useCallback(
    async (devicePrefix: string) => {
      const res = await apiRevokeDevice(devicePrefix);
      setDevices(res.devices);
      toast("Device signed out");
    },
    []
  );

  const updateTheme = useCallback(
    async (nextTheme: ThemePreference) => {
      setThemePref(nextTheme);
      if (user) {
        try {
          const res = await apiUpdatePreferences({ themePreference: nextTheme });
          setUser(res.user);
        } catch {
          // Local theme still applied
        }
      }
    },
    [user]
  );

  const updateAccountPreferences = useCallback(
    async (payload: {
      displayName?: string;
      autoLockMinutes?: number;
      passcode?: string;
      currentPasscode?: string;
      removePasscode?: boolean;
    }) => {
      if (!user) return;
      const res = await apiUpdatePreferences(payload);
      setUser(res.user);
      if (payload.passcode) {
        const digest = await sha256Hex(`${res.user.id}:${payload.passcode}`);
        await idbSetMeta(LOCK_VERIFIER_KEY(res.user.id), digest);
        toast.success("Privacy passcode saved across your devices");
      } else if (payload.removePasscode) {
        await idbSetMeta(LOCK_VERIFIER_KEY(res.user.id), null);
        setIsLocked(false);
        toast("Privacy passcode turned off");
      } else {
        toast.success("Preferences updated");
      }
    },
    [user]
  );

  const unlockWithPasscode = useCallback(
    async (pin: string): Promise<boolean> => {
      if (!user) {
        setIsLocked(false);
        return true;
      }
      if (navigator.onLine) {
        try {
          await apiVerifyPasscode(pin);
          const digest = await sha256Hex(`${user.id}:${pin}`);
          await idbSetMeta(LOCK_VERIFIER_KEY(user.id), digest);
          setIsLocked(false);
          return true;
        } catch (err) {
          const status = (err as Error & { status?: number })?.status;
          if (status === 403) return false;
        }
      }
      // Offline fallback verifier
      const cached = await idbGetMeta<string>(LOCK_VERIFIER_KEY(user.id));
      const digest = await sha256Hex(`${user.id}:${pin}`);
      if (cached && cached === digest) {
        setIsLocked(false);
        return true;
      }
      return false;
    },
    [user]
  );

  const saveEntry = useCallback(
    async (
      draft: Omit<JournalEntry, "wordCount" | "createdAt" | "updatedAt" | "deletedAt"> & {
        createdAt?: number;
      },
      newAttachments: {
        id: string;
        kind: "photo" | "audio";
        mimeType: string;
        fileName: string;
        sizeBytes: number;
        durationSec: number | null;
        caption: string;
        waveform: number[] | null;
        dataUrl: string;
      }[] = [],
      removedAttachmentIds: string[] = []
    ) => {
      const now = Date.now();
      const scope = scopeRef.current;
      const wordCount = `${draft.title} ${draft.body}`.trim()
        ? `${draft.title} ${draft.body}`.trim().split(/\s+/).length
        : 0;

      const entry: JournalEntry = {
        ...draft,
        wordCount,
        createdAt: draft.createdAt || now,
        updatedAt: now,
        deletedAt: null,
        dirty: Boolean(user),
      };

      const nextEntries = [entry, ...entriesRef.current.filter((e) => e.id !== entry.id)].sort(
        (a, b) => b.entryDate - a.entryDate
      );
      setEntries(nextEntries);
      await idbPutEntries(scope, [entry]);

      // Queue new attachments locally first
      const stagedAtts: JournalAttachment[] = newAttachments.map((a) => ({
        id: a.id,
        entryId: entry.id,
        kind: a.kind,
        mimeType: a.mimeType,
        fileName: a.fileName,
        sizeBytes: a.sizeBytes,
        durationSec: a.durationSec,
        caption: a.caption,
        waveform: a.waveform,
        url: `/api/attachments/${a.id}`,
        localDataUrl: a.dataUrl,
        pendingUpload: Boolean(user),
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      }));

      let nextAtts = [...attachmentsRef.current];
      for (const remId of removedAttachmentIds) {
        nextAtts = nextAtts.map((a) => (a.id === remId ? { ...a, deletedAt: now, updatedAt: now } : a));
      }
      if (stagedAtts.length > 0) {
        nextAtts = [...nextAtts, ...stagedAtts];
      }
      setAttachments(nextAtts);
      if (stagedAtts.length > 0 || removedAttachmentIds.length > 0) {
        await idbPutAttachments(scope, nextAtts);
      }

      if (user) {
        setSyncState("syncing");
        try {
          await apiPushEntries([entry]);
          const cleanEntry = { ...entry, dirty: false };
          await idbPutEntries(scope, [cleanEntry]);
          setEntries((prev) => prev.map((e) => (e.id === entry.id ? cleanEntry : e)));

          for (const att of stagedAtts) {
            const { attachment: uploaded } = await apiUploadAttachment({
              id: att.id,
              entryId: att.entryId,
              kind: att.kind,
              mimeType: att.mimeType,
              fileName: att.fileName,
              durationSec: att.durationSec,
              caption: att.caption,
              waveform: att.waveform,
              dataBase64: fileToBase64(att.localDataUrl!),
            });
            const syncedAtt: JournalAttachment = { ...uploaded, pendingUpload: false };
            await idbPutAttachments(scope, [syncedAtt]);
            setAttachments((prev) => prev.map((a) => (a.id === att.id ? syncedAtt : a)));
          }

          for (const remId of removedAttachmentIds) {
            await apiDeleteAttachment(remId).catch(() => null);
          }

          const syncTs = Date.now();
          await idbSetMeta(LAST_SYNC_KEY(scope), syncTs);
          setLastSyncedAt(syncTs);
          setSyncState("synced");
        } catch {
          setSyncState(navigator.onLine ? "error" : "offline");
        }
      } else if (user) {
        setSyncState("offline");
      }

      return entry;
    },
    [user]
  );

  const toggleBookmark = useCallback(
    async (entryId: string) => {
      const target = entriesRef.current.find((e) => e.id === entryId);
      if (!target) return;
      const updated: JournalEntry = {
        ...target,
        isBookmarked: !target.isBookmarked,
        updatedAt: Date.now(),
        dirty: Boolean(user),
      };
      setEntries((prev) => prev.map((e) => (e.id === entryId ? updated : e)));
      await idbPutEntries(scopeRef.current, [updated]);
      if (user) {
        syncWithServer(user, false);
      }
    },
    [user, syncWithServer]
  );

  const restoreEntry = useCallback(
    async (entryId: string) => {
      const target = entriesRef.current.find((e) => e.id === entryId);
      if (!target) return;
      const restored: JournalEntry = {
        ...target,
        deletedAt: null,
        updatedAt: Date.now(),
        dirty: Boolean(user),
      };
      setEntries((prev) => prev.map((e) => (e.id === entryId ? restored : e)));
      await idbPutEntries(scopeRef.current, [restored]);
      if (user) {
        syncWithServer(user, false);
      }
      toast.success("Entry restored");
    },
    [user, syncWithServer]
  );

  const deleteEntry = useCallback(
    async (entryId: string) => {
      const target = entriesRef.current.find((e) => e.id === entryId);
      if (!target) return;
      const now = Date.now();
      const deleted: JournalEntry = {
        ...target,
        deletedAt: now,
        updatedAt: now,
        dirty: Boolean(user),
      };
      setEntries((prev) => prev.map((e) => (e.id === entryId ? deleted : e)));
      await idbPutEntries(scopeRef.current, [deleted]);
      if (user) {
        syncWithServer(user, false);
      }
      toast("Entry deleted", {
        duration: 6000,
        action: {
          label: "Undo",
          onClick: () => {
            restoreEntry(entryId);
          },
        },
      });
    },
    [user, syncWithServer, restoreEntry]
  );

  return {
    user,
    devices,
    authReady,
    entries: entries.filter((e) => !e.deletedAt),
    attachments: attachments.filter((a) => !a.deletedAt),
    syncState,
    lastSyncedAt,
    themePref,
    isLocked,
    setIsLocked,
    updateTheme,
    registerAccount,
    loginAccount,
    logoutAccount,
    refreshDevices,
    revokeDevice,
    updateAccountPreferences,
    unlockWithPasscode,
    saveEntry,
    toggleBookmark,
    deleteEntry,
    restoreEntry,
    triggerSync: () => syncWithServer(user, false),
  };
}
