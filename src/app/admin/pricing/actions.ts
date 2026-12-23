"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { getOwner, supabaseSession } from "@/lib/auth";
import { CATALOGUE_TAG } from "@/lib/catalogue";
import { rateClash } from "@/lib/pricing";
import type { Result } from "@/lib/staff";
import { COURTS, STANDARD_RATE_ID, type RateRule } from "@/lib/venue";

const minute = z.number().int().min(0).max(1440);
const price = z.number().min(0).max(100_000).multipleOf(0.01);
const category = z.object({
  id: z.uuid(),
  label: z.string().trim().min(1).max(40),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7),
  startMinute: minute,
  endMinute: minute,
  pricePerHour: price,
  courtId: z.enum(COURTS.map((c) => c.id)).nullish().transform((v) => v ?? null),
  active: z.boolean().default(true),
}).refine((r) => r.endMinute > r.startMinute).refine((r) => !r.active || (r.weekdays.length > 0 && r.pricePerHour > 0));

/** Replaces the whole price list. The database checks the role again. */
export async function saveRates(rates: RateRule[]): Promise<Result> {
  if (!(await getOwner())) return { error: "Only an owner or manager can change prices." };
  const list = Array.isArray(rates) ? rates : [];
  const categories = z.array(category).max(50).safeParse(list.filter((r) => r.id !== STANDARD_RATE_ID));
  const standard = price.positive().safeParse(list.find((r) => r.id === STANDARD_RATE_ID)?.pricePerHour);
  if (!categories.success || !standard.success) return { error: "One of the categories isn't complete. Check its name, days, hours and price." };
  const rows = categories.data;
  if (rows.some((a, i) => rows.slice(i + 1).some((b) => rateClash({ ...a, priority: 1 }, { ...b, priority: 1 })))) return { error: "Two categories overlap. Change the days or hours, or switch one off." };

  const { error } = await (await supabaseSession()).rpc("save_rates", { categories: rows, standard_price: standard.data });
  if (error) {
    console.error("save_rates", error);
    return { error: "Couldn't save the new prices. Please try again." };
  }
  updateTag(CATALOGUE_TAG);
  return {};
}
