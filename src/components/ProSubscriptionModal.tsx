import { useState } from "react";
import { Drawer } from "@base-ui/react/drawer";
import {
  ArrowRight,
  Check,
  Crown,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { startProCheckout } from "../lib/billing";
import type { BillingPlan } from "../lib/billing";

interface ProSubscriptionModalProps {
  open: boolean;
  onClose: () => void;
}

const PRO_FEATURES = [
  "AI Confidant — talk things through anytime",
  "Cross-device sync across all your devices",
  "Unlimited journal entries and attachments",
  "Advanced insights and streak tracking",
  "Priority customer support",
];

interface Plan {
  id: "free" | "monthly" | "annual" | "lifetime";
  name: string;
  price: string;
  period: string;
  description: string;
  featured?: boolean;
  proOnly?: boolean;
  buttonLabel: string;
  stripePlan: BillingPlan | null;
}

const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    period: "/month",
    description: "For casual journaling on a single device.",
    buttonLabel: "Already on Free",
    stripePlan: null,
  },
  {
    id: "monthly",
    name: "Pro Monthly",
    price: "$5",
    period: "/month",
    description: "Flexible Pro access, cancel anytime.",
    buttonLabel: "Choose Monthly",
    stripePlan: "monthly",
  },
  {
    id: "annual",
    name: "Pro Annual",
    price: "$40",
    period: "/year",
    description: "Best value — save ~33% vs monthly.",
    featured: true,
    buttonLabel: "Choose Annual",
    stripePlan: "annual",
  },
  {
    id: "lifetime",
    name: "Pro Lifetime",
    price: "$60",
    period: "one-time",
    description: "Pay once, keep Pro forever.",
    buttonLabel: "Choose Lifetime",
    stripePlan: "lifetime",
  },
];

export function ProSubscriptionModal({ open, onClose }: ProSubscriptionModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<Plan["id"]>("monthly");
  const [processing, setProcessing] = useState(false);

  return (
    <>
      <Drawer.Root
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) onClose();
        }}
        modal
      >
        <Drawer.Portal>
          <Drawer.Backdrop className="drawer-backdrop" />
          <Drawer.Viewport className="drawer-viewport">
            <Drawer.Popup
              className="drawer-popup w-full max-w-2xl md:max-w-[600px]"
              aria-label="Choose your plan"
            >
              {/* Drag indicator */}
              <div className="flex justify-center pt-2.5 pb-1 md:hidden">
                <span
                  aria-hidden="true"
                  className="h-1 w-10 rounded-full"
                  style={{ backgroundColor: "var(--border-control)" }}
                />
              </div>

              {/* Header */}
              <header
                className="flex items-center justify-between border-b px-5 py-4 sm:px-6"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <Drawer.Title className="text-[19px] font-semibold tracking-[-0.015em]">
                  Choose Your Plan
                </Drawer.Title>
                <Drawer.Description className="sr-only">
                  Select a subscription tier for Journal Pro
                </Drawer.Description>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close plan picker"
                  className="pressable hover-surface flex h-10 w-10 items-center justify-center rounded-full"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <X size={20} strokeWidth={2} absoluteStrokeWidth />
                </button>
              </header>

              <div className="drawer-scroll flex-1 min-h-0 px-5 py-5 sm:px-6 sm:py-6" data-base-ui-swipe-ignore="">
                <div className="space-y-5">
                  {/* Current plan notice */}
                  <div
                    className="rounded-[22px] p-4"
                    style={{
                      backgroundColor: "var(--bg-surface-secondary)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center gap-2.5 mb-3">
                      <Crown size={16} strokeWidth={2} absoluteStrokeWidth style={{ color: "var(--text-secondary)" }} />
                      <h3 className="text-[14px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                        You're on the Free plan
                      </h3>
                    </div>
                    <p className="text-[13.5px]" style={{ color: "var(--text-secondary)" }}>
                      Upgrade to Pro to unlock the AI Confidant, cross-device sync, unlimited entries, and more.
                    </p>
                  </div>

                  {/* Plan cards */}
                  <div className="space-y-3">
                    {PLANS.map((plan) => {
                      const isSelected = selectedPlan === plan.id;
                      const isFree = plan.id === "free";
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setSelectedPlan(plan.id)}
                          aria-pressed={isSelected}
                          className={`flex flex-col gap-3 rounded-[22px] p-4 transition-all ${
                            isSelected
                              ? "ring-2 ring-offset-1 ring-accent-solid bg-accent-soft/10 border border-accent-solid"
                              : "bg-surface-secondary border border-border-subtle hover:border-accent-soft/50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="flex items-baseline gap-1">
                                <span className="text-[24px] font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
                                  {plan.price}
                                </span>
                                <span className="text-[13px]" style={{ color: "var(--text-secondary)" }}>
                                  {plan.period}
                                </span>
                              </div>
                              <div className="mt-1 text-[16px] font-semibold" style={{ color: "var(--text-primary)" }}>
                                {plan.name}
                              </div>
                              <p className="mt-1 text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                                {plan.description}
                              </p>
                            </div>
                            {plan.featured && (
                              <div className="flex h-7 items-center gap-1 rounded-full px-2" style={{ backgroundColor: "var(--accent-solid)" }}>
                                <Sparkles size={11} strokeWidth={2} absoluteStrokeWidth style={{ color: "var(--accent-on-solid)" }} />
                                <span className="text-[11px] font-bold" style={{ color: "var(--accent-on-solid)" }}>
                                  Popular
                                </span>
                              </div>
                            )}
                          </div>

                          {isSelected && (
                            <div className="border-t border-border-subtle pt-3 space-y-2">
                              <p className="text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                                What you&rsquo;ll get:
                              </p>
                              <div className="space-y-1">
                                {PRO_FEATURES.map((f) => (
                                  <div key={f} className="flex items-center gap-2">
                                    <Check size={13} strokeWidth={2} absoluteStrokeWidth style={{ color: "var(--accent-text)" }} />
                                    <span className="text-[13px]" style={{ color: "var(--text-primary)" }}>
                                      {f}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isFree) {
                                toast.info("You're already on the Free plan.");
                                return;
                              }
                              setProcessing(true);
                              startProCheckout(plan.stripePlan!).catch((err: any) => {
                                setProcessing(false);
                                toast.error(err?.message || "Checkout failed.");
                              });
                            }}
                            disabled={processing || isFree}
                            className={`pressable flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[13.5px] font-semibold disabled:opacity-50 ${
                              processing || isFree
                                ? "bg-surface border border-border-subtle text-tertiary"
                                : plan.featured
                                ? "bg-accent-solid text-accent-on-solid"
                                : "bg-surface text-primary border border-border-subtle"
                            }`}
                          >
                            {processing ? (
                              <>
                                <span className="flex h-3.5 w-3.5 rounded-full animate-spin" style={{ border: "2px solid currentColor", borderRightColor: "transparent" }} />
                                <span className="text-[12px]">Processing…</span>
                              </>
                            ) : (
                              <>
                                {plan.buttonLabel}
                                <ArrowRight size={13} strokeWidth={2} absoluteStrokeWidth />
                              </>
                            )}
                          </button>
                        </button>
                      );
                    })}
                  </div>

                  {/* Feature comparison */}
                  <div className="border-t border-border-subtle pt-4 space-y-3">
                    <h3 className="text-[12px] font-semibold tracking-wider uppercase" style={{ color: "var(--text-secondary)" }}>
                      Free vs Pro
                    </h3>
                    <div className="space-y-2">
                      {[
                        { label: "Local entries on this device", free: true, pro: true },
                        { label: "Mood & feeling tracking", free: true, pro: true },
                        { label: "Entry export (JSON/Markdown)", free: true, pro: true },
                        { label: "AI Confidant chat", free: false, pro: true },
                        { label: "Cross-device sync", free: false, pro: true },
                        { label: "Unlimited entries & attachments", free: false, pro: true },
                        { label: "Advanced insights & streaks", free: false, pro: true },
                        { label: "Priority support", free: false, pro: true },
                      ].map((row) => (
                        <div key={row.label} className="flex items-center justify-between gap-4 text-[12.5px]">
                          <span style={{ color: "var(--text-secondary)" }}>{row.label}</span>
                          <div className="flex items-center gap-2">
                            <span className={`text-[10px] ${row.free ? "text-accent-text" : "text-tertiary"}`}>
                              {row.free ? "Included" : "—"}
                            </span>
                            <span className={`text-[10px] ${row.pro ? "text-accent-text" : "text-tertiary"}`}>
                              {row.pro ? "Included" : "—"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    </>
  );
}
