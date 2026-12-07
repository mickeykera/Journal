import { useEffect, useMemo, useRef, useState } from "react";
import { Drawer } from "@base-ui/react/drawer";
import { Popover } from "@base-ui/react/popover";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import {
  Bookmark,
  Calendar,
  Check,
  ImagePlus,
  MapPin,
  Mic,
  Shuffle,
  SmilePlus,
  Sparkles,
  Square,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { JournalAttachment, JournalEntry, MoodKind, ReflectionPrompt } from "../types/journal";
import { getValenceMeta, LIFE_CONTEXTS, QUICK_PLACES } from "../data/feelings";
import { REFLECTION_PROMPTS } from "../data/prompts";
import { formatDuration, formatEntryHeaderDate, formatEntryTime, toDatetimeLocalValue } from "../lib/date";
import { getAttachmentSrc } from "../lib/api";
import { MoodBloom } from "./MoodBloom";
import { VoiceMemoPlayer } from "./VoiceMemoPlayer";

export interface StagedAttachment {
  id: string;
  kind: "photo" | "audio";
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  durationSec: number | null;
  caption: string;
  waveform: number[] | null;
  dataUrl: string;
}

interface EntrySheetProps {
  open: boolean;
  entry: JournalEntry | null;
  initialPrompt?: ReflectionPrompt | null;
  existingAttachments: JournalAttachment[];
  onClose: () => void;
  onSave: (
    draft: Omit<JournalEntry, "wordCount" | "createdAt" | "updatedAt" | "deletedAt"> & { createdAt?: number },
    newAttachments: StagedAttachment[],
    removedAttachmentIds: string[]
  ) => Promise<void>;
  onDelete?: (entryId: string) => void;
}

type ActivePanel = "none" | "mood" | "prompt" | "audio" | "location";

const PROMPT_CATEGORIES = ["All", ...Array.from(new Set(REFLECTION_PROMPTS.map((p) => p.category)))];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function EntrySheet({
  open,
  entry,
  initialPrompt = null,
  existingAttachments,
  onClose,
  onSave,
  onDelete,
}: EntrySheetProps) {
  const [entryId, setEntryId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [entryDate, setEntryDate] = useState(Date.now());
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [moodValence, setMoodValence] = useState<number | null>(null);
  const [moodKind, setMoodKind] = useState<MoodKind>("moment");
  const [feelings, setFeelings] = useState<string[]>([]);
  const [customFeeling, setCustomFeeling] = useState("");
  const [contexts, setContexts] = useState<string[]>([]);
  const [promptId, setPromptId] = useState<string | null>(null);
  const [promptText, setPromptText] = useState<string | null>(null);
  const [locationLabel, setLocationLabel] = useState("");
  const [serifBody, setSerifBody] = useState(false);

  const [stagedAttachments, setStagedAttachments] = useState<StagedAttachment[]>([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<string[]>([]);
  const [activePanel, setActivePanel] = useState<ActivePanel>("none");
  const [promptCategory, setPromptCategory] = useState<string>("All");
  const [saving, setSaving] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  // Voice recorder state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveBars, setLiveBars] = useState<number[]>(() => Array(24).fill(0.15));
  const [recorderError, setRecorderError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const waveformSamplesRef = useRef<number[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recordStartRef = useRef<number>(0);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const initialSnapshotRef = useRef<string>("");

  const stopRecordingCleanup = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => null);
      audioCtxRef.current = null;
    }
    setIsRecording(false);
  };

  useEffect(() => {
    if (!open) {
      stopRecordingCleanup();
      return;
    }

    const nextId = entry?.id || crypto.randomUUID();
    const nextTitle = entry?.title || "";
    const nextBody = entry?.body || "";
    const nextDate = entry?.entryDate || Date.now();
    const nextBookmarked = entry?.isBookmarked || false;
    const nextValence = entry?.moodValence ?? null;
    const nextMoodKind = entry?.moodKind || "moment";
    const nextFeelings = entry?.feelings || [];
    const nextContexts = entry?.contexts || [];
    const nextPromptId = entry?.promptId ?? initialPrompt?.id ?? null;
    const nextPromptText = entry?.promptText ?? initialPrompt?.text ?? null;
    const nextLocation = entry?.locationLabel || "";

    setEntryId(nextId);
    setTitle(nextTitle);
    setBody(nextBody);
    setEntryDate(nextDate);
    setIsBookmarked(nextBookmarked);
    setMoodValence(nextValence);
    setMoodKind(nextMoodKind);
    setFeelings(nextFeelings);
    setContexts(nextContexts);
    setPromptId(nextPromptId);
    setPromptText(nextPromptText);
    setLocationLabel(nextLocation);
    setStagedAttachments([]);
    setRemovedAttachmentIds([]);
    setActivePanel("none");
    setRecorderError(null);
    setCustomFeeling("");
    setConfirmDiscardOpen(false);
    setLightboxSrc(null);

    initialSnapshotRef.current = JSON.stringify({
      title: nextTitle,
      body: nextBody,
      entryDate: nextDate,
      isBookmarked: nextBookmarked,
      moodValence: nextValence,
      feelings: nextFeelings,
      contexts: nextContexts,
      promptText: nextPromptText,
      locationLabel: nextLocation,
    });
  }, [open, entry, initialPrompt]);

  const currentSnapshot = JSON.stringify({
    title,
    body,
    entryDate,
    isBookmarked,
    moodValence,
    feelings,
    contexts,
    promptText,
    locationLabel,
  });

  const hasUnsavedChanges =
    open &&
    (currentSnapshot !== initialSnapshotRef.current ||
      stagedAttachments.length > 0 ||
      removedAttachmentIds.length > 0);

  const visibleExistingAttachments = useMemo(
    () => existingAttachments.filter((a) => !removedAttachmentIds.includes(a.id)),
    [existingAttachments, removedAttachmentIds]
  );

  const wordCount = useMemo(() => {
    const combined = `${title} ${body}`.trim();
    return combined ? combined.split(/\s+/).length : 0;
  }, [title, body]);

  const activeMoodMeta = moodValence !== null ? getValenceMeta(moodValence) : null;

  const filteredPrompts = useMemo(() => {
    if (promptCategory === "All") return REFLECTION_PROMPTS;
    return REFLECTION_PROMPTS.filter((p) => p.category === promptCategory);
  }, [promptCategory]);

  const handleRequestClose = () => {
    if (isRecording) {
      toast.error("Stop the active voice memo before closing.");
      return;
    }
    if (hasUnsavedChanges) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  };

  const handleSave = async () => {
    const hasContent =
      title.trim() ||
      body.trim() ||
      moodValence !== null ||
      promptText ||
      visibleExistingAttachments.length > 0 ||
      stagedAttachments.length > 0;

    if (!hasContent) {
      toast.error("Write a few words or add a mood, photo, or voice memo before saving.");
      bodyTextareaRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          id: entryId,
          title: title.trim(),
          body: body.trim(),
          entryDate,
          moodValence,
          moodKind: moodValence !== null ? moodKind : null,
          feelings,
          contexts,
          promptId,
          promptText,
          locationLabel: locationLabel.trim(),
          isBookmarked,
          isPinned: entry?.isPinned || false,
          createdAt: entry?.createdAt,
        },
        stagedAttachments,
        removedAttachmentIds
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    const added: StagedAttachment[] = [];
    for (const file of files.slice(0, 6)) {
      if (!file.type.startsWith("image/")) {
        toast.error(`“${file.name}” isn’t an image file.`);
        continue;
      }
      if (file.size > 12 * 1024 * 1024) {
        toast.error(`“${file.name}” exceeds the 12 MB photo limit.`);
        continue;
      }
      const dataUrl = await readFileAsDataUrl(file);
      added.push({
        id: crypto.randomUUID(),
        kind: "photo",
        mimeType: file.type,
        fileName: file.name,
        sizeBytes: file.size,
        durationSec: null,
        caption: "",
        waveform: null,
        dataUrl,
      });
    }
    if (added.length > 0) {
      setStagedAttachments((prev) => [...prev, ...added]);
    }
  };

  const startVoiceRecording = async () => {
    setRecorderError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setRecorderError("Voice recording isn’t supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "audio/webm";

      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      waveformSamplesRef.current = [];
      recordStartRef.current = Date.now();
      setRecordingSeconds(0);

      // Web Audio analyser for live organic amplitude waveform
      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const freqData = new Uint8Array(analyser.frequencyBinCount);

      const tickMeter = () => {
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < freqData.length; i += 1) sum += freqData[i];
        const avg = Math.min(1, Math.max(0.12, sum / (freqData.length * 140)));
        waveformSamplesRef.current.push(Number(avg.toFixed(2)));
        setLiveBars((prev) => [...prev.slice(1), avg]);
        rafRef.current = requestAnimationFrame(tickMeter);
      };
      rafRef.current = requestAnimationFrame(tickMeter);

      recordTimerRef.current = window.setInterval(() => {
        setRecordingSeconds(Math.round((Date.now() - recordStartRef.current) / 1000));
      }, 250);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const elapsed = Math.max(1, (Date.now() - recordStartRef.current) / 1000);
        const rawSamples = waveformSamplesRef.current;
        const downsampled: number[] = [];
        const targetBars = 24;
        for (let i = 0; i < targetBars; i += 1) {
          const idx = Math.floor((i / targetBars) * rawSamples.length);
          downsampled.push(rawSamples[idx] ?? 0.35);
        }

        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        stopRecordingCleanup();
        if (blob.size > 0) {
          const dataUrl = await blobToDataUrl(blob);
          setStagedAttachments((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              kind: "audio",
              mimeType: blob.type || "audio/webm",
              fileName: `voice-memo-${Date.now()}.webm`,
              sizeBytes: blob.size,
              durationSec: Number(elapsed.toFixed(1)),
              caption: `Voice Memo (${formatEntryTime(Date.now())})`,
              waveform: downsampled,
              dataUrl,
            },
          ]);
          setActivePanel("none");
          toast.success("Voice memo attached");
        }
      };

      recorder.start(250);
      setIsRecording(true);
    } catch {
      stopRecordingCleanup();
      setRecorderError(
        "Microphone access was blocked. Allow microphone permission in your browser settings and try again."
      );
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    } else {
      stopRecordingCleanup();
    }
  };

  const toggleChip = (list: string[], setList: (v: string[]) => void, value: string) => {
    if (list.includes(value)) {
      setList(list.filter((item) => item !== value));
    } else {
      setList([...list, value]);
    }
  };

  const addCustomFeeling = () => {
    const clean = customFeeling.trim();
    if (!clean) return;
    if (!feelings.includes(clean)) {
      setFeelings([...feelings, clean]);
    }
    setCustomFeeling("");
  };

  const shufflePrompt = () => {
    const pool = filteredPrompts.filter((p) => p.id !== promptId);
    const pick = pool[Math.floor(Math.random() * pool.length)] || filteredPrompts[0];
    if (pick) {
      setPromptId(pick.id);
      setPromptText(pick.text);
    }
  };

  const detectCurrentPlace = () => {
    if (!navigator.geolocation) {
      toast.error("Location isn’t available in this browser. Type a place name instead.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(2);
        const lon = pos.coords.longitude.toFixed(2);
        setLocationLabel(`Near ${lat}, ${lon}`);
        toast("Coordinates added — rename to a familiar place if you like");
      },
      () => {
        toast.error("Couldn’t read location. Choose a quick place or type one.");
      },
      { timeout: 6000 }
    );
  };

  return (
    <>
      <Drawer.Root
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) handleRequestClose();
        }}
        swipeDirection="down"
        modal
      >
        <Drawer.Portal>
          <Drawer.Backdrop className="drawer-backdrop" />
          <Drawer.Viewport className="drawer-viewport">
            <Drawer.Popup
              className="drawer-popup min-h-[84dvh] md:min-h-[620px]"
              aria-label={entry ? "Edit journal entry" : "New journal entry"}
            >
              {/* Drag indicator handle (mobile iOS sheet affordance) */}
              <div className="flex justify-center pt-2.5 pb-1 md:hidden">
                <span
                  aria-hidden="true"
                  className="h-1 w-10 rounded-full"
                  style={{ backgroundColor: "var(--border-control)" }}
                />
              </div>

              {/* Sticky translucent top sheet header */}
              <header
                className="flex items-center justify-between gap-2 border-b px-4 py-3 sm:px-5"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleRequestClose}
                    aria-label="Close entry sheet"
                    className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <X size={20} strokeWidth={2} absoluteStrokeWidth />
                  </button>

                  {/* Date/Time Popover */}
                  <Popover.Root>
                    <Popover.Trigger
                      className="pressable hover-surface flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[13px] font-semibold sm:px-3"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <Calendar size={15} strokeWidth={1.9} absoluteStrokeWidth aria-hidden="true" />
                      <span className="sm:hidden">
                        {new Intl.DateTimeFormat(navigator.language, {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                        }).format(entryDate)}
                      </span>
                      <span className="hidden sm:inline">{formatEntryHeaderDate(entryDate)}</span>
                    </Popover.Trigger>
                    <Popover.Portal>
                      <Popover.Positioner sideOffset={8} align="start" style={{ zIndex: 90 }}>
                        <Popover.Popup className="ui-popover w-[280px] p-4">
                          <label
                            htmlFor="entry-datetime-input"
                            className="mb-2 block text-[13px] font-semibold"
                            style={{ color: "var(--text-primary)" }}
                          >
                            Entry date & time
                          </label>
                          <input
                            id="entry-datetime-input"
                            type="datetime-local"
                            value={toDatetimeLocalValue(entryDate)}
                            onChange={(e) => {
                              const parsed = new Date(e.target.value).getTime();
                              if (Number.isFinite(parsed)) setEntryDate(parsed);
                            }}
                            className="w-full rounded-xl border px-3 py-2 text-[15px]"
                            style={{
                              borderColor: "var(--border-control)",
                              backgroundColor: "var(--bg-surface-secondary)",
                              color: "var(--text-primary)",
                            }}
                          />
                        </Popover.Popup>
                      </Popover.Positioner>
                    </Popover.Portal>
                  </Popover.Root>
                </div>

                <Drawer.Title className="sr-only">
                  {entry ? "Edit journal entry" : "New journal entry"}
                </Drawer.Title>
                <Drawer.Description className="sr-only">
                  Write your thoughts, record a voice memo, attach photos, or log your State of Mind.
                </Drawer.Description>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSerifBody((s) => !s)}
                    aria-label={serifBody ? "Switch to sans-serif writing font" : "Switch to serif writing font"}
                    aria-pressed={serifBody}
                    title={serifBody ? "Clean Sans" : "Editorial Serif"}
                    className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
                    style={{
                      color: serifBody ? "var(--accent-text)" : "var(--text-secondary)",
                      backgroundColor: serifBody ? "var(--accent-soft)" : "transparent",
                    }}
                  >
                    <Type size={18} strokeWidth={1.9} absoluteStrokeWidth />
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsBookmarked((b) => !b)}
                    aria-label={isBookmarked ? "Remove bookmark" : "Bookmark entry"}
                    aria-pressed={isBookmarked}
                    className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
                    style={{
                      color: isBookmarked ? "var(--accent-text)" : "var(--text-secondary)",
                    }}
                  >
                    <Bookmark
                      size={18}
                      strokeWidth={1.9}
                      absoluteStrokeWidth
                      fill={isBookmarked ? "currentColor" : "none"}
                    />
                  </button>

                  {entry && onDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(entry.id);
                        onClose();
                      }}
                      aria-label="Delete entry"
                      className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
                      style={{ color: "var(--danger-text)" }}
                    >
                      <Trash2 size={18} strokeWidth={1.9} absoluteStrokeWidth />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="pressable hover-accent ms-1 flex h-10 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold disabled:opacity-60"
                    style={{
                      backgroundColor: "var(--accent-solid)",
                      color: "var(--accent-on-solid)",
                    }}
                  >
                    <Check size={16} strokeWidth={2.4} absoluteStrokeWidth aria-hidden="true" />
                    <span>{saving ? "Saving…" : "Done"}</span>
                  </button>
                </div>
              </header>

              {/* Scrollable writing surface */}
              <div className="drawer-scroll flex-1 px-4 py-4 sm:px-6 sm:py-5" data-base-ui-swipe-ignore="">
                <div className="mx-auto max-w-[66ch] space-y-4">
                  {/* Attached Reflection Prompt Card */}
                  {promptText && (
                    <div
                      className="flex items-start justify-between gap-3 rounded-2xl p-3.5"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent-soft-text)",
                      }}
                    >
                      <div className="flex items-start gap-2.5">
                        <Sparkles
                          size={16}
                          strokeWidth={2}
                          absoluteStrokeWidth
                          className="mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                        <p className="font-journal-serif text-[15px] italic leading-snug">{promptText}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={shufflePrompt}
                          aria-label="Try another reflection prompt"
                          className="pressable flex h-8 w-8 items-center justify-center rounded-full"
                          style={{ color: "var(--accent-soft-text)" }}
                        >
                          <Shuffle size={15} strokeWidth={2} absoluteStrokeWidth />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPromptId(null);
                            setPromptText(null);
                          }}
                          aria-label="Remove prompt"
                          className="pressable flex h-8 w-8 items-center justify-center rounded-full"
                          style={{ color: "var(--accent-soft-text)" }}
                        >
                          <X size={15} strokeWidth={2} absoluteStrokeWidth />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Attached State of Mind Summary Strip */}
                  {activeMoodMeta && moodValence !== null && (
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5"
                      style={{
                        backgroundColor: activeMoodMeta.bgVar,
                        color: activeMoodMeta.fgVar,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setActivePanel(activePanel === "mood" ? "none" : "mood")}
                        className="flex flex-wrap items-center gap-2.5 text-start"
                      >
                        <MoodBloom valence={moodValence} size={30} />
                        <div>
                          <div className="text-[13.5px] font-semibold">
                            {activeMoodMeta.label}
                            {feelings.length > 0 ? ` · ${feelings.slice(0, 3).join(", ")}` : ""}
                          </div>
                          {contexts.length > 0 && (
                            <div className="text-[12px] opacity-85">{contexts.join(" · ")}</div>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMoodValence(null);
                          setFeelings([]);
                          setContexts([]);
                        }}
                        aria-label="Remove mood check-in"
                        className="pressable flex h-8 w-8 items-center justify-center rounded-full"
                        style={{ color: activeMoodMeta.fgVar }}
                      >
                        <X size={15} strokeWidth={2} absoluteStrokeWidth />
                      </button>
                    </div>
                  )}

                  {/* Location pill */}
                  {locationLabel && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActivePanel(activePanel === "location" ? "none" : "location")}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-medium"
                        style={{
                          backgroundColor: "var(--bg-surface-secondary)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <MapPin size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                        {locationLabel}
                      </button>
                    </div>
                  )}

                  {/* Title & Writing Textarea */}
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Title (optional)"
                      aria-label="Entry title"
                      className="w-full bg-transparent text-[21px] font-semibold tracking-[-0.015em] placeholder:opacity-45 focus:outline-none"
                      style={{ color: "var(--text-primary)" }}
                    />
                    <textarea
                      ref={bodyTextareaRef}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      placeholder="Start writing… Talk through what you’re feeling, what happened today, or what you need to let out."
                      aria-label="Journal entry content"
                      rows={7}
                      className={`w-full resize-none bg-transparent text-[16.5px] leading-[1.62] placeholder:opacity-50 focus:outline-none ${
                        serifBody ? "font-journal-serif" : ""
                      }`}
                      style={{ color: "var(--text-primary)", minHeight: "190px" }}
                    />
                    <div className="flex items-center justify-between text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                      <span>{formatEntryTime(entryDate)}</span>
                      <span className="tabular-nums">
                        {wordCount} {wordCount === 1 ? "word" : "words"}
                      </span>
                    </div>
                  </div>

                  {/* Photos preview */}
                  {(visibleExistingAttachments.some((a) => a.kind === "photo") ||
                    stagedAttachments.some((a) => a.kind === "photo")) && (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {visibleExistingAttachments
                        .filter((a) => a.kind === "photo")
                        .map((photo) => {
                          const src = getAttachmentSrc(photo);
                          return (
                            <div key={photo.id} className="group relative aspect-[4/3] overflow-hidden rounded-[14px]">
                              <button
                                type="button"
                                onClick={() => setLightboxSrc(src)}
                                className="h-full w-full"
                                aria-label="View attached photo"
                              >
                                <img
                                  src={src}
                                  alt={photo.caption || "Journal photo"}
                                  className="content-image h-full w-full rounded-[14px] object-cover"
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => setRemovedAttachmentIds((prev) => [...prev, photo.id])}
                                aria-label="Remove photo"
                                className="pressable absolute top-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white"
                              >
                                <X size={15} strokeWidth={2.2} absoluteStrokeWidth />
                              </button>
                            </div>
                          );
                        })}

                      {stagedAttachments
                        .filter((a) => a.kind === "photo")
                        .map((photo) => (
                          <div key={photo.id} className="group relative aspect-[4/3] overflow-hidden rounded-[14px]">
                            <button
                              type="button"
                              onClick={() => setLightboxSrc(photo.dataUrl)}
                              className="h-full w-full"
                              aria-label="View staged photo"
                            >
                              <img
                                src={photo.dataUrl}
                                alt={photo.fileName}
                                className="content-image h-full w-full rounded-[14px] object-cover"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setStagedAttachments((prev) => prev.filter((item) => item.id !== photo.id))
                              }
                              aria-label="Remove staged photo"
                              className="pressable absolute top-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white"
                            >
                              <X size={15} strokeWidth={2.2} absoluteStrokeWidth />
                            </button>
                          </div>
                        ))}
                    </div>
                  )}

                  {/* Voice Memos preview */}
                  {(visibleExistingAttachments.some((a) => a.kind === "audio") ||
                    stagedAttachments.some((a) => a.kind === "audio")) && (
                    <div className="space-y-2">
                      {visibleExistingAttachments
                        .filter((a) => a.kind === "audio")
                        .map((audio) => (
                          <div key={audio.id} className="flex items-center gap-2">
                            <div className="min-w-0 flex-1">
                              <VoiceMemoPlayer attachment={audio} />
                            </div>
                            <button
                              type="button"
                              onClick={() => setRemovedAttachmentIds((prev) => [...prev, audio.id])}
                              aria-label="Remove voice memo"
                              className="pressable hover-surface flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                              style={{ color: "var(--danger-text)" }}
                            >
                              <Trash2 size={17} strokeWidth={1.9} absoluteStrokeWidth />
                            </button>
                          </div>
                        ))}

                      {stagedAttachments
                        .filter((a) => a.kind === "audio")
                        .map((audio) => (
                          <div key={audio.id} className="flex items-center gap-2">
                            <div className="min-w-0 flex-1">
                              <VoiceMemoPlayer
                                attachment={{
                                  id: audio.id,
                                  entryId,
                                  kind: "audio",
                                  mimeType: audio.mimeType,
                                  fileName: audio.fileName,
                                  sizeBytes: audio.sizeBytes,
                                  durationSec: audio.durationSec,
                                  caption: audio.caption,
                                  waveform: audio.waveform,
                                  url: audio.dataUrl,
                                  localDataUrl: audio.dataUrl,
                                  createdAt: Date.now(),
                                  updatedAt: Date.now(),
                                  deletedAt: null,
                                }}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setStagedAttachments((prev) => prev.filter((item) => item.id !== audio.id))
                              }
                              aria-label="Remove staged voice memo"
                              className="pressable hover-surface flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                              style={{ color: "var(--danger-text)" }}
                            >
                              <Trash2 size={17} strokeWidth={1.9} absoluteStrokeWidth />
                            </button>
                          </div>
                        ))}
                    </div>
                  )}

                  {/* Expandable Sub-Panel for State of Mind / Prompts / Voice Recorder / Location */}
                  {activePanel === "mood" && (
                    <section
                      aria-label="State of Mind check-in"
                      className="space-y-4 rounded-[22px] p-4"
                      style={{
                        backgroundColor: "var(--bg-surface-secondary)",
                        border: "1px solid var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[16px] font-semibold" style={{ color: "var(--text-primary)" }}>
                          How are you feeling?
                        </h3>
                        <div className="flex rounded-full p-0.5" style={{ backgroundColor: "var(--bg-surface)" }}>
                          {(["moment", "daily"] as MoodKind[]).map((kind) => (
                            <button
                              key={kind}
                              type="button"
                              onClick={() => setMoodKind(kind)}
                              className="rounded-full px-3 py-1 text-[12.5px] font-semibold transition-colors"
                              style={{
                                backgroundColor: moodKind === kind ? "var(--accent-solid)" : "transparent",
                                color: moodKind === kind ? "var(--accent-on-solid)" : "var(--text-secondary)",
                              }}
                            >
                              {kind === "moment" ? "Right Now" : "Overall Day"}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col items-center gap-3 py-1">
                        <MoodBloom valence={moodValence ?? 0} size={86} />
                        <div className="text-center">
                          <div className="text-[17px] font-semibold" style={{ color: "var(--text-primary)" }}>
                            {getValenceMeta(moodValence ?? 0).label}
                          </div>
                          <div className="text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                            Drag or tap along the emotional spectrum
                          </div>
                        </div>

                        <div className="w-full max-w-md space-y-2">
                          <input
                            type="range"
                            min={-1}
                            max={1}
                            step={0.05}
                            value={moodValence ?? 0}
                            onChange={(e) => setMoodValence(Number(e.target.value))}
                            aria-label="Emotional valence from very unpleasant to very pleasant"
                            className="h-3 w-full cursor-pointer accent-[var(--accent-solid)]"
                          />
                          <div className="flex justify-between gap-1 text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
                            {[
                              { label: "Very Unpleasant", val: -0.85 },
                              { label: "Unsettled", val: -0.35 },
                              { label: "Neutral", val: 0 },
                              { label: "Warm", val: 0.35 },
                              { label: "Very Pleasant", val: 0.85 },
                            ].map((step) => (
                              <button
                                key={step.label}
                                type="button"
                                onClick={() => setMoodValence(step.val)}
                                className="rounded-md px-1.5 py-0.5 hover:underline"
                              >
                                {step.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div>
                        <p className="mb-2 text-[13px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                          What words best describe this feeling?
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {getValenceMeta(moodValence ?? 0).suggestions.map((word) => {
                            const selected = feelings.includes(word);
                            return (
                              <button
                                key={word}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => {
                                  if (moodValence === null) setMoodValence(0);
                                  toggleChip(feelings, setFeelings, word);
                                }}
                                className="pressable rounded-full px-3 py-1.5 text-[13px] font-medium"
                                style={{
                                  backgroundColor: selected ? "var(--accent-solid)" : "var(--bg-surface)",
                                  color: selected ? "var(--accent-on-solid)" : "var(--text-primary)",
                                  border: "1px solid var(--border-subtle)",
                                }}
                              >
                                {word}
                              </button>
                            );
                          })}
                        </div>
                        <div className="mt-2.5 flex gap-2">
                          <input
                            type="text"
                            value={customFeeling}
                            onChange={(e) => setCustomFeeling(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addCustomFeeling();
                              }
                            }}
                            placeholder="Add another feeling word…"
                            aria-label="Custom feeling word"
                            className="flex-1 rounded-xl border px-3 py-2 text-[14px]"
                            style={{
                              borderColor: "var(--border-control)",
                              backgroundColor: "var(--bg-surface)",
                              color: "var(--text-primary)",
                            }}
                          />
                          <button
                            type="button"
                            onClick={addCustomFeeling}
                            className="pressable rounded-xl px-3.5 py-2 text-[13.5px] font-semibold"
                            style={{
                              backgroundColor: "var(--accent-soft)",
                              color: "var(--accent-soft-text)",
                            }}
                          >
                            Add
                          </button>
                        </div>
                      </div>

                      <div>
                        <p className="mb-2 text-[13px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                          What’s having the biggest impact?
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {LIFE_CONTEXTS.map((ctx) => {
                            const selected = contexts.includes(ctx);
                            return (
                              <button
                                key={ctx}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => {
                                  if (moodValence === null) setMoodValence(0);
                                  toggleChip(contexts, setContexts, ctx);
                                }}
                                className="pressable rounded-full px-3 py-1.5 text-[13px] font-medium"
                                style={{
                                  backgroundColor: selected ? "var(--accent-soft)" : "var(--bg-surface)",
                                  color: selected ? "var(--accent-soft-text)" : "var(--text-secondary)",
                                  border: selected
                                    ? "1px solid var(--accent-text)"
                                    : "1px solid var(--border-subtle)",
                                }}
                              >
                                {ctx}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </section>
                  )}

                  {activePanel === "prompt" && (
                    <section
                      aria-label="Guided reflection prompts"
                      className="space-y-3 rounded-[22px] p-4"
                      style={{
                        backgroundColor: "var(--bg-surface-secondary)",
                        border: "1px solid var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[16px] font-semibold" style={{ color: "var(--text-primary)" }}>
                          Reflection Prompts
                        </h3>
                        <button
                          type="button"
                          onClick={shufflePrompt}
                          className="pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent-soft-text)",
                          }}
                        >
                          <Shuffle size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                          Shuffle
                        </button>
                      </div>

                      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
                        {PROMPT_CATEGORIES.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setPromptCategory(cat)}
                            className="pressable shrink-0 rounded-full px-3 py-1 text-[12.5px] font-medium"
                            style={{
                              backgroundColor: promptCategory === cat ? "var(--accent-solid)" : "var(--bg-surface)",
                              color: promptCategory === cat ? "var(--accent-on-solid)" : "var(--text-secondary)",
                            }}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        {filteredPrompts.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setPromptId(p.id);
                              setPromptText(p.text);
                              setActivePanel("none");
                            }}
                            className="pressable hover-card rounded-2xl p-3.5 text-start"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              border: "1px solid var(--border-subtle)",
                            }}
                          >
                            <div className="mb-1 text-[11.5px] font-semibold" style={{ color: "var(--accent-text)" }}>
                              {p.category}
                            </div>
                            <p className="font-journal-serif text-[14.5px] font-medium leading-snug" style={{ color: "var(--text-primary)" }}>
                              {p.text}
                            </p>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {activePanel === "audio" && (
                    <section
                      aria-label="Voice memo recorder"
                      className="space-y-3 rounded-[22px] p-4"
                      style={{
                        backgroundColor: "var(--bg-surface-secondary)",
                        border: "1px solid var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-[16px] font-semibold" style={{ color: "var(--text-primary)" }}>
                            Record a Voice Memo
                          </h3>
                          <p className="text-[13px]" style={{ color: "var(--text-secondary)" }}>
                            Talk freely out loud; saved securely with your entry.
                          </p>
                        </div>
                        <span className="tabular-nums text-[16px] font-semibold" style={{ color: "var(--accent-text)" }}>
                          {formatDuration(recordingSeconds)}
                        </span>
                      </div>

                      <div className="flex h-12 items-center gap-1 rounded-2xl px-3" style={{ backgroundColor: "var(--bg-surface)" }}>
                        {liveBars.map((level, i) => (
                          <span
                            key={i}
                            className="flex-1 rounded-full transition-all duration-75"
                            style={{
                              height: `${Math.max(16, Math.round(level * 100))}%`,
                              backgroundColor: isRecording ? "var(--danger-text)" : "var(--border-control)",
                            }}
                          />
                        ))}
                      </div>

                      {recorderError && (
                        <p className="text-[13px]" style={{ color: "var(--danger-text)" }}>
                          {recorderError}
                        </p>
                      )}

                      <div className="flex items-center justify-center pt-1">
                        {!isRecording ? (
                          <button
                            type="button"
                            onClick={startVoiceRecording}
                            className="pressable inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-semibold text-white"
                            style={{ backgroundColor: "var(--danger-solid)" }}
                          >
                            <Mic size={18} strokeWidth={2.2} absoluteStrokeWidth aria-hidden="true" />
                            Start Recording
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={stopVoiceRecording}
                            className="pressable inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-semibold"
                            style={{
                              backgroundColor: "var(--accent-solid)",
                              color: "var(--accent-on-solid)",
                            }}
                          >
                            <Square size={15} fill="currentColor" aria-hidden="true" />
                            Stop & Attach
                          </button>
                        )}
                      </div>
                    </section>
                  )}

                  {activePanel === "location" && (
                    <section
                      aria-label="Place tag"
                      className="space-y-3 rounded-[22px] p-4"
                      style={{
                        backgroundColor: "var(--bg-surface-secondary)",
                        border: "1px solid var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[16px] font-semibold" style={{ color: "var(--text-primary)" }}>
                          Where are you writing from?
                        </h3>
                        <button
                          type="button"
                          onClick={detectCurrentPlace}
                          className="text-[13px] font-semibold"
                          style={{ color: "var(--accent-text)" }}
                        >
                          Use current coordinates
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_PLACES.map((place) => (
                          <button
                            key={place}
                            type="button"
                            onClick={() => {
                              setLocationLabel(place);
                              setActivePanel("none");
                            }}
                            className="pressable rounded-full px-3 py-1.5 text-[13px] font-medium"
                            style={{
                              backgroundColor: locationLabel === place ? "var(--accent-solid)" : "var(--bg-surface)",
                              color: locationLabel === place ? "var(--accent-on-solid)" : "var(--text-primary)",
                            }}
                          >
                            {place}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={locationLabel}
                          onChange={(e) => setLocationLabel(e.target.value)}
                          placeholder="Type a place, neighborhood, or room…"
                          aria-label="Custom place name"
                          className="flex-1 rounded-xl border px-3 py-2 text-[14.5px]"
                          style={{
                            borderColor: "var(--border-control)",
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--text-primary)",
                          }}
                        />
                        {locationLabel && (
                          <button
                            type="button"
                            onClick={() => setLocationLabel("")}
                            className="pressable rounded-xl px-3 py-2 text-[13px] font-medium"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </section>
                  )}
                </div>
              </div>

              {/* iOS Journal Bottom Floating Capsule Toolbar */}
              <div
                className="safe-bottom border-t px-4 pt-2.5"
                style={{ borderColor: "var(--border-subtle)" }}
                data-base-ui-swipe-ignore=""
              >
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={handlePhotoSelect}
                />
                <div
                  className="mx-auto flex max-w-md items-center justify-around rounded-full px-2 py-1"
                  style={{ backgroundColor: "var(--bg-surface-secondary)" }}
                >
                  <button
                    type="button"
                    onClick={() => setActivePanel(activePanel === "prompt" ? "none" : "prompt")}
                    aria-label="Reflection prompts"
                    aria-pressed={activePanel === "prompt"}
                    className="pressable flex h-11 w-11 items-center justify-center rounded-full"
                    style={{
                      color: activePanel === "prompt" || promptText ? "var(--accent-text)" : "var(--text-secondary)",
                    }}
                  >
                    <Sparkles size={20} strokeWidth={1.9} absoluteStrokeWidth />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (moodValence === null) setMoodValence(0);
                      setActivePanel(activePanel === "mood" ? "none" : "mood");
                    }}
                    aria-label="Log State of Mind"
                    aria-pressed={activePanel === "mood"}
                    className="pressable flex h-11 w-11 items-center justify-center rounded-full"
                    style={{
                      color: activePanel === "mood" || moodValence !== null ? "var(--accent-text)" : "var(--text-secondary)",
                    }}
                  >
                    <SmilePlus size={20} strokeWidth={1.9} absoluteStrokeWidth />
                  </button>

                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    aria-label="Attach photos"
                    className="pressable flex h-11 w-11 items-center justify-center rounded-full"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <ImagePlus size={20} strokeWidth={1.9} absoluteStrokeWidth />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActivePanel(activePanel === "audio" ? "none" : "audio")}
                    aria-label="Record voice memo"
                    aria-pressed={activePanel === "audio" || isRecording}
                    className="pressable flex h-11 w-11 items-center justify-center rounded-full"
                    style={{
                      color: isRecording
                        ? "var(--danger-text)"
                        : activePanel === "audio"
                          ? "var(--accent-text)"
                          : "var(--text-secondary)",
                    }}
                  >
                    <Mic size={20} strokeWidth={1.9} absoluteStrokeWidth />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActivePanel(activePanel === "location" ? "none" : "location")}
                    aria-label="Add location"
                    aria-pressed={activePanel === "location"}
                    className="pressable flex h-11 w-11 items-center justify-center rounded-full"
                    style={{
                      color: activePanel === "location" || locationLabel ? "var(--accent-text)" : "var(--text-secondary)",
                    }}
                  >
                    <MapPin size={20} strokeWidth={1.9} absoluteStrokeWidth />
                  </button>
                </div>
              </div>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Unsaved changes confirmation dialog */}
      <AlertDialog.Root open={confirmDiscardOpen} onOpenChange={setConfirmDiscardOpen}>
        <AlertDialog.Portal>
          <AlertDialog.Backdrop className="ui-modal-backdrop" />
          <AlertDialog.Popup className="ui-modal-popup p-6">
            <AlertDialog.Title className="text-[18px] font-semibold" style={{ color: "var(--text-primary)" }}>
              Discard unsaved changes?
            </AlertDialog.Title>
            <AlertDialog.Description className="mt-2 text-[14.5px]" style={{ color: "var(--text-secondary)" }}>
              Your edits to this entry haven’t been saved yet.
            </AlertDialog.Description>
            <div className="mt-5 flex justify-end gap-2.5">
              <AlertDialog.Close
                className="pressable hover-surface rounded-full px-4 py-2.5 text-[14px] font-semibold"
                style={{
                  backgroundColor: "var(--bg-surface-secondary)",
                  color: "var(--text-primary)",
                }}
              >
                Keep writing
              </AlertDialog.Close>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscardOpen(false);
                  onClose();
                }}
                className="pressable rounded-full px-4 py-2.5 text-[14px] font-semibold text-white"
                style={{ backgroundColor: "var(--danger-solid)" }}
              >
                Discard changes
              </button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Portal>
      </AlertDialog.Root>

      {/* Full-size Photo Lightbox */}
      {lightboxSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photo preview"
          onClick={() => setLightboxSrc(null)}
          className="fixed inset-0 z-[95] flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(10, 9, 16, 0.88)" }}
        >
          <button
            type="button"
            onClick={() => setLightboxSrc(null)}
            aria-label="Close photo preview"
            className="pressable absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <X size={20} strokeWidth={2.2} absoluteStrokeWidth />
          </button>
          <img
            src={lightboxSrc}
            alt="Full journal photo"
            className="max-h-[88dvh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}
    </>
  );
}
