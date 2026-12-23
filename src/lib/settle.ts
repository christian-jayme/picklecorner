import "server-only";
import { findPayment } from "./payments";
import { supabaseAdmin } from "./supabase/server";

const METHODS = ["qrph", "gcash", "paymaya", "card"];

export type Settled = { outcome: "paid" | "pending" | "taken"; group: string };

/**
 * Asks the payment provider whether a checkout was paid and, if it was, confirms the booking. This is the ONLY
 * place an online booking becomes "confirmed". The webhook and the page players return to both call
 * it, so it's safe to repeat. Returns null when the checkout isn't one of ours.
 */
export async function settleCheckout(by: { session: string } | { group: string }): Promise<Settled | null> {
  const db = supabaseAdmin();
  const query = db.from("payments").select("id, status, checkout_group, provider, provider_checkout_id");
  const { data: row, error } = await ("session" in by ? query.eq("provider_checkout_id", by.session) : query.eq("checkout_group", by.group)).maybeSingle();
  if (error) throw new Error(`Could not read the payment: ${error.message}`);
  if (!row?.provider_checkout_id) return null;
  const group: string = row.checkout_group;

  if (row.status === "pending") {
    const paid = await findPayment(row.provider, row.provider_checkout_id);
    if (!paid) return { outcome: "pending", group };
    const { error: payErr } = await db
      .from("payments")
      .update({
        status: "paid",
        provider_payment_id: paid.id,
        method: METHODS.includes(paid.method ?? "") ? paid.method : null,
        fee: paid.fee,
        paid_at: new Date().toISOString(),
      })
      .eq("id", row.id)
      .eq("status", "pending");
    if (payErr) throw new Error(`Could not record the payment: ${payErr.message}`);
  } else if (row.status !== "paid") {
    return { outcome: "paid", group }; // refunded since, nothing left to confirm
  }

  const { data: owed, error: owedErr } = await db.from("audit_log").select("id").eq("action", "refund_needed").eq("entity", "checkout_group").eq("entity_id", group);
  if (owedErr) throw new Error(`Could not check refunds: ${owedErr.message}`);
  if (owed.length) return { outcome: "taken", group };

  // "expired" is included for players who paid just after the hold lapsed. If someone else has the
  // slot by then, the exclusion constraint rejects this and the payment has to be refunded.
  const { error: bookErr } = await db
    .from("bookings")
    .update({ status: "confirmed", hold_expires_at: null })
    .eq("checkout_group", group)
    .in("status", ["held", "pending_payment", "expired"]);
  if (bookErr?.code === "23P01") {
    console.error("PAID BUT SLOT TAKEN: refund needed for checkout group", group);
    const { error: logErr } = await db.from("audit_log").insert({ action: "refund_needed", entity: "checkout_group", entity_id: group });
    if (logErr) throw new Error(`Could not record the refund: ${logErr.message}`);
    return { outcome: "taken", group };
  }
  if (bookErr) throw new Error(`Could not confirm the booking: ${bookErr.message}`);
  // TODO: send confirmation email + SMS with booking QR
  return { outcome: "paid", group };
}
