import { manilaToday } from "./booking-window";
import { priceForSlot } from "./pricing";
import type { Booking } from "./store";
import { minutesToLabel } from "./utils";
import { VENUE, type Promotion, type RateRule } from "./venue";

/** Courts are sold by the half hour. */
export const STEP = VENUE.slotMinutes;
const { open, close } = VENUE.hours;

/** Every time a booking can start. */
export const STARTS = Array.from({ length: (close - open) / STEP }, (_, i) => open + i * STEP);

export const rangeLabel = (from: number, to: number) => `${minutesToLabel(from)} – ${minutesToLabel(to)}`;

/** "30 min", "1 hour", "3.5 hours" */
export const lengthLabel = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${minutes / 60} ${minutes === 60 ? "hour" : "hours"}`);

/** Price for a stretch of play. Each half hour is half that hour's rate, and two halves always add up to the full rate. */
export function priceForRange(courtId: string, date: Date, from: number, to: number, rates?: RateRule[], promotions?: Promotion[]) {
  let total = 0;
  for (let m = from; m < to; m += STEP) {
    const half = priceForSlot(courtId, date, m, rates, promotions).price / 2;
    total += m % 60 ? Math.floor(half) : Math.ceil(half);
  }
  return total;
}

export interface Range { date: string; courtId: string; startMinute: number; endMinute: number; price: number }

/** Joins half hours that follow each other on the same court into one stretch. */
export function joinSlots(slots: Omit<Range, "endMinute">[]): Range[] {
  const out: Range[] = [];
  for (const s of [...slots].sort((a, b) => a.date.localeCompare(b.date) || a.courtId.localeCompare(b.courtId) || a.startMinute - b.startMinute)) {
    const last = out.at(-1);
    if (last && last.date === s.date && last.courtId === s.courtId && last.endMinute === s.startMinute) {
      last.endMinute += STEP;
      last.price += s.price;
    } else out.push({ date: s.date, courtId: s.courtId, startMinute: s.startMinute, endMinute: s.startMinute + STEP, price: s.price });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.startMinute - b.startMinute || a.courtId.localeCompare(b.courtId));
}

const live = (b: Booking) => b.status === "confirmed" || b.status === "checked_in";

/** A booking with any time added to it later: the same player, court and reference with no gap between. */
export function runOf(list: Booking[], b: Booking): Booking[] {
  if (!b.reference) return [b];
  const same = list.filter((x) => x.reference === b.reference && x.courtId === b.courtId && x.date === b.date && (x.status === b.status || (live(x) && live(b))));
  const run = [b];
  for (;;) {
    const before = same.find((x) => x.endMinute === run[0].startMinute);
    const after = same.find((x) => x.startMinute === run[run.length - 1].endMinute);
    if (before) run.unshift(before);
    if (after) run.push(after);
    if (!before && !after) return run;
  }
}

export type Change =
  | { kind: "extend"; before: number; after: number; amount: number; minutes: number }
  | { kind: "shorten"; totals: number[]; amount: number; minutes: number };

/** What moving a booking to new times costs, or gives back. Undefined when nothing changes or it's a mix of both. */
export function planChange(run: Booking[], day: Date, from: number, to: number, rates?: RateRule[], promotions?: Promotion[]): Change | undefined {
  const start = run[0].startMinute;
  const end = run[run.length - 1].endMinute;
  const price = (a: number, z: number) => priceForRange(run[0].courtId, day, a, z, rates, promotions);
  if (from >= to || (from === start && to === end)) return;
  const minutes = Math.abs(to - from - (end - start));
  if (from <= start && to >= end) {
    const before = price(from, start);
    const after = price(end, to);
    return { kind: "extend", before, after, amount: before + after, minutes };
  }
  if (from < start || to > end) return;
  // The refund is the removed share of what was really paid, so a discount carries over
  const totals = run.map((b) => {
    const a = Math.max(from, b.startMinute);
    const z = Math.min(to, b.endMinute);
    if (a >= z) return 0;
    if (a === b.startMinute && z === b.endMinute) return b.price;
    const full = price(b.startMinute, b.endMinute);
    return Math.min(b.price, Math.round(b.price * (full ? price(a, z) / full : (z - a) / (b.endMinute - b.startMinute))));
  });
  return { kind: "shorten", totals, amount: run.reduce((n, b) => n + b.price, 0) - totals.reduce((n, t) => n + t, 0), minutes };
}

/** The front desk can take time off a booking until the day of play is over. */
export const canShorten = (date: string) => date >= manilaToday();
