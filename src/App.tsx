import { useEffect, useMemo, useState } from "react";
import { Drawer } from "@base-ui/react/drawer";
import { MotionConfig } from "motion/react";
import { Toaster } from "sonner";
import {
  BarChart3,
  Bookmark,
  Cloud,
  CloudOff,
  Flame,
  Lock,
  Music2,
  MessageCircle,
  PenLine,
  Plus,
  Search,
  Sparkles,
  UserCircle2,
  X,
} from "lucide-react";
import type { EntryFilter, JournalEntry, ReflectionPrompt } from "./types/journal";
import { REFLECTION_PROMPTS } from "./data/prompts";
import { useJournalStore } from "./hooks/useJournalStore";
import { computeInsights } from "./lib/insights";
import { formatRelativeDay, toLocalDayKey } from "./lib/date";
import { resolveTheme } from "./lib/theme";
import { isSafeUrl, sanitizeUrl } from "./lib/security";
import { EntryCard } from "./components/EntryCard";
import { EntrySheet } from "./components/EntrySheet";
import { InsightsSheet } from "./components/InsightsSheet";
import { AccountSheet } from "./components/AccountSheet";
import { ReflectionsDrawer } from "./components/ReflectionsDrawer";
import { AIConfidantSheet } from "./components/AIConfidantSheet";
import { ProSubscriptionModal } from "./components/ProSubscriptionModal";
import { PasscodeLockScreen } from "./components/PasscodeLockScreen";

const FILTERS: { value: EntryFilter; label: string }[] = [
  { value: "all", label: "All Entries" },
  { value: "bookmarked", label: "Bookmarked" },
  { value: "reflections", label: "Reflections" },
  { value: "moods", label: "State of Mind" },
  { value: "photos", label: "Photos" },
  { value: "audio", label: "Voice Notes" },
];

export function App() {
  const store = useJournalStore();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<EntryFilter>("all");
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [selectedFeeling, setSelectedFeeling] = useState<string | null>(null);

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null>(null);
  const [composerPrompt, setComposerPrompt] = useState<ReflectionPrompt | null>(null);

  const [insightsOpen, setInsightsOpen] = useState(false);
  const [reflectionsOpen, setReflectionsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const resolvedTheme = resolveTheme(store.themePref);

  const attachmentsByEntry = useMemo(() => {
    const map = new Map<string, typeof store.attachments>();
    for (const att of store.attachments) {
      const list = map.get(att.entryId) || [];
      list.push(att);
      map.set(att.entryId, list);
    }
    return map;
  }, [store.attachments]);

  const insights = useMemo(
    () => computeInsights(store.entries, store.attachments),
    [store.entries, store.attachments]
  );

  // Daily gentle prompt rotation
  const dailyPrompt = useMemo(() => {
    const dayIdx = Math.floor(Date.now() / 86_400_000) % REFLECTION_PROMPTS.length;
    return REFLECTION_PROMPTS[dayIdx];
  }, []);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.entries.filter((entry) => {
      const entryAtts = attachmentsByEntry.get(entry.id) || [];

      if (filter === "bookmarked" && !entry.isBookmarked) return false;
      if (filter === "reflections" && !entry.promptText) return false;
      if (filter === "moods" && entry.moodValence === null) return false;
      if (filter === "photos" && !entryAtts.some((a) => a.kind === "photo")) return false;
      if (filter === "audio" && !entryAtts.some((a) => a.kind === "audio")) return false;

      if (selectedDayKey && toLocalDayKey(entry.entryDate) !== selectedDayKey) return false;
      if (selectedFeeling && !entry.feelings.includes(selectedFeeling)) return false;

      if (q) {
        const haystack = [
          entry.title,
          entry.body,
          entry.promptText || "",
          entry.locationLabel,
          ...entry.feelings,
          ...entry.contexts,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [store.entries, attachmentsByEntry, filter, selectedDayKey, selectedFeeling, search]);

  const groupedSections = useMemo(() => {
    const groups: { label: string; items: JournalEntry[] }[] = [];
    for (const entry of filteredEntries) {
      const label = formatRelativeDay(entry.entryDate);
      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.items.push(entry);
      } else {
        groups.push({ label, items: [entry] });
      }
    }
    return groups;
  }, [filteredEntries]);

  const openNewEntry = (prompt: ReflectionPrompt | null = null) => {
    setEditingEntry(null);
    setComposerPrompt(prompt);
    setComposerOpen(true);
  };

  const openExistingEntry = (entry: JournalEntry) => {
    setEditingEntry(entry);
    setComposerPrompt(null);
    setComposerOpen(true);
  };

  const hasActiveFilters = Boolean(search.trim() || filter !== "all" || selectedDayKey || selectedFeeling);

  const clearAllFilters = () => {
    setSearch("");
    setFilter("all");
    setSelectedDayKey(null);
    setSelectedFeeling(null);
  };

  // Keyboard shortcut 'n' to start a new entry when not typing in inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (store.isLocked || composerOpen || insightsOpen || accountOpen || reflectionsOpen || aiOpen) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (e.key === "n" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        openNewEntry(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    }, [store.isLocked, composerOpen, insightsOpen, accountOpen, reflectionsOpen, aiOpen]);

  return (
    <MotionConfig reducedMotion="user">
      <Toaster
        theme={resolvedTheme}
        position="top-center"
        toastOptions={{
          style: {
            borderRadius: "16px",
            background: "var(--bg-surface)",
            color: "var(--text-primary)",
            border: "1px solid var(--border-subtle)",
            boxShadow: "var(--shadow-floating)",
          },
        }}
      />

      {store.isLocked && (
        <PasscodeLockScreen
          displayName={store.user?.displayName}
          onVerify={store.unlockWithPasscode}
          onSignOut={store.logoutAccount}
        />
      )}

      <Drawer.Provider>
        <Drawer.Indent className="drawer-indent">
          <a href="#main" className="skip-link">
            Skip to journal
          </a>

          {/* Sticky Translucent iOS Header */}
          <header
            className="glass-chrome safe-top sticky top-0 z-30 border-b"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
              <div className="flex items-center gap-2">
                {store.user ? (
                  <button
                    type="button"
                    onClick={() => setAccountOpen(true)}
                    className="pressable hover-surface inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      color:
                        store.syncState === "offline" || store.syncState === "error"
                          ? "var(--text-secondary)"
                          : "var(--accent-text)",
                      boxShadow: "var(--shadow-border)",
                    }}
                  >
                    {store.syncState === "offline" ? (
                      <CloudOff size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                    ) : (
                      <Cloud size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                    )}
                    <span>
                      {store.syncState === "syncing"
                        ? "Syncing…"
                        : store.syncState === "offline"
                          ? "Offline"
                          : "Synced"}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAccountOpen(true)}
                    className="pressable hover-surface inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent-soft-text)",
                    }}
                  >
                    <Cloud size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                    <span>Sign in to sync</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1">
                {store.user?.hasPasscode && (
                  <button
                    type="button"
                    onClick={() => store.setIsLocked(true)}
                    aria-label="Lock journal"
                    className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <Lock size={18} strokeWidth={1.9} absoluteStrokeWidth />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setReflectionsOpen(true)}
                  aria-label="Open reflection prompts"
                  className="pressable hover-surface hidden h-10 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-semibold sm:inline-flex"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Sparkles size={16} strokeWidth={1.9} absoluteStrokeWidth style={{ color: "var(--accent-text)" }} />
                  Reflections
                </button>

                <button
                  type="button"
                  onClick={() => setInsightsOpen(true)}
                  aria-label="Open insights and streaks"
                  className="pressable hover-surface flex h-10 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-semibold"
                  style={{ color: "var(--text-primary)" }}
                >
                  <BarChart3 size={17} strokeWidth={1.9} absoluteStrokeWidth style={{ color: "var(--accent-text)" }} />
                  <span className="hidden sm:inline">Insights</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!store.user?.isPro) {
                      setProModalOpen(true);
                      return;
                    }
                    setAiOpen(true);
                  }}
                  aria-label="Open AI confidant to talk"
                  className="pressable hover-surface flex h-10 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-semibold"
                  style={{ color: "var(--text-primary)" }}
                >
                  <MessageCircle size={16} strokeWidth={1.9} absoluteStrokeWidth style={{ color: "var(--accent-text)" }} />
                  <span className="hidden sm:inline">Confidant</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAccountOpen(true)}
                  aria-label="Account and privacy settings"
                  className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
                  style={{ color: "var(--text-primary)" }}
                >
                  {store.user ? (
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-full text-[12.5px] font-bold"
                      style={{
                        backgroundColor: "var(--accent-solid)",
                        color: "var(--accent-on-solid)",
                      }}
                    >
                      {store.user.displayName.slice(0, 1).toUpperCase()}
                    </span>
                  ) : (
                    <UserCircle2 size={21} strokeWidth={1.8} absoluteStrokeWidth />
                  )}
                </button>
              </div>
            </div>
          </header>

          {store.user && (
            <section
              className="relative aspect-[16/9] overflow-hidden rounded-[24px] border border-[var(--border-subtle)] shadow-[var(--shadow-floating)] mb-5"
              style={{ backgroundColor: "var(--bg-surface-secondary)" }}
            >
              {store.user.bannerUrl && isSafeUrl(store.user.bannerUrl) && (
                <img
                  src={sanitizeUrl(store.user.bannerUrl)!}
                  alt="Profile banner"
                  className="w-full h-full object-cover"
                  style={{ display: "block" }}
                />
              )}
              <div className="absolute inset-0 flex items-end p-5">
                <div className="flex items-center gap-3">
                  {store.user.avatarUrl && isSafeUrl(store.user.avatarUrl) ? (
                    <img
                      src={sanitizeUrl(store.user.avatarUrl)!}
                      alt="Avatar"
                      className="h-14 w-14 rounded-full object-cover border-3 border-white"
                      style={{ display: "block" }}
                    />
                  ) : (
                    <div
                      className="flex h-14 w-14 items-center justify-center rounded-full text-[24px] font-bold border-3 border-white"
                      style={{
                        backgroundColor: store.user.profileColor || "var(--accent-solid)",
                        color: "var(--accent-on-solid)",
                        display: "flex",
                      }}
                    >
                      {store.user.displayName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <h1 className="text-[20px] font-bold tracking-tight leading-none">{store.user.displayName}</h1>
                    {store.user.bio && (
                      <p className="text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>
                        {store.user.bio}
                      </p>
                    )}
                  </div>
                  {store.user.profileSongUrl && isSafeUrl(store.user.profileSongUrl) && (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <Music2 size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                      <a
                        href={sanitizeUrl(store.user.profileSongUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--accent-text)] underline underline-offset-2"
                      >
                        Profile song
                      </a>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Main Workspace */}
          <main id="main" tabIndex={-1} className="mx-auto max-w-3xl px-4 pb-32 pt-5 sm:px-6 sm:pt-7">
            {/* Large Title & Quick Compose CTA on desktop */}
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="display-title text-[34px] font-bold sm:text-[38px]">Journal</h1>
                <p className="mt-1 text-[14.5px]" style={{ color: "var(--text-secondary)" }}>
                  {store.user
                    ? `Private space for ${store.user.displayName}`
                    : "A calm place for your feelings, thoughts, and voice notes"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => openNewEntry(null)}
                className="pressable hover-accent hidden items-center gap-2 rounded-full py-2.5 ps-4 pe-4.5 text-[14.5px] font-semibold sm:inline-flex"
                style={{
                  backgroundColor: "var(--accent-solid)",
                  color: "var(--accent-on-solid)",
                }}
              >
                <Plus size={18} strokeWidth={2.4} absoluteStrokeWidth aria-hidden="true" />
                New Entry
              </button>
            </div>

            {/* iOS Journal Streaks & Insights Pill Strip */}
            <button
              type="button"
              onClick={() => setInsightsOpen(true)}
              aria-label="View detailed streaks and insights"
              className="journal-card hover-card pressable mb-5 flex w-full flex-wrap items-center justify-between gap-3 rounded-[22px] p-4 text-start"
            >
              <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-2xl"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent-text)",
                    }}
                  >
                    <Flame size={19} strokeWidth={2.1} absoluteStrokeWidth aria-hidden="true" />
                  </div>
                  <div>
                    <div className="tabular-nums text-[17px] font-bold leading-tight">
                      {insights.currentStreak} {insights.currentStreak === 1 ? "day" : "days"}
                    </div>
                    <div className="text-[12px]" style={{ color: "var(--text-secondary)" }}>
                      Current streak
                    </div>
                  </div>
                </div>

                <div>
                  <div className="tabular-nums text-[17px] font-bold leading-tight">
                    {insights.totalEntries}
                  </div>
                  <div className="text-[12px]" style={{ color: "var(--text-secondary)" }}>
                    {insights.totalEntries === 1 ? "Entry" : "Entries"}
                  </div>
                </div>

                <div>
                  <div className="tabular-nums text-[17px] font-bold leading-tight">
                    {new Intl.NumberFormat(navigator.language).format(insights.totalWords)}
                  </div>
                  <div className="text-[12px]" style={{ color: "var(--text-secondary)" }}>
                    Words
                  </div>
                </div>
              </div>

              {/* 7-day check-in dots */}
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {insights.last7Days.map((day) => (
                  <div key={day.dayKey} className="flex flex-col items-center gap-1">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{
                        backgroundColor: day.hasEntry ? "var(--accent-solid)" : "var(--bg-surface-secondary)",
                        outline: day.isToday ? "1.5px solid var(--accent-text)" : "none",
                        outlineOffset: "1px",
                      }}
                    />
                    <span className="text-[10.5px] font-medium" style={{ color: "var(--text-tertiary)" }}>
                      {day.label}
                    </span>
                  </div>
                ))}
              </div>
            </button>

            {/* Daily Gentle Prompt Invitation (when feed is calm or on top) */}
            {!hasActiveFilters && (
              <div
                className="mb-5 flex flex-col justify-between gap-3 rounded-[22px] p-4 sm:flex-row sm:items-center"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent-soft-text)",
                }}
              >
                <div className="min-w-0">
                  <div className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold">
                    <Sparkles size={13} strokeWidth={2.1} absoluteStrokeWidth aria-hidden="true" />
                    Today’s Reflection
                  </div>
                  <p className="font-journal-serif text-[16px] font-medium leading-snug">
                    {dailyPrompt.text}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openNewEntry(dailyPrompt)}
                    className="pressable hover-accent rounded-full px-4 py-2 text-[13.5px] font-semibold"
                    style={{
                      backgroundColor: "var(--accent-solid)",
                      color: "var(--accent-on-solid)",
                    }}
                  >
                    Reflect
                  </button>
                  <button
                    type="button"
                    onClick={() => setReflectionsOpen(true)}
                    className="pressable rounded-full px-3 py-2 text-[13.5px] font-semibold"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--accent-text)",
                    }}
                  >
                    More
                  </button>
                </div>
              </div>
            )}

            {/* Account sync nudge when browsing offline/guest */}
            {store.authReady && !store.user && (
              <div
                className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-4 py-3"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <p className="text-[13.5px]" style={{ color: "var(--text-secondary)" }}>
                  Entries currently save only in this browser. Sign in or create an account to sync across your devices.
                </p>
                <button
                  type="button"
                  onClick={() => setAccountOpen(true)}
                  className="pressable rounded-full px-3.5 py-1.5 text-[13px] font-semibold"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent-soft-text)",
                  }}
                >
                  Create Account / Sign In
                </button>
              </div>
            )}

            {/* Search & Filter Controls */}
            <div className="mb-6 space-y-3">
              <div
                className="flex items-center gap-2 rounded-2xl px-3.5 py-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  boxShadow: "var(--shadow-border)",
                }}
              >
                <Search size={17} strokeWidth={1.9} absoluteStrokeWidth style={{ color: "var(--text-tertiary)" }} aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search feelings, thoughts, places…"
                  aria-label="Search journal entries"
                  className="w-full bg-transparent text-[15.5px] focus:outline-none"
                  style={{ color: "var(--text-primary)" }}
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Clear search"
                    className="pressable flex h-7 w-7 items-center justify-center rounded-full"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <X size={15} strokeWidth={2} absoluteStrokeWidth />
                  </button>
                )}
              </div>

              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
                {FILTERS.map((f) => {
                  const active = filter === f.value;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(f.value)}
                      className="pressable inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold"
                      style={{
                        backgroundColor: active ? "var(--accent-solid)" : "var(--bg-surface)",
                        color: active ? "var(--accent-on-solid)" : "var(--text-secondary)",
                        boxShadow: active ? "none" : "var(--shadow-border)",
                      }}
                    >
                      {f.value === "bookmarked" && (
                        <Bookmark size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                      )}
                      {f.label}
                    </button>
                  );
                })}
              </div>

              {(selectedDayKey || selectedFeeling) && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {selectedDayKey && (
                    <button
                      type="button"
                      onClick={() => setSelectedDayKey(null)}
                      className="pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-semibold"
                      style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-soft-text)" }}
                    >
                      Date: {selectedDayKey}
                      <X size={13} strokeWidth={2.2} absoluteStrokeWidth />
                    </button>
                  )}
                  {selectedFeeling && (
                    <button
                      type="button"
                      onClick={() => setSelectedFeeling(null)}
                      className="pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-semibold"
                      style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-soft-text)" }}
                    >
                      Feeling: {selectedFeeling}
                      <X size={13} strokeWidth={2.2} absoluteStrokeWidth />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Feed or Empty States */}
            {groupedSections.length === 0 ? (
              <section
                className="journal-card rounded-[24px] p-8 text-center"
                aria-live="polite"
              >
                {hasActiveFilters ? (
                  <>
                    <h2 className="text-[19px] font-semibold">
                      {search.trim()
                        ? `No entries match “${search.trim()}”`
                        : "No entries match these filters"}
                    </h2>
                    <p className="mx-auto mt-1.5 max-w-md text-[14.5px]" style={{ color: "var(--text-secondary)" }}>
                      Try another feeling word, switch categories, or clear your filters to view your whole timeline.
                    </p>
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="pressable hover-accent mt-5 rounded-full px-5 py-2.5 text-[14px] font-semibold"
                      style={{
                        backgroundColor: "var(--accent-solid)",
                        color: "var(--accent-on-solid)",
                      }}
                    >
                      Clear filters
                    </button>
                  </>
                ) : (
                  <>
                    <div
                      className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
                      style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}
                    >
                      <PenLine size={24} strokeWidth={1.9} absoluteStrokeWidth aria-hidden="true" />
                    </div>
                    <h2 className="text-[20px] font-semibold">Your quiet space to unpack today</h2>
                    <p className="mx-auto mt-2 max-w-md text-[14.5px]" style={{ color: "var(--text-secondary)" }}>
                      Write out what’s on your mind, record a voice memo, or check in with your State of Mind—even a few honest lines count.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => openNewEntry(null)}
                        className="pressable hover-accent rounded-full px-5 py-2.5 text-[14.5px] font-semibold"
                        style={{
                          backgroundColor: "var(--accent-solid)",
                          color: "var(--accent-on-solid)",
                        }}
                      >
                        Write First Entry
                      </button>
                      <button
                        type="button"
                        onClick={() => openNewEntry(dailyPrompt)}
                        className="pressable rounded-full px-4 py-2.5 text-[14.5px] font-semibold"
                        style={{
                          backgroundColor: "var(--bg-surface-secondary)",
                          color: "var(--text-primary)",
                        }}
                      >
                        Start with Today’s Prompt
                      </button>
                    </div>
                  </>
                )}
              </section>
            ) : (
              <div className="space-y-8">
                {groupedSections.map((group) => (
                  <section key={group.label} aria-label={group.label}>
                    <h2
                      className="mb-3 px-1 text-[14px] font-semibold tracking-[0.01em]"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {group.label}
                    </h2>
                    <div className="space-y-3.5">
                      {group.items.map((entry) => (
                        <EntryCard
                          key={entry.id}
                          entry={entry}
                          attachments={attachmentsByEntry.get(entry.id) || []}
                          onOpen={openExistingEntry}
                          onToggleBookmark={store.toggleBookmark}
                          onDelete={store.deleteEntry}
                          onSelectFeeling={(feeling) =>
                            setSelectedFeeling((curr) => (curr === feeling ? null : feeling))
                          }
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </main>

          {/* Floating iOS Bottom Dock / Compose Capsule (mobile thumb reach) */}
          <div
            className="safe-bottom pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-4 sm:hidden"
          >
            <div className="glass-capsule pointer-events-auto flex items-center gap-1 rounded-full p-1.5">
              <button
                type="button"
                onClick={() => setReflectionsOpen(true)}
                aria-label="Reflection prompts"
                className="pressable hover-surface flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13.5px] font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                <Sparkles size={16} strokeWidth={2} absoluteStrokeWidth style={{ color: "var(--accent-text)" }} />
                Prompts
              </button>

              <button
                type="button"
                onClick={() => openNewEntry(null)}
                aria-label="Write new journal entry"
                className="pressable hover-accent flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-4.5 text-[14.5px] font-semibold"
                style={{
                  backgroundColor: "var(--accent-solid)",
                  color: "var(--accent-on-solid)",
                }}
              >
                <Plus size={19} strokeWidth={2.5} absoluteStrokeWidth aria-hidden="true" />
                <span>New Entry</span>
              </button>

              <button
                type="button"
                onClick={() => setInsightsOpen(true)}
                aria-label="Streaks and insights"
                className="pressable hover-surface flex h-11 items-center gap-1 whitespace-nowrap rounded-full px-3 text-[13.5px] font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                <Flame size={16} strokeWidth={2} absoluteStrokeWidth style={{ color: "var(--accent-text)" }} />
                <span className="tabular-nums">{insights.currentStreak}d</span>
              </button>
            </div>
          </div>
        </Drawer.Indent>

        {/* Modals / Drawers */}
        <EntrySheet
          open={composerOpen}
          entry={editingEntry}
          initialPrompt={composerPrompt}
          existingAttachments={editingEntry ? attachmentsByEntry.get(editingEntry.id) || [] : []}
          onClose={() => setComposerOpen(false)}
          onSave={async (draft, newAtts, removedIds) => {
            await store.saveEntry(draft, newAtts, removedIds);
          }}
          onDelete={store.deleteEntry}
        />

        <InsightsSheet
          open={insightsOpen}
          onClose={() => setInsightsOpen(false)}
          insights={insights}
          selectedDayKey={selectedDayKey}
          onSelectDay={setSelectedDayKey}
          onSelectFeeling={(feeling) => setSelectedFeeling(feeling)}
        />

        <ReflectionsDrawer
          open={reflectionsOpen}
          onClose={() => setReflectionsOpen(false)}
          onStartFromPrompt={(prompt) => openNewEntry(prompt)}
        />

        <AccountSheet
          open={accountOpen}
          onClose={() => setAccountOpen(false)}
          user={store.user}
          devices={store.devices}
          syncState={store.syncState}
          lastSyncedAt={store.lastSyncedAt}
          themePref={store.themePref}
          onUpdateTheme={store.updateTheme}
          onRegister={store.registerAccount}
          onLogin={store.loginAccount}
          onLogout={store.logoutAccount}
          onRevokeDevice={store.revokeDevice}
          onUpdatePreferences={store.updateAccountPreferences}
          onLockNow={() => store.setIsLocked(true)}
          onUpgrade={() => setProModalOpen(true)}
        />

        <AIConfidantSheet
          open={aiOpen}
          onClose={() => setAiOpen(false)}
        />

        <ProSubscriptionModal
          open={proModalOpen}
          onClose={() => setProModalOpen(false)}
        />
      </Drawer.Provider>
    </MotionConfig>
  );
}

export default App;
