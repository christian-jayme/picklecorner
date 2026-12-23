import { NextResponse } from "next/server";
import { z } from "zod";
import { findCode } from "@/lib/catalogue";
import { promoStatus } from "@/lib/pricing";
import { supabaseConfigured } from "@/lib/supabase/server";

/** Looks up one code for the checkout page. The price is worked out again when the player pays. */
export async function POST(req: Request) {
  const parsed = z.object({ code: z.string().trim().min(1).max(40) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a code" }, { status: 400 });
  if (!supabaseConfigured) return NextResponse.json({ promo: null });
  try {
    const p = await findCode(parsed.data.code);
    if (!p) return NextResponse.json({ promo: null });
    // Enough to show the discount or say why not, without giving away how often it's been used
    const usedUp = promoStatus(p) === "used_up";
    const { code, description, kind, value, minSpend, maxDiscount, active, endsAt } = p;
    return NextResponse.json({ promo: { code, description, kind, value, minSpend, maxDiscount, active, endsAt, uses: usedUp ? 1 : 0, usageLimit: usedUp ? 1 : undefined } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not check that code" }, { status: 500 });
  }
}
