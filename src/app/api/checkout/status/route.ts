import { NextResponse } from "next/server";
import { z } from "zod";
import { readOrder } from "@/lib/bookings";
import { paymongoConfigured } from "@/lib/paymongo";
import { settleCheckout } from "@/lib/settle";
import { supabaseConfigured } from "@/lib/supabase/server";

const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** Where a player's payment stands. The order id is random and only ever given to the player who made it. */
export async function GET(req: Request) {
  const order = z.uuid().safeParse(new URL(req.url).searchParams.get("order"));
  if (!order.success) return answer({ error: "Unknown order" }, 400);
  if (!supabaseConfigured || !paymongoConfigured) return answer({ error: "Not set up" }, 503);
  try {
    const done = await settleCheckout({ group: order.data });
    if (!done) return answer({ error: "Unknown order" }, 404);
    return answer({ status: done.outcome, ...(done.outcome === "paid" && { ticket: await readOrder(done.group) }) });
  } catch (e) {
    console.error(e);
    return answer({ error: "Could not check the payment" }, 502);
  }
}
