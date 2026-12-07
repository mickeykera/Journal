import type { JournalAttachment, JournalEntry } from "../types/journal";
import { getValenceMeta, type ValenceLevel } from "../data/feelings";
import { toLocalDayKey } from "./date";

export interface JournalInsights {
  totalEntries: number;
  totalWords: number;
  reflectionCount: number;
  moodCount: number;
  photoCount: number;
  audioCount: number;
  currentStreak: number;
  longestStreak: number;
  daysJournaled: number;
  last7Days: {
    dayKey: string;
    label: string;
    fullLabel: string;
    hasEntry: boolean;
    isToday: boolean;
    count: number;
  }[];
  averageValence: number | null;
  valenceDistribution: {
    level: ValenceLevel;
    label: string;
    shortLabel: string;
    count: number;
    fgVar: string;
    bgVar: string;
    petalVar: string;
  }[];
  topFeelings: { label: string; count: number }[];
  topContexts: { label: string; count: number }[];
  dayEntryCounts: Map<string, number>;
}

export function computeInsights(
  entries: JournalEntry[],
  attachments: JournalAttachment[],
  locale = navigator.language
): JournalInsights {
  const activeEntries = entries.filter((e) => !e.deletedAt);
  const activeEntryIds = new Set(activeEntries.map((e) => e.id));
  const activeAttachments = attachments.filter((a) => !a.deletedAt && activeEntryIds.has(a.entryId));

  const dayEntryCounts = new Map<string, number>();
  let totalWords = 0;
  let reflectionCount = 0;
  let moodCount = 0;
  let valenceSum = 0;

  const feelingCounts = new Map<string, number>();
  const contextCounts = new Map<string, number>();
  const levelCounts: Record<ValenceLevel, number> = {
    "very-unpleasant": 0,
    unpleasant: 0,
    neutral: 0,
    pleasant: 0,
    "very-pleasant": 0,
  };

  for (const entry of activeEntries) {
    const key = toLocalDayKey(entry.entryDate);
    dayEntryCounts.set(key, (dayEntryCounts.get(key) || 0) + 1);
    totalWords += entry.wordCount || 0;
    if (entry.promptText) reflectionCount += 1;
    if (entry.moodValence !== null && entry.moodValence !== undefined) {
      moodCount += 1;
      valenceSum += entry.moodValence;
      const meta = getValenceMeta(entry.moodValence);
      levelCounts[meta.level] += 1;
    }
    for (const f of entry.feelings) {
      feelingCounts.set(f, (feelingCounts.get(f) || 0) + 1);
    }
    for (const c of entry.contexts) {
      contextCounts.set(c, (contextCounts.get(c) || 0) + 1);
    }
  }

  // Compute streaks from local day keys
  const sortedDays = Array.from(dayEntryCounts.keys()).sort();
  let longestStreak = 0;
  let running = 0;
  let prevDayMs: number | null = null;

  for (const dayKey of sortedDays) {
    const [y, m, d] = dayKey.split("-").map(Number);
    const ms = new Date(y, m - 1, d).getTime();
    if (prevDayMs !== null && Math.round((ms - prevDayMs) / 86_400_000) === 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    prevDayMs = ms;
  }

  // Current streak includes today or yesterday
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const todayKey = toLocalDayKey(todayMidnight);
  const yesterdayKey = toLocalDayKey(todayMidnight - 86_400_000);

  let currentStreak = 0;
  let cursorMs = dayEntryCounts.has(todayKey)
    ? todayMidnight
    : dayEntryCounts.has(yesterdayKey)
      ? todayMidnight - 86_400_000
      : null;

  while (cursorMs !== null && dayEntryCounts.has(toLocalDayKey(cursorMs))) {
    currentStreak += 1;
    cursorMs -= 86_400_000;
  }

  // Last 7 days strip
  const weekdayFmt = new Intl.DateTimeFormat(locale, { weekday: "narrow" });
  const fullDayFmt = new Intl.DateTimeFormat(locale, { weekday: "short", month: "short", day: "numeric" });
  const last7Days = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(todayMidnight - offset * 86_400_000);
    const key = toLocalDayKey(d.getTime());
    const count = dayEntryCounts.get(key) || 0;
    last7Days.push({
      dayKey: key,
      label: weekdayFmt.format(d),
      fullLabel: fullDayFmt.format(d),
      hasEntry: count > 0,
      isToday: offset === 0,
      count,
    });
  }

  const valenceLevels: { level: ValenceLevel; sample: number }[] = [
    { level: "very-unpleasant", sample: -0.8 },
    { level: "unpleasant", sample: -0.35 },
    { level: "neutral", sample: 0 },
    { level: "pleasant", sample: 0.35 },
    { level: "very-pleasant", sample: 0.8 },
  ];

  const valenceDistribution = valenceLevels.map(({ level, sample }) => {
    const meta = getValenceMeta(sample);
    return {
      level,
      label: meta.label,
      shortLabel: meta.shortLabel,
      count: levelCounts[level],
      fgVar: meta.fgVar,
      bgVar: meta.bgVar,
      petalVar: meta.petalVar,
    };
  });

  const topFeelings = Array.from(feelingCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([label, count]) => ({ label, count }));

  const topContexts = Array.from(contextCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([label, count]) => ({ label, count }));

  return {
    totalEntries: activeEntries.length,
    totalWords,
    reflectionCount,
    moodCount,
    photoCount: activeAttachments.filter((a) => a.kind === "photo").length,
    audioCount: activeAttachments.filter((a) => a.kind === "audio").length,
    currentStreak,
    longestStreak,
    daysJournaled: dayEntryCounts.size,
    last7Days,
    averageValence: moodCount > 0 ? valenceSum / moodCount : null,
    valenceDistribution,
    topFeelings,
    topContexts,
    dayEntryCounts,
  };
}
