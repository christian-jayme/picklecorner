"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { getOwner, supabaseSession } from "@/lib/auth";
import { CATALOGUE_TAG } from "@/lib/catalogue";
import type { Result } from "@/lib/staff";
import type { PromoCode } from "@/lib/venue";

const DENIED: Result = { error: "Only an owner or manager can change promotions." };
const pesos = z.number().min(0).max(1_000_000).multipleOf(0.01);
const codeName = z.string().regex(/^[A-Z0-9]{3,20}$/, "Codes are 3 to 20 letters or numbers.");
const voucher = z.object({
  code: codeName,
  description: z.string().trim().max(160),
  kind: z.enum(["percent", "fixed"]),
  value: pesos.positive("Enter a valid discount."),
  minSpend: pesos,
  maxDiscount: pesos.positive().optional(),
  active: z.boolean(),
  usageLimit: z.number().int().positive().max(1_000_000).optional(),
  endsAt: z.iso.date("Pick the last day the code works.").optional(),
  public: z.boolean().default(false),
}).refine((v) => v.kind !== "percent" || v.value <= 100, "Enter a valid discount.");

/** Creates a voucher, or updates the one called `editing`. A code's name can't change once it exists. */
export async function saveCode(input: PromoCode, editing?: string): Promise<Result> {
  if (!(await getOwner())) return DENIED;
  const parsed = voucher.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const terms = {
    description: v.description,
    kind: v.kind,
    value: v.value,
    min_spend: v.minSpend,
    max_discount: v.maxDiscount ?? null,
    usage_limit: v.usageLimit ?? null,
    ends_at: v.endsAt ? `${v.endsAt}T23:59:59+08:00` : null,
    active: v.active,
    is_public: v.public,
  };
  const table = (await supabaseSession()).from("promo_codes");
  const { data, error } = await (editing ? table.update(terms).eq("code", editing) : table.insert({ code: v.code, ...terms })).select("id");
  if (error || !data.length) {
    if (error?.code === "23505") return { error: "That code already exists." };
    console.error("saveCode", error);
    return { error: "Couldn't save that code. Refresh and try again." };
  }
  updateTag(CATALOGUE_TAG);
  return {};
}

export async function deleteCode(code: string): Promise<Result> {
  if (!(await getOwner())) return DENIED;
  if (!codeName.safeParse(code).success) return { error: "That code isn't valid." };
  const { error } = await (await supabaseSession()).from("promo_codes").delete().eq("code", code);
  // Bookings keep a link to the code they used
  if (error) return { error: error.code === "23503" ? `${code} has bookings, so it can't be deleted. Switch it off instead.` : "Couldn't delete that code. Please try again." };
  updateTag(CATALOGUE_TAG);
  return {};
}

export async function setPromotion(id: string, active: boolean): Promise<Result> {
  if (!(await getOwner())) return DENIED;
  const parsed = z.object({ id: z.uuid(), active: z.boolean() }).safeParse({ id, active });
  if (!parsed.success) return { error: "That change isn't valid." };
  const { data, error } = await (await supabaseSession()).from("promotions").update({ active: parsed.data.active }).eq("id", parsed.data.id).select("id");
  if (error || !data.length) return { error: "Couldn't save that change. Please try again." };
  updateTag(CATALOGUE_TAG);
  return {};
}
