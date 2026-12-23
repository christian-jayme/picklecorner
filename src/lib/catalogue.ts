import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { supabaseAdmin, supabaseConfigured } from "./supabase/server";
import { STANDARD_RATE_ID, type PromoCode, type Promotion, type RateRule } from "./venue";

export const CATALOGUE_TAG = "catalogue";

export interface Catalogue {
  rates: RateRule[];
  promotions: Promotion[];
  promoCodes: PromoCode[]; // only the ones advertised on the landing page
}

const CODE_FIELDS = "id, code, description, kind, value, min_spend, max_discount, usage_limit, ends_at, active, is_public, uses";
interface CodeRow {
  id: string;
  code: string;
  description: string | null;
  kind: PromoCode["kind"];
  value: number;
  min_spend: number;
  max_discount: number | null;
  usage_limit: number | null;
  ends_at: string | null;
  active: boolean;
  is_public: boolean;
  uses: number;
}

const manilaDate = (iso: string) => new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(0, 10);

const toCode = (r: CodeRow): PromoCode => ({
  id: r.id,
  code: r.code,
  description: r.description ?? "",
  kind: r.kind,
  value: Number(r.value),
  minSpend: Number(r.min_spend),
  maxDiscount: r.max_discount == null ? undefined : Number(r.max_discount),
  active: r.active,
  uses: r.uses,
  usageLimit: r.usage_limit ?? undefined,
  endsAt: r.ends_at ? manilaDate(r.ends_at) : undefined,
  public: r.is_public,
});

/** Prices as they are in the database right now. Null in demo mode, where the browser keeps its own. */
export async function readCatalogue(): Promise<Catalogue | null> {
  if (!supabaseConfigured) return null;
  const db = supabaseAdmin();
  const [rates, promotions, codes] = await Promise.all([
    db.from("rate_rules").select("id, label, weekdays, start_minute, end_minute, price_per_hour, priority, court_id, active").order("priority", { ascending: false }).order("start_minute").order("label"),
    db.from("promotions").select("id, name, kind, value, weekdays, start_minute, end_minute, banner_text, active").order("name"),
    db.from("promo_codes_with_uses").select(CODE_FIELDS).eq("is_public", true).eq("active", true).order("created_at", { ascending: false }).returns<CodeRow[]>(),
  ]);
  const error = rates.error ?? promotions.error ?? codes.error;
  if (error) throw new Error(`Could not load prices: ${error.message}`);
  return {
    rates: rates.data!.map((r) => ({
      id: r.priority === 0 ? STANDARD_RATE_ID : r.id,
      label: r.label,
      weekdays: r.weekdays,
      startMinute: r.start_minute,
      endMinute: r.end_minute,
      pricePerHour: Number(r.price_per_hour),
      priority: r.priority,
      courtId: r.court_id,
      active: r.active,
    })),
    promotions: promotions.data!.map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      value: Number(p.value),
      weekdays: p.weekdays,
      startMinute: p.start_minute,
      endMinute: p.end_minute,
      bannerText: p.banner_text ?? "",
      active: p.active,
    })),
    promoCodes: codes.data!.map(toCode),
  };
}

/** For pages. Refreshed as soon as someone publishes a change, and every minute otherwise. */
export async function getCatalogue() {
  "use cache";
  cacheLife("minutes");
  cacheTag(CATALOGUE_TAG);
  return readCatalogue();
}

/** Every voucher with its use count, newest first. Owner pages only. */
export async function readCodes(): Promise<PromoCode[]> {
  const { data, error } = await supabaseAdmin().from("promo_codes_with_uses").select(CODE_FIELDS).order("created_at", { ascending: false }).order("code").returns<CodeRow[]>();
  if (error) throw new Error(`Could not load vouchers: ${error.message}`);
  return data.map(toCode);
}

export async function findCode(code: string): Promise<PromoCode | null> {
  const { data, error } = await supabaseAdmin().from("promo_codes_with_uses").select(CODE_FIELDS).eq("code", code.trim().toUpperCase()).returns<CodeRow[]>().maybeSingle();
  if (error) throw new Error(`Could not check the code: ${error.message}`);
  return data ? toCode(data as CodeRow) : null;
}
