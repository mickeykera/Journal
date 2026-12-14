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

export async function startProCheckout(): Promise<void> {
  const base = getApiBaseUrl();
  let res: Response;
  try {
    res = await fetch(`${base}/api/billing/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan: "pro" }),
    });
  } catch {
    throw new Error("Unable to reach the sync server.");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Checkout session creation failed.");
  }
  const { clientSecret } = await res.json();
  await loadStripe();
  const stripe = (window as unknown as { Stripe?: { redirectToCheckout: (options: { clientSecret: string }) => Promise<{ error?: { message: string } }> } }).Stripe;
  if (!stripe) throw new Error("Stripe failed to load.");
  const { error } = await stripe.redirectToCheckout({ clientSecret });
  if (error) throw new Error(error.message);
}
