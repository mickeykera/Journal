import { useMemo, useState } from "react";
import { Drawer } from "@base-ui/react/drawer";
import { ChevronLeft, ChevronRight, Flame, BookOpen, PenLine, X } from "lucide-react";
import type { JournalInsights } from "../lib/insights";
import { getValenceMeta } from "../data/feelings";
import { toLocalDayKey } from "../lib/date";
import { MoodBloom } from "./MoodBloom";

interface InsightsSheetProps {
  open: boolean;
  onClose: () => void;
  insights: JournalInsights;
  selectedDayKey: string | null;
  onSelectDay: (dayKey: string | null) => void;
  onSelectFeeling: (feeling: string) => void;
}

export function InsightsSheet({
  open,
  onClose,
  insights,
  selectedDayKey,
  onSelectDay,
  onSelectFeeling,
}: InsightsSheetProps) {
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const calendarCells = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0 = Sun
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayKey = toLocalDayKey(Date.now());

    const cells: {
      key: string;
      dayNum: number | null;
      count: number;
      isToday: boolean;
    }[] = [];

    for (let i = 0; i < firstDayOfWeek; i += 1) {
      cells.push({ key: `pad-${i}`, dayNum: null, count: 0, isToday: false });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateMs = new Date(year, month, day).getTime();
      const dayKey = toLocalDayKey(dateMs);
      cells.push({
        key: dayKey,
        dayNum: day,
        count: insights.dayEntryCounts.get(dayKey) || 0,
        isToday: dayKey === todayKey,
      });
    }
    return cells;
  }, [monthCursor, insights.dayEntryCounts]);

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(navigator.language, {
        month: "long",
        year: "numeric",
      }).format(monthCursor),
    [monthCursor]
  );

  const weekdayHeaders = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(navigator.language, { weekday: "narrow" });
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2026, 0, 4 + i)));
  }, []);

  const maxDistCount = Math.max(1, ...insights.valenceDistribution.map((v) => v.count));
  const avgMoodMeta = insights.averageValence !== null ? getValenceMeta(insights.averageValence) : null;

  return (
    <Drawer.Root open={open} onOpenChange={(next) => !next && onClose()} swipeDirection="down" modal>
      <Drawer.Portal>
        <Drawer.Backdrop className="drawer-backdrop" />
        <Drawer.Viewport className="drawer-viewport">
          <Drawer.Popup className="drawer-popup" aria-label="Journal insights and streaks">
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
                  Insights & Streaks
                </Drawer.Title>
                <Drawer.Description className="text-[13px]" style={{ color: "var(--text-secondary)" }}>
                  Your writing rhythm and emotional weather over time
                </Drawer.Description>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close insights"
                className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
                style={{ color: "var(--text-secondary)" }}
              >
                <X size={20} strokeWidth={2} absoluteStrokeWidth />
              </button>
            </header>

            <div className="drawer-scroll flex-1 space-y-5 px-5 py-5 safe-bottom" data-base-ui-swipe-ignore="">
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div
                  className="rounded-2xl p-3.5"
                  style={{ backgroundColor: "var(--bg-surface-secondary)" }}
                >
                  <div className="flex items-center gap-1.5 text-[12.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                    <Flame size={14} strokeWidth={2} absoluteStrokeWidth style={{ color: "var(--accent-text)" }} />
                    Current Streak
                  </div>
                  <div className="tabular-nums mt-1 text-[24px] font-bold tracking-[-0.02em]">
                    {insights.currentStreak} {insights.currentStreak === 1 ? "day" : "days"}
                  </div>
                </div>

                <div
                  className="rounded-2xl p-3.5"
                  style={{ backgroundColor: "var(--bg-surface-secondary)" }}
                >
                  <div className="flex items-center gap-1.5 text-[12.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                    <Flame size={14} strokeWidth={2} absoluteStrokeWidth />
                    Longest Streak
                  </div>
                  <div className="tabular-nums mt-1 text-[24px] font-bold tracking-[-0.02em]">
                    {insights.longestStreak} {insights.longestStreak === 1 ? "day" : "days"}
                  </div>
                </div>

                <div
                  className="rounded-2xl p-3.5"
                  style={{ backgroundColor: "var(--bg-surface-secondary)" }}
                >
                  <div className="flex items-center gap-1.5 text-[12.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                    <BookOpen size={14} strokeWidth={2} absoluteStrokeWidth />
                    Entries
                  </div>
                  <div className="tabular-nums mt-1 text-[24px] font-bold tracking-[-0.02em]">
                    {insights.totalEntries}
                  </div>
                </div>

                <div
                  className="rounded-2xl p-3.5"
                  style={{ backgroundColor: "var(--bg-surface-secondary)" }}
                >
                  <div className="flex items-center gap-1.5 text-[12.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                    <PenLine size={14} strokeWidth={2} absoluteStrokeWidth />
                    Words Written
                  </div>
                  <div className="tabular-nums mt-1 text-[24px] font-bold tracking-[-0.02em]">
                    {new Intl.NumberFormat(navigator.language).format(insights.totalWords)}
                  </div>
                </div>
              </div>

              {/* 7-Day Rhythm */}
              <section
                className="rounded-[22px] p-4"
                style={{
                  backgroundColor: "var(--bg-surface-secondary)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold">This Week</h3>
                  <span className="tabular-nums text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                    {insights.daysJournaled} total {insights.daysJournaled === 1 ? "day" : "days"} journaled
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-2">
                  {insights.last7Days.map((day) => (
                    <button
                      key={day.dayKey}
                      type="button"
                      onClick={() => {
                        onSelectDay(selectedDayKey === day.dayKey ? null : day.dayKey);
                        onClose();
                      }}
                      aria-label={`${day.fullLabel}: ${day.count} entries`}
                      className="pressable flex flex-col items-center gap-1.5 rounded-2xl py-2"
                    >
                      <span className="text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                        {day.label}
                      </span>
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-semibold tabular-nums"
                        style={{
                          backgroundColor: day.hasEntry ? "var(--accent-solid)" : "var(--bg-surface)",
                          color: day.hasEntry ? "var(--accent-on-solid)" : "var(--text-tertiary)",
                          outline: day.isToday ? "2px solid var(--accent-text)" : "none",
                          outlineOffset: "2px",
                        }}
                      >
                        {day.count > 0 ? day.count : "·"}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {/* Calendar Heatmap */}
              <section
                className="rounded-[22px] p-4"
                style={{
                  backgroundColor: "var(--bg-surface-secondary)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold">Calendar</h3>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setMonthCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))
                      }
                      aria-label="Previous month"
                      className="pressable hover-surface flex h-8 w-8 items-center justify-center rounded-full"
                    >
                      <ChevronLeft size={16} strokeWidth={2} absoluteStrokeWidth />
                    </button>
                    <span className="min-w-[126px] text-center text-[13.5px] font-semibold">
                      {monthLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setMonthCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))
                      }
                      aria-label="Next month"
                      className="pressable hover-surface flex h-8 w-8 items-center justify-center rounded-full"
                    >
                      <ChevronRight size={16} strokeWidth={2} absoluteStrokeWidth />
                    </button>
                  </div>
                </div>

                <div className="mb-1.5 grid grid-cols-7 text-center text-[11.5px] font-medium" style={{ color: "var(--text-tertiary)" }}>
                  {weekdayHeaders.map((h, i) => (
                    <div key={i}>{h}</div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {calendarCells.map((cell) => {
                    if (cell.dayNum === null) {
                      return <div key={cell.key} className="h-9" />;
                    }
                    const selected = selectedDayKey === cell.key;
                    return (
                      <button
                        key={cell.key}
                        type="button"
                        disabled={cell.count === 0}
                        onClick={() => {
                          onSelectDay(selected ? null : cell.key);
                          onClose();
                        }}
                        aria-label={`${cell.key}: ${cell.count} entries`}
                        className="pressable tabular-nums flex h-9 items-center justify-center rounded-xl text-[13px] font-medium disabled:opacity-55"
                        style={{
                          backgroundColor: selected
                            ? "var(--accent-solid)"
                            : cell.count > 0
                              ? "var(--accent-soft)"
                              : "var(--bg-surface)",
                          color: selected
                            ? "var(--accent-on-solid)"
                            : cell.count > 0
                              ? "var(--accent-soft-text)"
                              : "var(--text-secondary)",
                          outline: cell.isToday && !selected ? "1.5px solid var(--accent-text)" : "none",
                        }}
                      >
                        {cell.dayNum}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* State of Mind Breakdown */}
              <section
                className="space-y-4 rounded-[22px] p-4"
                style={{
                  backgroundColor: "var(--bg-surface-secondary)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-semibold">State of Mind</h3>
                    <p className="text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                      {insights.moodCount} emotional {insights.moodCount === 1 ? "check-in" : "check-ins"} logged
                    </p>
                  </div>
                  {avgMoodMeta && insights.averageValence !== null && (
                    <div
                      className="inline-flex items-center gap-2 rounded-full py-1 ps-1.5 pe-3 text-[12.5px] font-semibold"
                      style={{ backgroundColor: avgMoodMeta.bgVar, color: avgMoodMeta.fgVar }}
                    >
                      <MoodBloom valence={insights.averageValence} size={22} />
                      Avg: {avgMoodMeta.label}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  {insights.valenceDistribution.map((bucket) => (
                    <div key={bucket.level} className="flex items-center gap-3">
                      <span
                        className="w-28 shrink-0 text-[12.5px] font-medium"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {bucket.label}
                      </span>
                      <div
                        className="h-2.5 flex-1 overflow-hidden rounded-full"
                        style={{ backgroundColor: "var(--bg-surface)" }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: bucket.count > 0 ? `${Math.max(8, (bucket.count / maxDistCount) * 100)}%` : "0%",
                            backgroundColor: bucket.petalVar,
                          }}
                        />
                      </div>
                      <span className="tabular-nums w-6 text-end text-[12.5px] font-semibold">
                        {bucket.count}
                      </span>
                    </div>
                  ))}
                </div>

                {insights.topFeelings.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-[13px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                      Frequent feelings (tap to filter)
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {insights.topFeelings.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => {
                            onSelectFeeling(item.label);
                            onClose();
                          }}
                          className="pressable rounded-full px-3 py-1.5 text-[12.5px] font-medium"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--text-primary)",
                            border: "1px solid var(--border-subtle)",
                          }}
                        >
                          {item.label} <span className="tabular-nums opacity-65">· {item.count}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {insights.topContexts.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-[13px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                      What came up most
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {insights.topContexts.map((item) => (
                        <span
                          key={item.label}
                          className="rounded-full border px-3 py-1 text-[12.5px]"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {item.label} <span className="tabular-nums opacity-75">· {item.count}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
