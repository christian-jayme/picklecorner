import { PROMOTIONS, PROMO_CODES, RATE_RULES, STANDARD_RATE_ID, type PromoCode, type Promotion, type RateRule } from "./venue";

export interface SlotPrice {
  base: number;
  price: number;
  label: string;
  promo?: Promotion;
}

/** Hourly rate on a court at a given time, after automatic promotions. */
export function priceForSlot(
  courtId: string,
  date: Date,
  startMinute: number,
  rules: RateRule[] = RATE_RULES,
  promotions: Promotion[] = PROMOTIONS,
): SlotPrice {
  const weekday = date.getDay();
  const matching = rules
    .filter(
      (r) =>
        r.active !== false &&
        r.weekdays.includes(weekday) &&
        startMinute >= r.startMinute &&
        startMinute < r.endMinute &&
        (!r.courtId || r.courtId === courtId),
    )
    .sort((a, b) => b.priority - a.priority);

  const rule = matching[0];
  const base = rule?.pricePerHour ?? 500;

  const promo = promotions.find(
    (p) =>
      p.active && p.weekdays.includes(weekday) && startMinute >= p.startMinute && startMinute < p.endMinute,
  );
  const price = promo
    ? Math.max(0, Math.round(promo.kind === "percent" ? base * (1 - promo.value / 100) : base - promo.value))
    : base;

  return { base, price, label: rule?.label ?? "Standard", promo };
}

/**
 * The days and hours where two active categories would both set the price. A one-court rate
 * over an all-courts one is fine: the one-court rate wins.
 */
export function rateClash(a: Omit<RateRule, "pricePerHour">, b: Omit<RateRule, "pricePerHour">) {
  if (a.id === b.id || a.active === false || b.active === false) return;
  if (a.id === STANDARD_RATE_ID || b.id === STANDARD_RATE_ID || (a.courtId || "") !== (b.courtId || "")) return;
  const weekdays = a.weekdays.filter((d) => b.weekdays.includes(d));
  const startMinute = Math.max(a.startMinute, b.startMinute);
  const endMinute = Math.min(a.endMinute, b.endMinute);
  if (weekdays.length && startMinute < endMinute) return { weekdays, startMinute, endMinute };
}

export type PromoStatus = "live" | "off" | "expired" | "used_up";

/** Codes work through the end of their last day, Philippine time. */
export function promoStatus(p: PromoCode): PromoStatus {
  if (!p.active) return "off";
  if (p.endsAt && Date.now() > Date.parse(`${p.endsAt}T23:59:59+08:00`)) return "expired";
  if (p.usageLimit && p.uses >= p.usageLimit) return "used_up";
  return "live";
}

const REFUSED: Record<Exclude<PromoStatus, "live">, string> = {
  off: "That code isn't valid.",
  expired: "That code has expired.",
  used_up: "That code has been fully used.",
};

export interface CartTotals {
  subtotal: number;
  addons: number;
  discount: number;
  total: number;
  promoError?: string;
  promo?: PromoCode;
}

export function computeTotals(
  courtSubtotal: number,
  addonsTotal: number,
  code?: string,
  codes: PromoCode[] = PROMO_CODES,
): CartTotals {
  const subtotal = courtSubtotal;
  const gross = subtotal + addonsTotal;
  if (!code) return { subtotal, addons: addonsTotal, discount: 0, total: gross };

  const promo = codes.find((p) => p.code.toLowerCase() === code.trim().toLowerCase());
  const status = promo ? promoStatus(promo) : "off";
  if (!promo || status !== "live")
    return { subtotal, addons: addonsTotal, discount: 0, total: gross, promoError: REFUSED[status === "live" ? "off" : status] };
  if (gross < promo.minSpend)
    return {
      subtotal,
      addons: addonsTotal,
      discount: 0,
      total: gross,
      promoError: `Minimum spend of ₱${promo.minSpend.toLocaleString()} for this code.`,
    };

  let discount = promo.kind === "percent" ? Math.round((gross * promo.value) / 100) : promo.value;
  if (promo.maxDiscount) discount = Math.min(discount, promo.maxDiscount);
  discount = Math.min(discount, gross);
  return { subtotal, addons: addonsTotal, discount, total: gross - discount, promo };
}
