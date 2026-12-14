import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Link, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { SavedLink } from "../types/journal";
import {
  apiCreateSavedLink,
  apiDeleteSavedLink,
  apiListSavedLinks,
} from "../lib/api";
import { isSafeUrl } from "../lib/security";

const STATUS_LABELS: Record<string, string> = {
  want: "Want",
  remember: "Remember",
  got: "Got it",
};

const STATUS_COLORS: Record<string, string> = {
  want: "var(--danger-text)",
  remember: "var(--accent-text)",
  got: "var(--success-text)",
};

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

interface SavedLinksSectionProps {
  links: SavedLink[];
  onLinksChange: (links: SavedLink[]) => void;
}

export function SavedLinksSection({ links, onLinksChange }: SavedLinksSectionProps) {
  const [editing, setEditing] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newSource, setNewSource] = useState("");
  const [newTags, setNewTags] = useState("");
  const [newStatus, setNewStatus] = useState<"want" | "remember" | "got">("want");
  const [adding, setAdding] = useState(false);
  const urlInputRef = useRef<HTMLInputElement>(null);

  const loadLinks = useCallback(async () => {
    try {
      const data = await apiListSavedLinks();
      onLinksChange(data.links);
    } catch {
      // silently ignore; links may already be loaded from sync
    }
  }, [onLinksChange]);

  useEffect(() => {
    loadLinks();
  }, [loadLinks]);

  const handleAdd = async () => {
    if (!newUrl.trim()) return;
    setAdding(true);
    try {
      await apiCreateSavedLink({
        url: newUrl.trim(),
        title: newTitle.trim() || domainOf(newUrl),
        description: newDesc.trim(),
        sourcePlatform: newSource.trim(),
        tags: newTags.split(",").map((t) => t.trim()).filter(Boolean),
        status: newStatus,
      });
      setNewUrl("");
      setNewTitle("");
      setNewDesc("");
      setNewSource("");
      setNewTags("");
      setNewStatus("want");
      setEditing(false);
      toast("Link saved to your scrapbook.");
      const data = await apiListSavedLinks();
      onLinksChange(data.links);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to save link.");
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (linkId: string) => {
    try {
      await apiDeleteSavedLink(linkId);
      toast("Link removed.");
      const data = await apiListSavedLinks();
      onLinksChange(data.links);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to remove link.");
    }
  };

  const handleCopy = async (url: string) => {
    await navigator.clipboard.writeText(url);
    toast("Link copied to clipboard.");
  };

  const statuses: SavedLink["status"][] = ["want", "remember", "got"];

  return (
    <section className="space-y-3 rounded-[22px] p-4 sm:p-5" style={{ backgroundColor: "var(--bg-surface-secondary)", border: "1px solid var(--border-subtle)" }}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold">Saved Links</h3>
        <button
          type="button"
          onClick={() => setEditing(!editing)}
          className="pressable inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold"
          style={{ backgroundColor: "var(--bg-surface)", color: "var(--accent-text)", border: "1px solid var(--border-subtle)" }}
        >
          {editing ? <X size={13} strokeWidth={2} absoluteStrokeWidth /> : <Plus size={13} strokeWidth={2} absoluteStrokeWidth />}
          {editing ? "Done" : "Add link"}
        </button>
      </div>

      {links.length === 0 && (
        <p className="text-[13px] text-center py-4" style={{ color: "var(--text-tertiary)" }}>
          No saved links yet. Paste a URL to start your scrapbook.
        </p>
      )}

      {links.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {links.map((link) => (
            <article
              key={link.id}
              className="pressable group relative rounded-xl p-3 hover-card border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-colors"
              style={{ cursor: "pointer" }}
              onClick={() => {
                if (isSafeUrl(link.url)) window.open(link.url, "_blank", "noopener,noreferrer");
              }}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5">
                  <Link size={13} strokeWidth={1.8} absoluteStrokeWidth style={{ color: "var(--text-tertiary)" }} aria-hidden="true" />
                  <span className="text-[11px] font-medium truncate max-w-[80%]" style={{ color: "var(--text-tertiary)" }}>
                    {domainOf(link.url)}
                  </span>
                </div>
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                  style={{ backgroundColor: "var(--bg-surface-secondary)", color: STATUS_COLORS[link.status] }}
                >
                  {STATUS_LABELS[link.status]}
                </span>
              </div>

              <h4 className="text-[13.5px] font-semibold leading-snug mb-1 line-clamp-2" style={{ color: "var(--text-primary)" }}>
                {link.title || domainOf(link.url)}
              </h4>
              {link.description && (
                <p className="text-[12px] leading-snug mb-2 line-clamp-3" style={{ color: "var(--text-secondary)" }}>
                  {link.description}
                </p>
              )}
              {link.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 mb-3">
                  {link.tags.map((tag) => (
                    <span key={tag} className="rounded-full bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] px-2 py-0.5 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <time className="text-[10px]" style={{ color: "var(--text-tertiary)" }}>
                  {new Date(link.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                </time>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleCopy(link.url); }}
                    className="pressable flex h-7 w-7 items-center justify-center rounded-full text-[10px]"
                    style={{ color: "var(--accent-text)", backgroundColor: "var(--accent-soft)" }}
                    aria-label="Copy link"
                  >
                    <Copy size={12} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleDelete(link.id); }}
                    className="pressable flex h-7 w-7 items-center justify-center rounded-full text-[10px]"
                    style={{ color: "var(--danger-text)", backgroundColor: "var(--danger-soft)" }}
                    aria-label="Delete link"
                  >
                    <Trash2 size={12} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <div className="space-y-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold">URL</label>
              <input
                ref={urlInputRef}
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://example.com/page"
                className="w-full rounded-xl border px-3 py-2 text-[13px]"
                style={{ borderColor: "var(--border-control)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold">Title (optional)</label>
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Page title"
                className="w-full rounded-xl border px-3 py-2 text-[13px]"
                style={{ borderColor: "var(--border-control)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-semibold">Description / why you want it</label>
            <textarea
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              rows={2}
              placeholder="What caught your eye?"
              className="w-full rounded-xl border px-3 py-2 text-[13px]"
              style={{ borderColor: "var(--border-control)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold">Source (e.g. Instagram, TikTok, Pinterest)</label>
              <input
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                placeholder="Instagram"
                className="w-full rounded-xl border px-3 py-2 text-[13px]"
                style={{ borderColor: "var(--border-control)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold">Status</label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as "want" | "remember" | "got")}
                className="w-full rounded-xl border px-3 py-2 text-[13px]"
                style={{ borderColor: "var(--border-control)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
              >
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-semibold">Tags (comma-separated)</label>
            <input
              value={newTags}
              onChange={(e) => setNewTags(e.target.value)}
              placeholder="fashion, tech, wishlist"
              className="w-full rounded-xl border px-3 py-2 text-[13px]"
              style={{ borderColor: "var(--border-control)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleAdd}
              disabled={adding || !newUrl.trim()}
              className="pressable flex-1 rounded-full py-2 text-[13px] font-semibold"
              style={{ backgroundColor: "var(--accent-solid)", color: "var(--accent-on-solid)" }}
            >
              {adding ? "Saving…" : "Save link"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="pressable flex-1 rounded-full py-2 text-[13px] font-semibold"
              style={{ backgroundColor: "var(--bg-surface)", color: "var(--text-primary)", border: "1px solid var(--border-subtle)" }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
