import { NextResponse } from "next/server";
import { verifyWebhookSignature } from "@/lib/paymongo";
import { supabaseAdmin, supabaseConfigured } from "@/lib/supabase/server";

const METHODS = ["qrph", "gcash", "paymaya", "card"];

/**
 * PayMongo webhook. The ONLY place a booking becomes "confirmed".
 * Register this URL in PayMongo for `checkout_session.payment.paid`.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("paymongo-signature"))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  const event = JSON.parse(raw);
  const eventId: string = event?.data?.id;
  const type: string = event?.data?.attributes?.type;
  const session = event?.data?.attributes?.data;

  if (!eventId || !type) return NextResponse.json({ error: "malformed event" }, { status: 400 });
  if (!supabaseConfigured) return NextResponse.json({ error: "no database" }, { status: 503 });
  const db = supabaseAdmin();

  const { data: seen } = await db.from("webhook_events").select("id").eq("id", eventId).maybeSingle();
  if (seen) return NextResponse.json({ ok: true, duplicate: true });

  if (type === "checkout_session.payment.paid") {
    const payment = session?.attributes?.payments?.[0];
    const { data: pay, error: payErr } = await db
      .from("payments")
      .update({
        status: "paid",
        provider_payment_id: payment?.id,
        method: METHODS.includes(payment?.attributes?.source?.type) ? payment.attributes.source.type : null,
        fee: payment?.attributes?.fee != null ? payment.attributes.fee / 100 : null,
        paid_at: new Date().toISOString(),
      })
      .eq("provider_checkout_id", session?.id)
      .select("checkout_group")
      .maybeSingle();
    if (payErr || !pay) {
      console.error("Paid checkout could not be matched", session?.id, payErr);
      return NextResponse.json({ error: "payment not matched" }, { status: 500 }); // provider retries
    }

    // "expired" is included for players who paid just after the hold lapsed. If someone else has the
    // slot by then, the exclusion constraint rejects this and the payment needs a manual refund.
    const { error: bookErr } = await db
      .from("bookings")
      .update({ status: "confirmed", hold_expires_at: null })
      .eq("checkout_group", pay.checkout_group)
      .in("status", ["held", "pending_payment", "expired"]);
    if (bookErr?.code === "23P01") {
      console.error("PAID BUT SLOT TAKEN: refund needed for checkout group", pay.checkout_group);
      await db.from("audit_log").insert({ action: "refund_needed", entity: "checkout_group", entity_id: pay.checkout_group });
    } else if (bookErr) {
      return NextResponse.json({ error: "could not confirm booking" }, { status: 500 });
    }
    // TODO: send confirmation email + SMS with booking QR
  }

  // Recorded last: every update above is safe to repeat, so a failed attempt can be retried in full
  await db.from("webhook_events").upsert({ id: eventId, type, payload: event });
  return NextResponse.json({ ok: true });
}
