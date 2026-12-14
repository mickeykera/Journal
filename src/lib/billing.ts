import { getApiBaseUrl } from "./api";

async function loadStripe(): Promise<void> {
  if ((window as unknown as { Stripe?: unknown }).Stripe) return;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://js.stripe.com/v3";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Stripe.js"));
    document.head.appendChild(script);
  });
}

export type BillingPlan = "monthly" | "annual" | "lifetime";

export async function startProCheckout(plan: BillingPlan = "monthly"): Promise<void> {
  const base = getApiBaseUrl();
  let res: Response;
  try {
    res = await fetch(`${base}/api/billing/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan }),
    });
  } catch {
    throw new Error("Unable to reach the sync server.");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Checkout session creation failed.");
  }
  const data = await res.json();
  const clientSecret = data.clientSecret as string;
  const checkoutUrl = data.url as string;

  if (checkoutUrl) {
    window.location.href = checkoutUrl;
    return;
  }

  await loadStripe();
  const stripe = (window as unknown as { Stripe?: { redirectToCheckout: (options: { clientSecret: string }) => Promise<{ error?: { message: string } }> } }).Stripe;
  if (!stripe) throw new Error("Stripe failed to load.");
  const { error } = await stripe.redirectToCheckout({ clientSecret });
  if (error) throw new Error(error.message);
}

export async function confirmBilling(plan: BillingPlan) {
  const base = getApiBaseUrl();
  const res = await fetch(`${base}/api/billing/confirm?plan=${encodeURIComponent(plan)}`, {
    headers: { Authorization: `Bearer ${localStorage.getItem("journal_auth_token") || ""}` },
  });
  if (!res.ok) throw new Error("Failed to confirm subscription.");
  return res.json();
}
