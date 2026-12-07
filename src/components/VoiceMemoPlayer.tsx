import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { JournalAttachment } from "../types/journal";
import { getAttachmentSrc } from "../lib/api";
import { formatDuration } from "../lib/date";

interface VoiceMemoPlayerProps {
  attachment: JournalAttachment;
  compact?: boolean;
}

const DEFAULT_BARS = [
  0.28, 0.52, 0.74, 0.44, 0.82, 0.65, 0.35, 0.71, 0.9, 0.58, 0.4, 0.66, 0.78, 0.49, 0.62, 0.85,
  0.54, 0.37, 0.69, 0.46, 0.73, 0.51, 0.36, 0.48,
];

export function VoiceMemoPlayer({ attachment, compact = false }: VoiceMemoPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(attachment.durationSec || 0);
  const [loadError, setLoadError] = useState(false);

  const src = useMemo(() => getAttachmentSrc(attachment), [attachment]);
  const bars = attachment.waveform && attachment.waveform.length >= 8 ? attachment.waveform : DEFAULT_BARS;

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    const onTime = () => setCurrentTime(el.currentTime);
    const onMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(el.duration);
      }
    };
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const onError = () => {
      setIsPlaying(false);
      setLoadError(true);
    };

    el.addEventListener("timeupdate", onTime);
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("ended", onEnded);
    el.addEventListener("error", onError);
    return () => {
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("ended", onEnded);
      el.removeEventListener("error", onError);
    };
  }, [src]);

  const togglePlay = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        setLoadError(false);
        await el.play();
        setIsPlaying(true);
      } catch {
        setLoadError(true);
      }
    }
  };

  const seekToRatio = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * duration;
    setCurrentTime(el.currentTime);
  };

  const progress = duration > 0 ? currentTime / duration : 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`flex items-center gap-3 rounded-2xl px-3 ${compact ? "py-2" : "py-2.5"}`}
      style={{
        backgroundColor: "var(--bg-surface-secondary)",
        border: "1px solid var(--border-subtle)",
      }}
    >
      <audio ref={audioRef} src={src} preload="metadata" />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? "Pause voice memo" : "Play voice memo"}
        className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
        style={{
          backgroundColor: "var(--accent-solid)",
          color: "var(--accent-on-solid)",
        }}
      >
        {isPlaying ? (
          <Pause size={17} strokeWidth={2.2} absoluteStrokeWidth />
        ) : (
          <Play
            size={17}
            strokeWidth={2.2}
            absoluteStrokeWidth
            style={{ transform: "translateX(1.5px)" }}
          />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="truncate text-[13px] font-medium" style={{ color: "var(--text-primary)" }}>
            {attachment.caption || "Voice Memo"}
          </span>
          <span className="tabular-nums text-[12px]" style={{ color: "var(--text-secondary)" }}>
            {isPlaying || currentTime > 0
              ? `${formatDuration(currentTime)} / ${formatDuration(duration)}`
              : formatDuration(duration)}
          </span>
        </div>

        <div
          role="slider"
          tabIndex={0}
          aria-label="Voice memo position"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration || 0)}
          aria-valuenow={Math.round(currentTime)}
          onClick={seekToRatio}
          onKeyDown={(e) => {
            const el = audioRef.current;
            if (!el || !duration) return;
            if (e.key === "ArrowRight") {
              e.preventDefault();
              el.currentTime = Math.min(duration, el.currentTime + 5);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              el.currentTime = Math.max(0, el.currentTime - 5);
            }
          }}
          className="flex h-6 cursor-pointer items-center gap-[3px]"
        >
          {bars.map((peak, i) => {
            const barRatio = (i + 1) / bars.length;
            const active = barRatio <= progress;
            return (
              <span
                key={i}
                className="flex-1 rounded-full transition-colors duration-150"
                style={{
                  height: `${Math.max(22, Math.round(peak * 100))}%`,
                  backgroundColor: active ? "var(--accent-text)" : "var(--border-control)",
                }}
              />
            );
          })}
        </div>

        {loadError && (
          <p className="mt-1 text-[12px]" style={{ color: "var(--danger-text)" }}>
            Audio unavailable offline until synced.
          </p>
        )}
      </div>
    </div>
  );
}
