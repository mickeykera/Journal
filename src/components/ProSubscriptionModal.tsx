import { useState } from "react";
import { Drawer } from "@base-ui/react/drawer";
import {
  ArrowRight,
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

interface Plan {
  id: "free" | "monthly" | "annual" | "lifetime";
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  lifetimePrice: number;
  description: string;
  featured?: boolean;
  buttonLabel: string;
  stripePlan: BillingPlan | null;
}

const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    monthlyPrice: 0,
    annualPrice: 0,
    lifetimePrice: 0,
    description: "For casual journaling on a single device.",
    buttonLabel: "Current Plan",
    stripePlan: null,
  },
  {
    id: "monthly",
    name: "Pro",
    monthlyPrice: 5,
    annualPrice: 40,
    lifetimePrice: 60,
    description: "Full access to all Pro features.",
    featured: true,
    buttonLabel: "Choose Pro",
    stripePlan: "monthly",
  },
];

const BILLING_PERIODS = ["monthly", "annual"] as const;

export function ProSubscriptionModal({ open, onClose }: ProSubscriptionModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<Plan["id"]>("monthly");
  const [billingPeriod, setBillingPeriod] = useState<"monthly" | "annual">("monthly");
  const [processing, setProcessing] = useState(false);

  const getPlanPrice = (plan: Plan, period: "monthly" | "annual") => {
    if (plan.id === "free") return { price: "$0", period: "/month" };
    if (period === "monthly") return { price: `$${plan.monthlyPrice}`, period: "/month" };
    return { price: `$${plan.annualPrice}`, period: "/year" };
  };

  const handleSubscribe = (plan: Plan) => {
    if (plan.id === "free") {
      toast.info("You're already on the Free plan.");
      return;
    }
    setProcessing(true);
    const stripePlan = billingPeriod === "monthly" ? "monthly" : "annual";
    startProCheckout(stripePlan).catch((err: any) => {
      setProcessing(false);
      toast.error(err?.message || "Checkout failed.");
    });
  };

  const handleLifetimeSubscribe = () => {
    setProcessing(true);
    startProCheckout("lifetime").catch((err: any) => {
      setProcessing(false);
      toast.error(err?.message || "Checkout failed.");
    });
  };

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
              className="drawer-popup w-full max-w-4xl"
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

                  {/* Billing period toggle */}
                  <div className="flex items-center justify-center gap-3">
                    <span className="text-[13px] font-medium" style={{ color: "var(--text-secondary)" }}>
                      Billing
                    </span>
                    <div className="flex h-9 rounded-full bg-surface-secondary p-0.5" style={{ border: "1px solid var(--border-subtle)" }}>
                      {BILLING_PERIODS.map((period) => (
                        <button
                          key={period}
                          type="button"
                          onClick={() => setBillingPeriod(period)}
                          aria-pressed={billingPeriod === period}
                          className={`pressable flex items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-all ${
                            billingPeriod === period
                              ? "bg-accent-solid text-accent-on-solid shadow-sm"
                              : "text-secondary hover:text-primary"
                          }`}
                        >
                          {period === "monthly" ? "Monthly" : "Annual"}
                          {period === "annual" && (
                            <span className="text-[10px] font-bold uppercase" style={{ color: "var(--accent-on-solid)" }}>
                              Save 33%
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Plan cards - horizontal */}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {PLANS.map((plan) => {
                      const isSelected = selectedPlan === plan.id;
                      const isFree = plan.id === "free";
                      const { price, period } = getPlanPrice(plan, billingPeriod);
                      const savings = plan.id === "monthly" && billingPeriod === "annual"
                        ? Math.round((1 - plan.annualPrice / (plan.monthlyPrice * 12)) * 100)
                        : 0;

                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setSelectedPlan(plan.id)}
                          aria-pressed={isSelected}
                          className={`flex flex-col gap-3 rounded-[22px] p-4 transition-all relative ${
                            isSelected
                              ? "ring-2 ring-offset-1 ring-accent-solid bg-accent-soft/10 border border-accent-solid"
                              : "bg-surface-secondary border border-border-subtle hover:border-accent-soft/50"
                          }`}
                        >
                          {plan.featured && (
                            <div className="absolute -top-2 left-1/2 -translate-x-1/2">
                              <span className="flex items-center gap-1 rounded-full px-2 py-0.5" style={{ backgroundColor: "var(--accent-solid)" }}>
                                <Sparkles size={10} strokeWidth={2} absoluteStrokeWidth style={{ color: "var(--accent-on-solid)" }} />
                                <span className="text-[10px] font-bold" style={{ color: "var(--accent-on-solid)" }}>
                                  Popular
                                </span>
                              </span>
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-3 pt-4">
                            <div>
                              <div className="flex items-baseline gap-1">
                                <span className="text-[28px] font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
                                  {price}
                                </span>
                                <span className="text-[13px]" style={{ color: "var(--text-secondary)" }}>
                                  {period}
                                </span>
                              </div>
                              <div className="mt-1 text-[16px] font-semibold" style={{ color: "var(--text-primary)" }}>
                                {plan.name}
                              </div>
                              <p className="mt-1 text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                                {plan.description}
                              </p>
                              {savings > 0 && (
                                <p className="mt-2 text-[11px] font-semibold" style={{ color: "var(--accent-text)" }}>
                                  Save ~{savings}% vs monthly
                                </p>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSubscribe(plan);
                            }}
                            disabled={processing || isFree}
                            className={`pressable flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[13.5px] font-semibold disabled:opacity-50 mt-auto ${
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

                  {/* Lifetime plan - full width below */}
                  <div className="rounded-[22px] p-4 border border-border-subtle bg-surface-secondary" style={{ backgroundColor: "var(--bg-surface-secondary)" }}>
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div
                          className="flex h-12 w-12 items-center justify-center rounded-xl"
                          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-text)" }}
                        >
                          <Crown size={20} strokeWidth={2} absoluteStrokeWidth />
                        </div>
                        <div>
                          <div className="flex items-baseline gap-2">
                            <span className="text-[24px] font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
                              $60
                            </span>
                            <span className="text-[13px]" style={{ color: "var(--text-secondary)" }}>
                              one-time
                            </span>
                          </div>
                          <div className="mt-1 text-[16px] font-semibold" style={{ color: "var(--text-primary)" }}>
                            Pro Lifetime
                          </div>
                          <p className="mt-1 text-[12.5px]" style={{ color: "var(--text-secondary)" }}>
                            Pay once, keep Pro forever. No recurring charges.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleLifetimeSubscribe}
                        disabled={processing}
                        className="pressable shrink-0 flex items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-[13.5px] font-semibold disabled:opacity-50 bg-accent-solid text-accent-on-solid"
                      >
                        {processing ? (
                          <>
                            <span className="flex h-3.5 w-3.5 rounded-full animate-spin" style={{ border: "2px solid currentColor", borderRightColor: "transparent" }} />
                            <span className="text-[12px]">Processing…</span>
                          </>
                        ) : (
                          <>
                            Get Lifetime Access
                            <ArrowRight size={13} strokeWidth={2} absoluteStrokeWidth />
                          </>
                        )}
                      </button>
                    </div>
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