import { Bookmark, Copy, MapPin, MoreHorizontal, Pencil, Sparkles, Trash2 } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { toast } from "sonner";
import type { JournalAttachment, JournalEntry } from "../types/journal";
import { getValenceMeta } from "../data/feelings";
import { formatEntryHeaderDate, formatEntryTime } from "../lib/date";
import { getAttachmentSrc } from "../lib/api";
import { MoodBloom } from "./MoodBloom";
import { VoiceMemoPlayer } from "./VoiceMemoPlayer";

interface EntryCardProps {
  entry: JournalEntry;
  attachments: JournalAttachment[];
  onOpen: (entry: JournalEntry) => void;
  onToggleBookmark: (entryId: string) => void;
  onDelete: (entryId: string) => void;
  onSelectFeeling?: (feeling: string) => void;
}

export function EntryCard({
  entry,
  attachments,
  onOpen,
  onToggleBookmark,
  onDelete,
  onSelectFeeling,
}: EntryCardProps) {
  const photos = attachments.filter((a) => a.kind === "photo");
  const audioNotes = attachments.filter((a) => a.kind === "audio");
  const moodMeta = entry.moodValence !== null ? getValenceMeta(entry.moodValence) : null;

  const copyText = async () => {
    const parts = [
      entry.title,
      entry.promptText ? `Prompt: ${entry.promptText}` : "",
      entry.body,
    ].filter(Boolean);
    await navigator.clipboard.writeText(parts.join("\n\n"));
    toast("Entry copied to clipboard");
  };

  return (
    <article
      className="journal-card hover-card group relative rounded-[22px] p-4 sm:p-5"
      aria-label={entry.title || `Journal entry from ${formatEntryHeaderDate(entry.entryDate)}`}
    >
      {/* Top row: Date, Place, Bookmark & Context Menu */}
      <div className="mb-3 flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onOpen(entry)}
          className="text-start focus-visible:rounded-lg"
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <time
              dateTime={new Date(entry.entryDate).toISOString()}
              className="text-[13px] font-semibold tracking-[0.01em]"
              style={{ color: "var(--accent-text)" }}
            >
              {formatEntryHeaderDate(entry.entryDate)}
            </time>
            <span aria-hidden="true" style={{ color: "var(--text-tertiary)" }}>
              ·
            </span>
            <span className="tabular-nums text-[13px]" style={{ color: "var(--text-secondary)" }}>
              {formatEntryTime(entry.entryDate)}
            </span>
            {entry.locationLabel && (
              <>
                <span aria-hidden="true" style={{ color: "var(--text-tertiary)" }}>
                  ·
                </span>
                <span
                  className="inline-flex items-center gap-1 text-[13px]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <MapPin size={13} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
                  {entry.locationLabel}
                </span>
              </>
            )}
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleBookmark(entry.id);
            }}
            aria-label={entry.isBookmarked ? "Remove bookmark" : "Bookmark entry"}
            aria-pressed={entry.isBookmarked}
            className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
            style={{
              color: entry.isBookmarked ? "var(--accent-text)" : "var(--text-secondary)",
            }}
          >
            <Bookmark
              size={18}
              strokeWidth={1.9}
              absoluteStrokeWidth
              fill={entry.isBookmarked ? "currentColor" : "none"}
            />
          </button>

          <Menu.Root>
            <Menu.Trigger
              aria-label="Entry options"
              onClick={(e) => e.stopPropagation()}
              className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
              style={{ color: "var(--text-secondary)" }}
            >
              <MoreHorizontal size={18} strokeWidth={1.9} absoluteStrokeWidth />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner sideOffset={6} align="end" style={{ zIndex: 75 }}>
                <Menu.Popup className="ui-popover min-w-[188px] p-1.5">
                  <Menu.Item
                    onClick={() => onOpen(entry)}
                    className="hover-surface flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-start text-[14px] font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pencil size={16} strokeWidth={1.75} absoluteStrokeWidth />
                    Edit entry
                  </Menu.Item>
                  <Menu.Item
                    onClick={() => onToggleBookmark(entry.id)}
                    className="hover-surface flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-start text-[14px] font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Bookmark size={16} strokeWidth={1.75} absoluteStrokeWidth />
                    {entry.isBookmarked ? "Remove bookmark" : "Bookmark"}
                  </Menu.Item>
                  <Menu.Item
                    onClick={copyText}
                    className="hover-surface flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-start text-[14px] font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Copy size={16} strokeWidth={1.75} absoluteStrokeWidth />
                    Copy text
                  </Menu.Item>
                  <Menu.Separator
                    className="my-1 h-px"
                    style={{ backgroundColor: "var(--border-subtle)" }}
                  />
                  <Menu.Item
                    onClick={() => onDelete(entry.id)}
                    className="hover-surface flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-start text-[14px] font-medium"
                    style={{ color: "var(--danger-text)" }}
                  >
                    <Trash2 size={16} strokeWidth={1.75} absoluteStrokeWidth />
                    Delete entry
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </div>
      </div>

      {/* Main clickable body region */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(entry)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpen(entry);
          }
        }}
        className="cursor-pointer space-y-3 rounded-xl text-start focus-visible:outline-2"
      >
        {/* Attached Reflection Prompt */}
        {entry.promptText && (
          <div
            className="flex items-start gap-2.5 rounded-2xl px-3.5 py-2.5"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent-soft-text)",
            }}
          >
            <Sparkles
              size={15}
              strokeWidth={2}
              absoluteStrokeWidth
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <p className="font-journal-serif text-[14px] italic leading-snug">{entry.promptText}</p>
          </div>
        )}

        {/* Photos Collage (concentric radius 14px + 1px pure black/white outline) */}
        {photos.length > 0 && (
          <div
            className={`grid gap-2 ${
              photos.length === 1 ? "grid-cols-1" : photos.length === 2 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"
            }`}
          >
            {photos.slice(0, 4).map((photo, idx) => (
              <div
                key={photo.id}
                className="relative overflow-hidden rounded-[14px]"
                style={{
                  aspectRatio: photos.length === 1 ? "16 / 9" : "4 / 3",
                  backgroundColor: "var(--bg-surface-secondary)",
                }}
              >
                <img
                  src={getAttachmentSrc(photo)}
                  alt={photo.caption || `Journal attachment ${idx + 1}`}
                  loading="lazy"
                  className="content-image h-full w-full rounded-[14px] object-cover"
                />
                {idx === 3 && photos.length > 4 && (
                  <div
                    className="absolute inset-0 flex items-center justify-center text-[15px] font-semibold text-white"
                    style={{ backgroundColor: "rgba(14, 13, 20, 0.55)" }}
                  >
                    +{photos.length - 4} more
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Title & Body */}
        {entry.title && (
          <h3
            className="text-[18px] font-semibold leading-[1.28] tracking-[-0.015em]"
            style={{ color: "var(--text-primary)" }}
          >
            {entry.title}
          </h3>
        )}

        {entry.body && (
          <p
            className="prose-journal line-clamp-5 whitespace-pre-line text-[15.5px]"
            style={{ color: "var(--text-primary)" }}
          >
            {entry.body}
          </p>
        )}
      </div>

      {/* Inline Voice Memo Players */}
      {audioNotes.length > 0 && (
        <div className="mt-3 space-y-2">
          {audioNotes.map((note) => (
            <VoiceMemoPlayer key={note.id} attachment={note} compact />
          ))}
        </div>
      )}

      {/* Footer: State of Mind Badge, Feelings, Contexts & Word Count */}
      {(moodMeta || entry.feelings.length > 0 || entry.contexts.length > 0 || entry.wordCount > 0) && (
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {moodMeta && entry.moodValence !== null && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full py-1 ps-1.5 pe-2.5 text-[12.5px] font-semibold"
                style={{
                  backgroundColor: moodMeta.bgVar,
                  color: moodMeta.fgVar,
                }}
              >
                <MoodBloom valence={entry.moodValence} size={18} />
                {moodMeta.label}
              </span>
            )}

            {entry.feelings.map((feeling) => (
              <button
                key={feeling}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectFeeling?.(feeling);
                }}
                className="pressable hover-surface rounded-full px-2.5 py-1 text-[12.5px] font-medium"
                style={{
                  backgroundColor: "var(--bg-surface-secondary)",
                  color: "var(--text-secondary)",
                }}
              >
                {feeling}
              </button>
            ))}

            {entry.contexts.map((ctx) => (
              <span
                key={ctx}
                className="rounded-full border px-2.5 py-0.5 text-[12px]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {ctx}
              </span>
            ))}
          </div>

          {entry.wordCount > 0 && (
            <span className="tabular-nums text-[12px]" style={{ color: "var(--text-tertiary)" }}>
              {entry.wordCount} {entry.wordCount === 1 ? "word" : "words"}
            </span>
          )}
        </div>
      )}
    </article>
  );
}
