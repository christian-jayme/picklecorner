import { NextResponse } from "next/server";
import { paymongoConfigured, verifyWebhookSignature } from "@/lib/paymongo";
import { settleCheckout } from "@/lib/settle";
import { supabaseAdmin, supabaseConfigured } from "@/lib/supabase/server";

/**
 * PayMongo webhook. Confirms a booking even if the player closes the page after paying.
 * Register this URL in PayMongo for `checkout_session.payment.paid`.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("paymongo-signature"))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  // PayMongo has two layouts: the older one wraps the event in `attributes` and gives it an id
  const event = JSON.parse(raw)?.data;
  const type: string | undefined = event?.attributes?.type ?? event?.type;
  const session: string | undefined = (event?.attributes?.data ?? event?.data)?.id;
  if (!type || !session) return NextResponse.json({ error: "malformed event" }, { status: 400 });
  if (!supabaseConfigured || !paymongoConfigured) return NextResponse.json({ error: "not set up" }, { status: 503 });

  try {
    if (type === "checkout_session.payment.paid") {
      const done = await settleCheckout({ session });
      // An error answer makes PayMongo send it again later
      if (!done) return NextResponse.json({ error: "payment not matched" }, { status: 500 });
      if (done.outcome === "pending") return NextResponse.json({ error: "not paid yet" }, { status: 500 });
    }
    await supabaseAdmin().from("webhook_events").upsert({ id: event.id ?? `${type}:${session}`, type, payload: JSON.parse(raw) });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "could not confirm booking" }, { status: 500 });
  }
}
