import { useState } from "react";
import { Drawer } from "@base-ui/react/drawer";
import {
  CheckCircle2,
  Download,
  Laptop,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Music2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sun,
  User2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { DeviceSession, SavedLink, SyncState, ThemePreference, UserProfile } from "../types/journal";
import {
  apiTestServerHealth,
  getApiBaseUrl,
  getExportDownloadUrl,
  isNativeAppRuntime,
  setApiBaseUrl,
  apiUpdateProfile,
} from "../lib/api";
import { isSafeUrl, sanitizeUrl } from "../lib/security";
import { formatRelativeLastSeen } from "../lib/date";
import { exportLocalJournal } from "../lib/exportLocal";
import { startProCheckout } from "../lib/billing";
import { SavedLinksSection } from "./SavedLinksSection";
import {
  signInWithFirebase,
  signUpWithFirebase,
  signInWithSupabase,
  signUpWithSupabase,
} from "../lib/authExternal";

interface AccountSheetProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile | null;
  devices: DeviceSession[];
  syncState: SyncState;
  lastSyncedAt: number | null;
  themePref: ThemePreference;
  onUpdateTheme: (pref: ThemePreference) => void;
  onRegister: (payload: {
    email: string;
    password: string;
    displayName: string;
    seedStarterEntries?: boolean;
  }) => Promise<unknown>;
  onLogin: (payload: { email: string; password: string }) => Promise<unknown>;
  onLogout: () => Promise<void>;
  onRevokeDevice: (prefix: string) => Promise<void>;
  onUpdatePreferences: (payload: {
    displayName?: string;
    autoLockMinutes?: number;
    passcode?: string;
    currentPasscode?: string;
    removePasscode?: boolean;
  }) => Promise<void>;
  onLockNow: () => void;
}

export function AccountSheet({
  open,
  onClose,
  user,
  devices,
  syncState,
  lastSyncedAt,
  themePref,
  onUpdateTheme,
  onRegister,
  onLogin,
  onLogout,
  onRevokeDevice,
  onUpdatePreferences,
  onLockNow,
}: AccountSheetProps) {
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [seedStarterEntries, setSeedStarterEntries] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [authProvider, setAuthProvider] = useState<"local" | "firebase" | "supabase">("local");

  // Passcode form
  const [pinMode, setPinMode] = useState<"idle" | "set" | "disable">("idle");
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [savingPin, setSavingPin] = useState(false);

  // Sync Server URL (needed when installed as native APK / IPA)
  const [serverUrl, setServerUrl] = useState(() => getApiBaseUrl());
  const [testingServer, setTestingServer] = useState(false);
  const [serverStatus, setServerStatus] = useState<string | null>(null);
  const isNative = isNativeAppRuntime();

  const handleSaveServerUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = setApiBaseUrl(serverUrl);
    setServerUrl(cleaned);
    setTestingServer(true);
    setServerStatus(null);
    try {
      await apiTestServerHealth(cleaned);
      setServerStatus("Connected to sync server.");
      toast.success("Sync server connected");
    } catch {
      setServerStatus("Unable to reach that server URL. Check the IP/domain and port.");
    } finally {
      setTestingServer(false);
    }
  };

  const handleExportLocal = async () => {
    const scope = user ? user.id : "guest";
    try {
      const blob = await exportLocalJournal(scope);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `journal-local-${scope}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast("Exporting on-device copy…");
    } catch {
      toast("Export failed");
    }
  };

  const handleGoPro = async () => {
    try {
      await startProCheckout();
      toast("Checkout started.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Checkout failed.");
    }
  };

  const signInWithExternalIdentity = async (
    identity: { email: string; displayName: string; externalId: string },
    mode: "register" | "login",
  ) => {
    const domain = authProvider === "firebase" ? "firebase.journal.app" : "supabase.journal.app";
    const externalEmail = `${identity.externalId}@${domain}`;
    if (mode === "register") {
      await onRegister({
        email: externalEmail,
        password: "external-provider",
        displayName: identity.displayName || externalEmail.split("@")[0],
        seedStarterEntries,
      });
    } else {
      await onLogin({ email: externalEmail, password: "external-provider" });
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setAuthError("Enter a valid email address so your account can sync across devices.");
      return;
    }
    if (password.length < 6) {
      setAuthError("Use a password with at least 6 characters.");
      return;
    }

    setSubmitting(true);
    try {
      if (authProvider === "firebase") {
        let identity;
        if (authMode === "register") {
          identity = await signUpWithFirebase(email.trim(), password, displayName.trim() || undefined);
        } else {
          identity = await signInWithFirebase(email.trim(), password);
        }
        await signInWithExternalIdentity(identity, authMode);
      } else if (authProvider === "supabase") {
        let identity;
        if (authMode === "register") {
          identity = await signUpWithSupabase(email.trim(), password, displayName.trim() || undefined);
        } else {
          identity = await signInWithSupabase(email.trim(), password);
        }
        await signInWithExternalIdentity(identity, authMode);
      } else if (authMode === "register") {
        await onRegister({
          email: email.trim(),
          password,
          displayName: displayName.trim() || email.split("@")[0],
          seedStarterEntries,
        });
      } else {
        await onLogin({ email: email.trim(), password });
      }
      setPassword("");
      setAuthError(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Unable to sign in. Check your details and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);

    if (pinMode === "set") {
      if (!/^\d{4}$/.test(newPin)) {
        setPinError("Enter a 4-digit numeric passcode.");
        return;
      }
      if (user?.hasPasscode && !/^\d{4}$/.test(currentPin)) {
        setPinError("Enter your current 4-digit passcode first.");
        return;
      }
      setSavingPin(true);
      try {
        await onUpdatePreferences({
          passcode: newPin,
          currentPasscode: user?.hasPasscode ? currentPin : undefined,
        });
        setPinMode("idle");
        setNewPin("");
        setCurrentPin("");
      } catch (err) {
        setPinError(err instanceof Error ? err.message : "Could not save passcode.");
      } finally {
        setSavingPin(false);
      }
    } else if (pinMode === "disable") {
      if (!/^\d{4}$/.test(currentPin)) {
        setPinError("Enter your current 4-digit passcode to turn off privacy lock.");
        return;
      }
      setSavingPin(true);
      try {
        await onUpdatePreferences({ removePasscode: true, currentPasscode: currentPin });
        setPinMode("idle");
        setCurrentPin("");
      } catch (err) {
        setPinError(err instanceof Error ? err.message : "Incorrect passcode.");
      } finally {
        setSavingPin(false);
      }
    }
  };

  // MySpace-style profile state
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileBio, setProfileBio] = useState(user?.bio || "");
  const [profileBanner, setProfileBanner] = useState(user?.bannerUrl || "");
  const [profileAvatar, setProfileAvatar] = useState(user?.avatarUrl || "");
  const [profileColor, setProfileColor] = useState(user?.profileColor || "#2f6bff");
  const [profileSong, setProfileSong] = useState(user?.profileSongUrl || "");
  const [savedLinks, setSavedLinks] = useState<SavedLink[]>([]);

  const handleProfileUpdate = async () => {
    try {
      await apiUpdateProfile({
        bio: profileBio.trim() || null,
        avatarUrl: profileAvatar.trim() || null,
        bannerUrl: profileBanner.trim() || null,
        profileColor,
        profileSongUrl: profileSong.trim() || null,
      });
      setEditingProfile(false);
      toast("Profile updated.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Profile update failed.");
    }
  };

  const themeOptions: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
    { value: "system", label: "Auto", icon: Monitor },
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
  ];

  return (
    <Drawer.Root open={open} onOpenChange={(next) => !next && onClose()} swipeDirection="down" modal>
      <Drawer.Portal>
        <Drawer.Backdrop className="drawer-backdrop" />
        <Drawer.Viewport className="drawer-viewport">
          <Drawer.Popup className="drawer-popup" aria-label="Account, Sync, and Privacy Settings">
            <div className="flex justify-center pt-2.5 pb-1 md:hidden">
              <span
                aria-hidden="true"
                className="h-1 w-10 rounded-full"
                style={{ backgroundColor: "var(--border-control)" }}
              />
            </div>

            <header
              className="flex items-center justify-between border-b px-5 py-3.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div>
                <Drawer.Title className="text-[19px] font-semibold tracking-[-0.015em]">
                  Account & Privacy
                </Drawer.Title>
                <Drawer.Description className="text-[13px]" style={{ color: "var(--text-secondary)" }}>
                  Database sync across devices, appearance, and passcode lock
                </Drawer.Description>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close settings"
                className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
                style={{ color: "var(--text-secondary)" }}
              >
                <X size={20} strokeWidth={2} absoluteStrokeWidth />
              </button>
            </header>

            <div className="drawer-scroll flex-1 space-y-5 px-5 py-5 safe-bottom" data-base-ui-swipe-ignore="">
              {/* Sync Server URL (prominent inside native APK/IPA or editable anytime) */}
              <section
                className="space-y-2.5 rounded-[22px] p-4"
                style={{
                  backgroundColor: "var(--bg-surface-secondary)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold">Sync Server Address</h3>
                  {isNative && !serverUrl && (
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
                      style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger-text)" }}
                    >
                      Required on mobile app
                    </span>
                  )}
                </div>
                <p className="text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                  {isNative
                    ? "Enter the URL of your Journal sync server (for example http://192.168.1.50:3001 or your HTTPS domain)."
                    : "Leave blank to sync with this same server, or enter a custom Journal server URL."}
                </p>
                <form onSubmit={handleSaveServerUrl} className="flex flex-wrap gap-2">
                  <input
                    type="url"
                    aria-label="Sync server URL"
                    value={serverUrl}
                    onChange={(e) => setServerUrl(e.target.value)}
                    placeholder="http://192.168.1.50:3001"
                    className="min-w-[180px] flex-1 rounded-xl border px-3 py-2 text-[16px]"
                    style={{
                      borderColor: "var(--border-control)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <button
                    type="submit"
                    disabled={testingServer}
                    className="pressable rounded-full px-4 py-2 text-[13.5px] font-semibold"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent-soft-text)",
                    }}
                  >
                    {testingServer ? "Checking…" : "Save & Test"}
                  </button>
                </form>
                {serverStatus && (
                  <p
                    className="text-[12.5px] font-medium"
                    style={{
                      color: serverStatus.startsWith("Connected") ? "var(--success-text)" : "var(--danger-text)",
                    }}
                  >
                    {serverStatus}
                  </p>
                )}
              </section>

              {/* Account Sign In / Profile */}
              {!user ? (
                <section
                  className="rounded-[22px] p-4 sm:p-5"
                  style={{
                    backgroundColor: "var(--bg-surface-secondary)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div className="mb-4 flex gap-1 rounded-full p-1" style={{ backgroundColor: "var(--bg-surface)" }}>
                    {(
                      [
                        ["local", "Email & Password"],
                        ["firebase", "Firebase"],
                        ["supabase", "Supabase"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setAuthProvider(value)}
                        className="flex-1 rounded-full py-2 text-[13px] font-semibold transition-colors"
                        style={{
                          backgroundColor: authProvider === value ? "var(--accent-solid)" : "transparent",
                          color: authProvider === value ? "var(--accent-on-solid)" : "var(--text-secondary)",
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="mb-4 flex rounded-full p-1" style={{ backgroundColor: "var(--bg-surface)" }}>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode("register");
                        setAuthError(null);
                      }}
                      className="flex-1 rounded-full py-2 text-[14px] font-semibold transition-colors"
                      style={{
                        backgroundColor: authMode === "register" ? "var(--accent-solid)" : "transparent",
                        color: authMode === "register" ? "var(--accent-on-solid)" : "var(--text-secondary)",
                      }}
                    >
                      Create Account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode("login");
                        setAuthError(null);
                      }}
                      className="flex-1 rounded-full py-2 text-[14px] font-semibold transition-colors"
                      style={{
                        backgroundColor: authMode === "login" ? "var(--accent-solid)" : "transparent",
                        color: authMode === "login" ? "var(--accent-on-solid)" : "var(--text-secondary)",
                      }}
                    >
                      Sign In
                    </button>
                  </div>

                  <p className="mb-4 text-[13.5px]" style={{ color: "var(--text-secondary)" }}>
                    {authMode === "register"
                      ? "Create an account to save entries in the SQLite database and sync live across your phone and desktop."
                      : "Sign in with the same email on any device to keep your entries, photos, voice memos, and streaks in sync."}
                  </p>

                  <form onSubmit={handleAuthSubmit} className="space-y-3" noValidate>
                    {authMode === "register" && (
                      <div>
                        <label htmlFor="auth-name" className="mb-1 block text-[13px] font-semibold">
                          First name or nickname
                        </label>
                        <input
                          id="auth-name"
                          type="text"
                          autoComplete="given-name"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Maya"
                          className="w-full rounded-xl border px-3.5 py-2.5"
                          style={{
                            borderColor: "var(--border-control)",
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--text-primary)",
                          }}
                        />
                      </div>
                    )}

                    <div>
                      <label htmlFor="auth-email" className="mb-1 block text-[13px] font-semibold">
                        Email
                      </label>
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        required
                        aria-invalid={Boolean(authError)}
                        aria-describedby={authError ? "auth-error-msg" : undefined}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border px-3.5 py-2.5"
                        style={{
                          borderColor: "var(--border-control)",
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>

                    <div>
                      <label htmlFor="auth-password" className="mb-1 block text-[13px] font-semibold">
                        Password
                      </label>
                      <input
                        id="auth-password"
                        type="password"
                        autoComplete={authMode === "register" ? "new-password" : "current-password"}
                        required
                        aria-invalid={Boolean(authError)}
                        aria-describedby={authError ? "auth-error-msg" : undefined}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full rounded-xl border px-3.5 py-2.5"
                        style={{
                          borderColor: "var(--border-control)",
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>

                    {authMode === "register" && (
                      <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-[13.5px]">
                        <input
                          type="checkbox"
                          checked={seedStarterEntries}
                          onChange={(e) => setSeedStarterEntries(e.target.checked)}
                          className="h-4 w-4 accent-[var(--accent-solid)]"
                        />
                        <span style={{ color: "var(--text-secondary)" }}>
                          Include 2 sample reflection entries so I can explore the layout
                        </span>
                      </label>
                    )}

                    {authError && (
                      <p
                        id="auth-error-msg"
                        role="alert"
                        className="rounded-xl px-3 py-2 text-[13px] font-medium"
                        style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger-text)" }}
                      >
                        {authError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="pressable hover-accent mt-2 w-full rounded-full py-3 text-[15px] font-semibold disabled:opacity-60"
                      style={{
                        backgroundColor: "var(--accent-solid)",
                        color: "var(--accent-on-solid)",
                      }}
                    >
                      {submitting
                        ? authMode === "register"
                          ? "Creating account…"
                          : "Signing in…"
                        : authMode === "register"
                          ? "Create Synced Account"
                          : "Sign In & Sync"}
                    </button>
                  </form>
                </section>
              ) : (
                <>
                  {/* Signed-in Profile & Sync status */}
                  <section
                    className="space-y-3.5 rounded-[22px] p-4"
                    style={{
                      backgroundColor: "var(--bg-surface-secondary)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-12 w-12 items-center justify-center rounded-full text-[18px] font-bold"
                          style={{
                            backgroundColor: "var(--accent-solid)",
                            color: "var(--accent-on-solid)",
                          }}
                        >
                          {user.displayName.slice(0, 1).toUpperCase()}
                        </div>
                        <div>
                          <div className="text-[16px] font-semibold">{user.displayName}</div>
                          <div className="text-[13px]" style={{ color: "var(--text-secondary)" }}>
                            {user.email}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 text-[12px]">
                        <span style={{ color: "var(--text-tertiary)" }}>
                          {syncState === "syncing" ? "Auto-syncing…" : "Auto-sync on"}
                        </span>
                        {syncState === "syncing" && (
                          <RefreshCw size={12} strokeWidth={2} absoluteStrokeWidth className="animate-spin" style={{ color: "var(--accent-text)" }} aria-hidden="true" />
                        )}
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-between rounded-xl px-3 py-2 text-[13px]"
                      style={{ backgroundColor: "var(--bg-surface)" }}
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <CheckCircle2
                          size={15}
                          strokeWidth={2}
                          absoluteStrokeWidth
                          style={{ color: syncState === "error" ? "var(--danger-text)" : "var(--success-text)" }}
                        />
                        {syncState === "synced"
                          ? "Synced to database"
                          : syncState === "syncing"
                            ? "Syncing changes…"
                            : syncState === "offline"
                              ? "Offline — saved locally, will sync automatically"
                                : "Sync paused — background sync resumes automatically"}
                      </span>
                      {lastSyncedAt && (
                        <span className="tabular-nums text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                          {formatRelativeLastSeen(lastSyncedAt)}
                        </span>
                      )}
                    </div>

                    {/* Signed-in Devices */}
                    {devices.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <h3 className="text-[12.5px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                          Synced Devices ({devices.length})
                        </h3>
                        <div className="space-y-1.5">
                          {devices.map((dev) => {
                            const isPhone = /iPhone|Android/i.test(dev.deviceName);
                            const Icon = isPhone ? Smartphone : Laptop;
                            return (
                              <div
                                key={dev.id}
                                className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px]"
                                style={{ backgroundColor: "var(--bg-surface)" }}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <Icon size={15} strokeWidth={1.8} absoluteStrokeWidth />
                                  <div className="min-w-0">
                                    <div className="truncate font-medium">
                                      {dev.deviceName}{" "}
                                      {dev.isCurrent && (
                                        <span
                                          className="ms-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                                          style={{
                                            backgroundColor: "var(--accent-soft)",
                                            color: "var(--accent-soft-text)",
                                          }}
                                        >
                                          This device
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11.5px]" style={{ color: "var(--text-tertiary)" }}>
                                      Active {formatRelativeLastSeen(dev.lastSeenAt)}
                                    </div>
                                  </div>
                                </div>
                                {!dev.isCurrent && (
                                  <button
                                    type="button"
                                    onClick={() => onRevokeDevice(dev.id)}
                                    className="text-[12.5px] font-semibold"
                                    style={{ color: "var(--danger-text)" }}
                                  >
                                    Sign out
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Passcode Privacy Lock */}
                  <section
                    className="space-y-3 rounded-[22px] p-4"
                    style={{
                      backgroundColor: "var(--bg-surface-secondary)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <ShieldCheck size={18} strokeWidth={2} absoluteStrokeWidth style={{ color: "var(--accent-text)" }} />
                        <div>
                          <h3 className="text-[15px] font-semibold">Privacy Passcode Lock</h3>
                          <p className="text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                            {user.hasPasscode
                              ? "4-digit passcode protects your feelings across devices"
                              : "Require a 4-digit passcode when reopening Journal"}
                          </p>
                        </div>
                      </div>
                      {user.hasPasscode && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onLockNow();
                          }}
                          className="pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent-soft-text)",
                          }}
                        >
                          <Lock size={13} strokeWidth={2} absoluteStrokeWidth />
                          Lock Now
                        </button>
                      )}
                    </div>

                    {pinMode === "idle" ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPinMode("set");
                            setPinError(null);
                            setCurrentPin("");
                            setNewPin("");
                          }}
                          className="pressable rounded-full px-3.5 py-2 text-[13.5px] font-semibold"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--text-primary)",
                            border: "1px solid var(--border-subtle)",
                          }}
                        >
                          {user.hasPasscode ? "Change Passcode" : "Turn On Passcode"}
                        </button>
                        {user.hasPasscode && (
                          <button
                            type="button"
                            onClick={() => {
                              setPinMode("disable");
                              setPinError(null);
                              setCurrentPin("");
                            }}
                            className="pressable rounded-full px-3.5 py-2 text-[13.5px] font-semibold"
                            style={{ color: "var(--danger-text)" }}
                          >
                            Turn Off Passcode
                          </button>
                        )}
                      </div>
                    ) : (
                      <form onSubmit={handlePasscodeSubmit} className="space-y-2.5 rounded-2xl p-3" style={{ backgroundColor: "var(--bg-surface)" }}>
                        {user.hasPasscode && (
                          <div>
                            <label htmlFor="cur-pin" className="mb-1 block text-[12.5px] font-semibold">
                              Current 4-digit passcode
                            </label>
                            <input
                              id="cur-pin"
                              type="password"
                              inputMode="numeric"
                              maxLength={4}
                              value={currentPin}
                              onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ""))}
                              placeholder="••••"
                              className="w-full rounded-xl border px-3 py-2 tracking-[0.3em]"
                              style={{ borderColor: "var(--border-control)" }}
                            />
                          </div>
                        )}
                        {pinMode === "set" && (
                          <div>
                            <label htmlFor="new-pin" className="mb-1 block text-[12.5px] font-semibold">
                              New 4-digit passcode
                            </label>
                            <input
                              id="new-pin"
                              type="password"
                              inputMode="numeric"
                              maxLength={4}
                              value={newPin}
                              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                              placeholder="••••"
                              className="w-full rounded-xl border px-3 py-2 tracking-[0.3em]"
                              style={{ borderColor: "var(--border-control)" }}
                            />
                          </div>
                        )}
                        {pinError && (
                          <p role="alert" className="text-[12.5px] font-medium" style={{ color: "var(--danger-text)" }}>
                            {pinError}
                          </p>
                        )}
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={savingPin}
                            className="pressable rounded-full px-4 py-2 text-[13.5px] font-semibold"
                            style={{ backgroundColor: "var(--accent-solid)", color: "var(--accent-on-solid)" }}
                          >
                            {savingPin ? "Saving…" : pinMode === "set" ? "Save Passcode" : "Turn Off"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPinMode("idle")}
                            className="pressable rounded-full px-4 py-2 text-[13.5px] font-medium"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    {user.hasPasscode && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <label htmlFor="autolock-select" className="text-[13px] font-medium" style={{ color: "var(--text-secondary)" }}>
                          Auto-lock when leaving tab
                        </label>
                        <select
                          id="autolock-select"
                          value={user.autoLockMinutes}
                          onChange={(e) => onUpdatePreferences({ autoLockMinutes: Number(e.target.value) })}
                          className="rounded-xl border px-2.5 py-1.5 text-[14px]"
                          style={{
                            borderColor: "var(--border-control)",
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--text-primary)",
                          }}
                        >
                          <option value={0}>Immediately</option>
                          <option value={1}>After 1 minute</option>
                          <option value={5}>After 5 minutes</option>
                          <option value={15}>After 15 minutes</option>
                        </select>
                      </div>
                    )}
                  </section>

                </>
              )}

              {/* Export Backup */}
              <section
                className="space-y-2.5 rounded-[22px] p-4"
                style={{
                  backgroundColor: "var(--bg-surface-secondary)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <h3 className="text-[15px] font-semibold">Export Your Journal</h3>
                <p className="text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                  Download a personal archive of every entry at any time.
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={getExportDownloadUrl("markdown")}
                    onClick={() => toast("Downloading Markdown archive…")}
                    className="pressable inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-semibold"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <Download size={14} strokeWidth={2} absoluteStrokeWidth />
                    Markdown (.md)
                  </a>
                  <a
                    href={getExportDownloadUrl("json")}
                    onClick={() => toast("Downloading JSON archive…")}
                    className="pressable inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-semibold"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <Download size={14} strokeWidth={2} absoluteStrokeWidth />
                    JSON (.json)
                  </a>
                  <button
                    type="button"
                    onClick={handleExportLocal}
                    className="pressable inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-semibold"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <Download size={14} strokeWidth={2} absoluteStrokeWidth />
                    On-device copy (JSON)
                  </button>
                </div>
              </section>
              {/* Billing */}
              <section
                className="space-y-2.5 rounded-[22px] p-4"
                style={{
                  backgroundColor: "var(--bg-surface-secondary)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <h3 className="text-[15px] font-semibold">Go Pro</h3>
                <p className="text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                  Unlock extra entries, themes, sync capacity, and the AI Confidant to talk things through.
                </p>
                <button
                  onClick={handleGoPro}
                  className="pressable inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-semibold"
                  style={{
                    backgroundColor: "var(--accent-solid)",
                    color: "var(--accent-on-solid)",
                  }}
                >
                  Go Pro
                </button>
              </section>

              {/* MySpace Profile */}
              <section
                className="space-y-2.5 rounded-[22px] p-4"
                style={{
                  backgroundColor: "var(--bg-surface-secondary)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <h3 className="text-[15px] font-semibold">MySpace Profile</h3>
                <p className="text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                  Customize your journal profile page.
                </p>

                {editingProfile ? (
                  <div className="space-y-2.5">
                    <div>
                      <label className="mb-1 block text-[12px] font-semibold">Banner image URL</label>
                      <input
                        value={profileBanner}
                        onChange={(e) => setProfileBanner(e.target.value)}
                        placeholder="https://..."
                        className="w-full rounded-xl border px-3 py-2 text-[13px]"
                        style={{
                          borderColor: "var(--border-control)",
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-semibold">Avatar image URL</label>
                      <input
                        value={profileAvatar}
                        onChange={(e) => setProfileAvatar(e.target.value)}
                        placeholder="https://..."
                        className="w-full rounded-xl border px-3 py-2 text-[13px]"
                        style={{
                          borderColor: "var(--border-control)",
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-semibold">About me (bio)</label>
                      <textarea
                        value={profileBio}
                        onChange={(e) => setProfileBio(e.target.value)}
                        rows={3}
                        placeholder="Tell the world who you are..."
                        className="w-full rounded-xl border px-3 py-2 text-[13px]"
                        style={{
                          borderColor: "var(--border-control)",
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <label className="mb-1 block text-[12px] font-semibold">Profile color</label>
                        <input
                          type="color"
                          value={profileColor}
                          onChange={(e) => setProfileColor(e.target.value)}
                          className="w-full h-10 rounded-xl border-0 bg-transparent cursor-pointer"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="mb-1 block text-[12px] font-semibold">Profile song URL</label>
                        <input
                          value={profileSong}
                          onChange={(e) => setProfileSong(e.target.value)}
                          placeholder="https://..."
                          className="w-full rounded-xl border px-3 py-2 text-[13px]"
                          style={{
                            borderColor: "var(--border-control)",
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--text-primary)",
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleProfileUpdate}
                        disabled={editingProfile}
                        className="pressable flex-1 rounded-full py-2 text-[13px] font-semibold"
                        style={{ backgroundColor: "var(--accent-solid)", color: "var(--accent-on-solid)" }}
                      >
                        Save Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileBio(user?.bio || "");
                          setProfileBanner(user?.bannerUrl || "");
                          setProfileAvatar(user?.avatarUrl || "");
                          setProfileColor(user?.profileColor || "#2f6bff");
                          setProfileSong(user?.profileSongUrl || "");
                          setEditingProfile(false);
                        }}
                        className="pressable flex-1 rounded-full py-2 text-[13px] font-semibold"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--text-primary)",
                          border: "1px solid var(--border-subtle)",
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {user?.bannerUrl && isSafeUrl(user.bannerUrl) && (
                      <div
                        className="aspect-[16/9] rounded-xl overflow-hidden relative"
                        style={{ backgroundColor: "var(--bg-surface)" }}
                      >
                        <img
                          src={sanitizeUrl(user.bannerUrl)!}
                          alt="Profile banner"
                          className="w-full h-full object-cover"
                          style={{ display: "block" }}
                        />
                      </div>
                    )}
                    <div className="flex items-center gap-3">
                      {user?.avatarUrl && isSafeUrl(user.avatarUrl) ? (
                        <img
                          src={sanitizeUrl(user.avatarUrl)!}
                          alt="Avatar"
                          className="h-12 w-12 rounded-full object-cover border-2 border-white"
                          style={{ display: "block" }}
                        />
                      ) : (
                        <div
                          className="flex h-12 w-12 items-center justify-center rounded-full text-[18px] font-bold border-2 border-white"
                          style={{
                            backgroundColor: user?.profileColor || "var(--accent-solid)",
                            color: "var(--accent-on-solid)",
                            display: "flex",
                          }}
                        >
                          {user?.displayName.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="text-[16px] font-semibold truncate">{user?.displayName}</div>
                        {user?.bio && (
                          <p className="text-[13px] truncate" style={{ color: "var(--text-secondary)" }}>
                            {user.bio}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingProfile(true)}
                        className="pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--accent-text)",
                          border: "1px solid var(--border-subtle)",
                        }}
                      >
                        <User2 size={13} strokeWidth={2} absoluteStrokeWidth />
                        Edit
                      </button>
                    </div>
                    {user?.topConnections?.length && (
                      <div className="flex gap-1.5 overflow-x-auto pb-1">
                        {user.topConnections.map((conn, i) => (
                          <span
                            key={i}
                            className="shrink-0 rounded-full bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium whitespace-nowrap"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            #{i + 1} {conn}
                          </span>
                        ))}
                      </div>
                    )}
                    {user?.profileSongUrl && isSafeUrl(user.profileSongUrl) && (
                      <div className="flex items-center gap-2 text-[12px]">
                        <Music2 size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                        <span style={{ color: "var(--text-secondary)" }}>Profile song: </span>
                        <a
                          href={sanitizeUrl(user.profileSongUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--accent-text)] underline underline-offset-2"
                        >
                          Open song
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* MySpace Scrapbook */}
              <SavedLinksSection links={savedLinks} onLinksChange={setSavedLinks} />

              {/* Appearance (Light / Dark / Auto) */}
              <section
                className="space-y-2.5 rounded-[22px] p-4"
                style={{
                  backgroundColor: "var(--bg-surface-secondary)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <h3 className="text-[15px] font-semibold">Appearance</h3>
                <div className="grid grid-cols-3 gap-2 rounded-2xl p-1" style={{ backgroundColor: "var(--bg-surface)" }}>
                  {themeOptions.map((opt) => {
                    const Icon = opt.icon;
                    const active = themePref === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onUpdateTheme(opt.value)}
                        className="pressable flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13.5px] font-semibold"
                        style={{
                          backgroundColor: active ? "var(--accent-solid)" : "transparent",
                          color: active ? "var(--accent-on-solid)" : "var(--text-secondary)",
                        }}
                      >
                        <Icon size={15} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {user && (
                <button
                  type="button"
                  onClick={async () => {
                    await onLogout();
                    onClose();
                  }}
                  className="pressable flex w-full items-center justify-center gap-2 rounded-full py-3 text-[15px] font-semibold"
                  style={{
                    backgroundColor: "var(--danger-soft)",
                    color: "var(--danger-text)",
                  }}
                >
                  <LogOut size={17} strokeWidth={2} absoluteStrokeWidth />
                  Sign Out
                </button>
              )}
            </div>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
