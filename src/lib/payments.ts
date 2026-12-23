import "server-only";
import { createHitpayRequest, findHitpayPayment, hitpayConfigured } from "./hitpay";
import { createCheckoutSession, findPaidPayment, paymongoConfigured } from "./paymongo";
import { createPracticeOrder, findPracticePayment, isPracticeId, practicePay } from "./practice-pay";

export interface LineItem {
  name: string;
  amount: number; // pesos
  quantity: number;
}

export interface CheckoutOptions {
  reference: string;
  lineItems: LineItem[];
  customer: { name: string; email?: string; phone: string };
  successUrl: string;
  cancelUrl: string;
  description: string;
}

export interface PaidPayment {
  id: string;
  method?: string;
  fee: number | null;
}

export const paymentsConfigured = hitpayConfigured || paymongoConfigured || practicePay;

/** Starts a payment with whichever provider has a key. Spread `payment` into the payments row. */
export async function startCheckout(opts: CheckoutOptions) {
  const [provider, start] = hitpayConfigured ? (["hitpay", createHitpayRequest] as const) : practicePay ? (["practice", createPracticeOrder] as const) : (["paymongo", createCheckoutSession] as const);
  const { id, checkoutUrl } = await start(opts);
  return { checkoutUrl, payment: { provider, provider_checkout_id: id } };
}

/** Asks the provider that took a checkout whether it was paid, even if new bookings now use another one. */
export async function findPayment(provider: string, checkoutId: string): Promise<PaidPayment | undefined> {
  if (isPracticeId(checkoutId)) return findPracticePayment(checkoutId);
  return provider === "hitpay" ? findHitpayPayment(checkoutId) : findPaidPayment(checkoutId);
}
