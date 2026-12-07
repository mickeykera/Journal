import { useMemo, useState } from "react";
import { Drawer } from "@base-ui/react/drawer";
import { ArrowRight, Shuffle, Sparkles, X } from "lucide-react";
import type { ReflectionPrompt } from "../types/journal";
import { REFLECTION_PROMPTS } from "../data/prompts";

interface ReflectionsDrawerProps {
  open: boolean;
  onClose: () => void;
  onStartFromPrompt: (prompt: ReflectionPrompt) => void;
}

const CATEGORIES = ["All", ...Array.from(new Set(REFLECTION_PROMPTS.map((p) => p.category)))];

export function ReflectionsDrawer({ open, onClose, onStartFromPrompt }: ReflectionsDrawerProps) {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [featuredIndex, setFeaturedIndex] = useState(0);

  const items = useMemo(() => {
    if (selectedCategory === "All") return REFLECTION_PROMPTS;
    return REFLECTION_PROMPTS.filter((p) => p.category === selectedCategory);
  }, [selectedCategory]);

  const featured = items[featuredIndex % items.length] || REFLECTION_PROMPTS[0];

  return (
    <Drawer.Root open={open} onOpenChange={(next) => !next && onClose()} swipeDirection="down" modal>
      <Drawer.Portal>
        <Drawer.Backdrop className="drawer-backdrop" />
        <Drawer.Viewport className="drawer-viewport">
          <Drawer.Popup className="drawer-popup" aria-label="Reflection prompts">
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
                  Reflections
                </Drawer.Title>
                <Drawer.Description className="text-[13px]" style={{ color: "var(--text-secondary)" }}>
                  Gentle starting points when feelings are hard to put into words
                </Drawer.Description>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close reflections"
                className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
                style={{ color: "var(--text-secondary)" }}
              >
                <X size={20} strokeWidth={2} absoluteStrokeWidth />
              </button>
            </header>

            <div className="drawer-scroll flex-1 space-y-5 px-5 py-5 safe-bottom" data-base-ui-swipe-ignore="">
              {/* Spotlight Prompt Card */}
              <div
                className="rounded-[22px] p-5"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent-soft-text)",
                }}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold">
                    <Sparkles size={14} strokeWidth={2} absoluteStrokeWidth />
                    {featured.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFeaturedIndex((n) => n + 1)}
                    className="pressable inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-semibold"
                    style={{ backgroundColor: "var(--bg-surface)", color: "var(--accent-text)" }}
                  >
                    <Shuffle size={13} strokeWidth={2} absoluteStrokeWidth />
                    Another
                  </button>
                </div>

                <p className="font-journal-serif text-[20px] font-medium leading-snug">
                  {featured.text}
                </p>
                <p className="mt-2 text-[13.5px] opacity-85">{featured.hint}</p>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartFromPrompt(featured);
                  }}
                  className="pressable hover-accent mt-4 inline-flex items-center gap-2 rounded-full py-2.5 ps-4 pe-3.5 text-[14px] font-semibold"
                  style={{
                    backgroundColor: "var(--accent-solid)",
                    color: "var(--accent-on-solid)",
                  }}
                >
                  Write about this
                  <ArrowRight size={15} strokeWidth={2.2} absoluteStrokeWidth />
                </button>
              </div>

              {/* Category filter chips */}
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
                {CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        setFeaturedIndex(0);
                      }}
                      className="pressable shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold"
                      style={{
                        backgroundColor: active ? "var(--accent-solid)" : "var(--bg-surface-secondary)",
                        color: active ? "var(--accent-on-solid)" : "var(--text-secondary)",
                      }}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {/* Prompt Cards */}
              <div className="grid gap-3 sm:grid-cols-2">
                {items.map((prompt) => (
                  <button
                    key={prompt.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartFromPrompt(prompt);
                    }}
                    className="pressable hover-card flex flex-col justify-between rounded-[20px] p-4 text-start"
                    style={{
                      backgroundColor: "var(--bg-surface-secondary)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div>
                      <div className="mb-1.5 text-[12px] font-semibold" style={{ color: "var(--accent-text)" }}>
                        {prompt.category}
                      </div>
                      <p className="font-journal-serif text-[16px] font-medium leading-snug" style={{ color: "var(--text-primary)" }}>
                        {prompt.text}
                      </p>
                      <p className="mt-1.5 text-[13px] leading-snug" style={{ color: "var(--text-secondary)" }}>
                        {prompt.hint}
                      </p>
                    </div>
                    <div
                      className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold"
                      style={{ color: "var(--accent-text)" }}
                    >
                      Start writing <ArrowRight size={14} strokeWidth={2} absoluteStrokeWidth />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
