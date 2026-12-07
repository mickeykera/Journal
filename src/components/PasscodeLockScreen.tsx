import { useCallback, useEffect, useState } from "react";
import { Delete, Lock } from "lucide-react";

interface PasscodeLockScreenProps {
  displayName?: string;
  onVerify: (pin: string) => Promise<boolean>;
  onSignOut: () => Promise<void>;
}

export function PasscodeLockScreen({ displayName, onVerify, onSignOut }: PasscodeLockScreenProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const submitDigit = useCallback(
    async (digit: string) => {
      if (checking || pin.length >= 4) return;
      const next = pin + digit;
      setPin(next);
      setError(null);
      if (next.length === 4) {
        setChecking(true);
        const ok = await onVerify(next);
        setChecking(false);
        if (!ok) {
          setError("Incorrect passcode. Try again.");
          setPin("");
        }
      }
    },
    [checking, pin, onVerify]
  );

  const backspace = useCallback(() => {
    setPin((prev) => prev.slice(0, -1));
    setError(null);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        submitDigit(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        backspace();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [submitDigit, backspace]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Journal locked"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 py-10"
      style={{
        backgroundColor: "var(--bg-canvas)",
      }}
    >
      <div className="w-full max-w-[320px] text-center">
        <div
          className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[20px]"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent-text)",
          }}
        >
          <Lock size={28} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
        </div>

        <h1 className="display-title text-[24px] font-bold">Journal Locked</h1>
        <p className="mt-1.5 text-[14px]" style={{ color: "var(--text-secondary)" }}>
          {displayName ? `Enter ${displayName}’s 4-digit passcode` : "Enter your 4-digit passcode"}
        </p>

        {/* 4 PIN dots */}
        <div className="my-7 flex items-center justify-center gap-4" aria-live="polite">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <span
                key={idx}
                className="h-3.5 w-3.5 rounded-full transition-all duration-150"
                style={{
                  backgroundColor: filled ? "var(--accent-solid)" : "transparent",
                  border: `2px solid ${filled ? "var(--accent-solid)" : "var(--border-control)"}`,
                  transform: filled ? "scale(1.1)" : "scale(1)",
                }}
              />
            );
          })}
        </div>

        {error && (
          <p role="alert" className="mb-4 text-[13.5px] font-medium" style={{ color: "var(--danger-text)" }}>
            {error}
          </p>
        )}

        {/* Numeric keypad */}
        <div className="mx-auto grid max-w-[260px] grid-cols-3 gap-3.5">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => submitDigit(digit)}
              disabled={checking}
              className="pressable hover-surface tabular-nums flex h-16 w-16 items-center justify-center justify-self-center rounded-full text-[24px] font-medium"
              style={{
                backgroundColor: "var(--bg-surface)",
                border: "1px solid var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {digit}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => submitDigit("0")}
            disabled={checking}
            className="pressable hover-surface tabular-nums flex h-16 w-16 items-center justify-center justify-self-center rounded-full text-[24px] font-medium"
            style={{
              backgroundColor: "var(--bg-surface)",
              border: "1px solid var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            0
          </button>
          <button
            type="button"
            onClick={backspace}
            aria-label="Delete last digit"
            className="pressable hover-surface flex h-16 w-16 items-center justify-center justify-self-center rounded-full"
            style={{ color: "var(--text-secondary)" }}
          >
            <Delete size={22} strokeWidth={1.8} absoluteStrokeWidth />
          </button>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="mt-8 text-[13.5px] font-medium hover:underline"
          style={{ color: "var(--text-secondary)" }}
        >
          Sign out and switch account
        </button>
      </div>
    </div>
  );
}
