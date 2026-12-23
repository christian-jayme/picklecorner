import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { CheckoutOptions, PaidPayment } from "./payments";
import { VENUE } from "./venue";

/** HitPay hosted checkout: https://docs.hitpayapp.com/apis/guide/quickstarts/philippines */
const API = process.env.HITPAY_LIVE === "1" ? "https://api.hit-pay.com/v1" : "https://api.sandbox.hit-pay.com/v1";

export const hitpayConfigured = Boolean(process.env.HITPAY_API_KEY);

/** HitPay's names for the methods we offer. Maya users pay by scanning the QR Ph code. */
const METHODS: Record<string, string> = { qrph_netbank: "qrph", gcash: "gcash", card_cybersource: "card", card: "card" };
const OFFERED = ["qrph_netbank", "gcash", "card_cybersource"];

const headers = () => ({ "X-BUSINESS-API-KEY": process.env.HITPAY_API_KEY ?? "", "X-Requested-With": "XMLHttpRequest", Accept: "application/json" });

export async function createHitpayRequest(opts: CheckoutOptions) {
  const total = opts.lineItems.reduce((sum, i) => sum + i.amount * i.quantity, 0);
  const body = new URLSearchParams({
    amount: total.toFixed(2),
    currency: "PHP",
    purpose: opts.lineItems.map((i) => (i.quantity > 1 ? `${i.name} × ${i.quantity}` : i.name)).join(", ").slice(0, 255),
    reference_number: opts.reference,
    name: opts.customer.name,
    phone: opts.customer.phone.replace(/^0/, "+63"),
    redirect_url: opts.successUrl,
    // The link closes when the court is released, so nobody pays for a slot they've lost
    expires_after: `${VENUE.holdMinutes} mins`,
    send_sms: "false",
    send_email: String(Boolean(opts.customer.email)),
  });
  if (opts.customer.email) body.set("email", opts.customer.email);
  for (const method of OFFERED) body.append("payment_methods[]", method);
  const res = await fetch(`${API}/payment-requests`, { method: "POST", headers: headers(), body });
  if (!res.ok) throw new Error(`HitPay checkout failed (${res.status}): ${await res.text()}`);
  const json = await res.json();
  return { id: json.id as string, checkoutUrl: json.url as string };
}

/** The payment that cleared on a request, straight from HitPay. Undefined while it's unpaid. */
export async function findHitpayPayment(requestId: string): Promise<PaidPayment | undefined> {
  const res = await fetch(`${API}/payment-requests/${encodeURIComponent(requestId)}`, { headers: headers(), cache: "no-store" });
  if (!res.ok) throw new Error(`HitPay lookup failed (${res.status}): ${await res.text()}`);
  const request: { status?: string; payments?: { id: string; status?: string; payment_type?: string; fees?: string | null }[] } = await res.json();
  if (request.status !== "completed") return;
  const paid = request.payments?.find((p) => p.status === "succeeded");
  if (!paid) return;
  return { id: paid.id, method: METHODS[paid.payment_type ?? ""], fee: paid.fees != null ? Number(paid.fees) : null };
}

/** `Hitpay-Signature` is the HMAC-SHA256 of the raw body, keyed with that webhook's own salt. */
export function verifyHitpaySignature(rawBody: string, given: string | null) {
  const salt = process.env.HITPAY_WEBHOOK_SALT;
  if (!salt || !given) return false;
  const expected = Buffer.from(createHmac("sha256", salt).update(rawBody).digest("hex"));
  const actual = Buffer.from(given);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
