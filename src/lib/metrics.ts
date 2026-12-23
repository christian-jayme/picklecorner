import { addDays } from "date-fns";
import { bookingsFor, isSale, type Booking, type useStore } from "./store";
import { COURTS, VENUE } from "./venue";

type State = ReturnType<typeof useStore>;

export const SLOTS_PER_DAY = ((VENUE.hours.close - VENUE.hours.open) / VENUE.slotMinutes) * COURTS.length;

export interface DayStat {
  date: Date;
  sales: Booking[];
  revenue: number;
}

/** One entry per day for the `n` days ending on `end` (inclusive), oldest first. */
export function lastDays(end: Date, n: number, s: State): DayStat[] {
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(end, i - n + 1);
    const sales = bookingsFor(date, s).filter(isSale);
    return { date, sales, revenue: sales.reduce((a, b) => a + b.price, 0) };
  });
}

export const sumRevenue = (d: DayStat[]) => d.reduce((a, x) => a + x.revenue, 0);
export const utilization = (d: DayStat[]) => d.reduce((a, x) => a + x.sales.length, 0) / (d.length * SLOTS_PER_DAY || 1);

export function groupRevenue(d: DayStat[], key: (b: Booking) => string) {
  const map = new Map<string, { revenue: number; count: number }>();
  for (const b of d.flatMap((x) => x.sales)) {
    const g = map.get(key(b)) ?? { revenue: 0, count: 0 };
    map.set(key(b), { revenue: g.revenue + b.price, count: g.count + 1 });
  }
  return [...map].map(([label, v]) => ({ label, ...v })).sort((a, b) => b.revenue - a.revenue);
}
