import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createPracticeOrder, getPracticeOrder, isPracticeId, practicePay } from "./practice-pay";

/** PayMongo hosted checkout: https://docs.paymongo.com/docs/payment-channels-hosted-checkout */
const API = "https://api.paymongo.com/v1";

export const paymongoConfigured = Boolean(process.env.PAYMONGO_SECRET_KEY) || practicePay;

function authHeader() {
  return "Basic " + Buffer.from(`${process.env.PAYMONGO_SECRET_KEY}:`).toString("base64");
}

export interface LineItem {
  name: string;
  amount: number; // pesos
  quantity: number;
}

export async function createCheckoutSession(opts: {
  reference: string;
  lineItems: LineItem[];
  customer: { name: string; email?: string; phone: string };
  successUrl: string;
  cancelUrl: string;
  description: string;
}) {
  if (practicePay) return createPracticeOrder({ reference: opts.reference, items: opts.lineItems, successUrl: opts.successUrl, cancelUrl: opts.cancelUrl });
  const res = await fetch(`${API}/checkout_sessions`, {
    method: "POST",
    headers: { Authorization: authHeader(), "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      data: {
        attributes: {
          reference_number: opts.reference,
          description: opts.description,
          line_items: opts.lineItems.map((li) => ({
            name: li.name,
            amount: Math.round(li.amount * 100), // centavos
            currency: "PHP",
            quantity: li.quantity,
          })),
          payment_method_types: ["qrph", "gcash", "paymaya", "card"],
          billing: { name: opts.customer.name, email: opts.customer.email, phone: opts.customer.phone },
          send_email_receipt: Boolean(opts.customer.email),
          show_line_items: true,
          success_url: opts.successUrl,
          cancel_url: opts.cancelUrl,
        },
      },
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`PayMongo checkout failed (${res.status}): ${body}`);
  }
  const json = await res.json();
  return { id: json.data.id as string, checkoutUrl: json.data.attributes.checkout_url as string };
}

/** The payment that cleared on a checkout, straight from PayMongo. Undefined while it's unpaid. */
export async function findPaidPayment(sessionId: string) {
  if (isPracticeId(sessionId)) {
    const method = getPracticeOrder(sessionId)?.paidWith;
    return method ? { id: sessionId, method, fee: null } : undefined;
  }
  const res = await fetch(`${API}/checkout_sessions/${encodeURIComponent(sessionId)}`, { headers: { Authorization: authHeader(), Accept: "application/json" }, cache: "no-store" });
  if (!res.ok) throw new Error(`PayMongo lookup failed (${res.status}): ${await res.text()}`);
  const payments: { id: string; attributes?: { status?: string; fee?: number; source?: { type?: string } } }[] = (await res.json()).data?.attributes?.payments ?? [];
  const paid = payments.find((p) => p.attributes?.status === "paid");
  if (!paid) return;
  return { id: paid.id, method: paid.attributes?.source?.type, fee: paid.attributes?.fee != null ? paid.attributes.fee / 100 : null };
}

/**
 * Verify the `Paymongo-Signature` header: "t=<ts>,te=<test sig>,li=<live sig>".
 * Signature = HMAC-SHA256(`${t}.${rawBody}`, webhook secret).
 */
export function verifyWebhookSignature(rawBody: string, header: string | null) {
  const secret = process.env.PAYMONGO_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=") as [string, string]));
  const expected = createHmac("sha256", secret).update(`${parts.t}.${rawBody}`).digest("hex");
  const given = parts.li || parts.te;
  if (!given || given.length !== expected.length) return false;
  // Reject stale events (> 5 minutes) to limit replay
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}
