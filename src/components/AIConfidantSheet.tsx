import { useCallback, useEffect, useRef, useState } from "react";
import { Drawer } from "@base-ui/react/drawer";
import {
  Ear,
  Heart,
  MessageCircle,
  Send,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { AIMessage } from "../lib/api";
import { apiAIChat } from "../lib/api";

interface AIConfidantSheetProps {
  open: boolean;
  onClose: () => void;
}

export function AIConfidantSheet({ open, onClose }: AIConfidantSheetProps) {
  const [messages, setMessages] = useState<AIMessage[]>([
    {
      role: "assistant",
      content: "Hi, I'm here to listen. Whatever you're going through — big or small — you can share it with me. I won't judge, and what you say stays between us. What's on your mind today?",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const sendMessage = useCallback(async () => {
    const text = input.trim();
    if (!text || sending) return;

    const userMessage: AIMessage = { role: "user", content: text };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setSending(true);
    inputRef.current?.blur();

    try {
      const history = messages.slice(-10);
      const data = await apiAIChat(text, history);
      const assistantMessage: AIMessage = { role: "assistant", content: data.reply };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err: any) {
      const status = err?.status;
      if (status === 403) {
        toast.error("AI Confidant is a Pro feature. Upgrade to unlock.");
      } else {
        toast.error("I'm having trouble responding right now. Try again in a moment.");
      }
      setMessages((prev) => prev.filter((m) => m !== userMessage));
    } finally {
      setSending(false);
    }
  }, [input, sending, messages]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <>
      <Drawer.Root
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) onClose();
        }}
        swipeDirection="down"
        modal
      >
        <Drawer.Portal>
          <Drawer.Backdrop className="drawer-backdrop" />
          <Drawer.Viewport className="drawer-viewport">
            <Drawer.Popup
              className="drawer-popup min-h-[84dvh] md:min-h-[640px]"
              aria-label="AI Confidant — a private space to talk"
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
                <button
                  type="button"
                  onClick={() => onClose()}
                  aria-label="Close confidant"
                  className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <X size={20} strokeWidth={2} absoluteStrokeWidth />
                </button>

                <div className="flex items-center gap-1.5">
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent-text)",
                    }}
                  >
                    <MessageCircle size={16} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                  </div>
                  <div>
                    <Drawer.Title className="text-[16px] font-semibold tracking-[-0.015em]">
                      AI Confidant
                    </Drawer.Title>
                    <Drawer.Description className="text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                      A private space to talk things through
                    </Drawer.Description>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMessages([
                      {
                        role: "assistant",
                        content: "Hi, I'm here to listen. Whatever you're going through — big or small — you can share it with me. I won't judge, and what you say stays between us. What's on your mind today?",
                      },
                    ]);
                    toast("Conversation reset");
                  }}
                  aria-label="Reset conversation"
                  className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <Ear size={17} strokeWidth={1.9} absoluteStrokeWidth />
                </button>
              </header>

              {/* Scrollable conversation */}
              <div ref={scrollRef} className="drawer-scroll flex-1 px-4 py-4 sm:px-6 sm:py-5" data-base-ui-swipe-ignore="">
                <div className="mx-auto max-w-[66ch] space-y-5">
                  {messages.map((msg, idx) => {
                    const isUser = msg.role === "user";
                    const bubbleClass = isUser
                      ? "max-w-[85%] rounded-2xl px-4 py-3 bg-accent-solid text-accent-on-solid rounded-tl-none"
                      : "max-w-[85%] rounded-2xl px-4 py-3 bg-surface-secondary border border-border-subtle text-primary rounded-tr-none";
                    const alignClass = isUser ? "justify-end" : "justify-start";
                    return (
                      <div key={idx} className={`flex ${alignClass}`}>
                        <div className={bubbleClass}>
                          {msg.role === "assistant" && (
                            <div className="mb-2 flex items-center gap-1">
                              <Heart size={12} strokeWidth={1.8} absoluteStrokeWidth style={{ color: "var(--text-secondary)" }} aria-hidden="true" />
                              <span className="text-[10.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                                Confidant
                              </span>
                            </div>
                          )}
                          <p className="text-[15px] leading-[1.55]">{msg.content}</p>
                        </div>
                      </div>
                    );
                  })}

                  {sending && (
                    <div className="flex justify-start">
                      <div
                        className="rounded-2xl border border-border-subtle bg-surface-secondary px-4 py-3 max-w-[60%]"
                      >
                        <div className="flex items-center gap-1">
                          <Heart size={12} strokeWidth={1.8} absoluteStrokeWidth style={{ color: "var(--text-secondary)" }} aria-hidden="true" />
                          <span className="text-[10.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
                            Confidant
                          </span>
                        </div>
                        <div className="flex gap-1.5 mt-2">
                          {[1, 2, 3].map((i) => {
                            const width = 40 + i * 15;
                            return (
                              <div
                                key={i}
                                className="h-2 rounded-full animate-pulse"
                                style={{
                                  backgroundColor: "var(--border-control)",
                                  width: width + "%",
                                }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Message input area */}
              <div className="border-t border-b flex items-center gap-2 px-4 py-3 sm:px-6" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}>
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Share what’s on your heart…"
                  aria-label="Message to AI confidant"
                  disabled={sending}
                  className="flex-1 bg-transparent border border-b-0 rounded-none px-3 py-2 text-[14.5px] focus:outline-none focus:ring-0"
                  style={{ color: "var(--text-primary)", borderColor: "transparent" }}
                />
                <button
                  type="button"
                  onClick={sendMessage}
                  disabled={sending || !input.trim()}
                  className="pressable flex h-9 w-9 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: "var(--accent-solid)",
                    color: "var(--accent-on-solid)",
                    opacity: sending || !input.trim() ? 0.4 : 1,
                    pointerEvents: sending || !input.trim() ? "none" : "auto",
                  }}
                >
                  <Send size={16} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                </button>
              </div>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    </>
  );
}
