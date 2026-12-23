import { COURTS, VENUE } from "./venue";
import { seeded, toISODate } from "./utils";

/** One taken hour in the sample data. */
export interface BusySlot {
  courtId: string;
  startMinute: number;
}

/**
 * Demo-mode availability: a stable, realistic pattern of taken slots per date.
 * Replaced by the `public_busy_slots` view once Supabase is configured.
 */
export function demoBusySlots(date: Date): BusySlot[] {
  const rand = seeded(toISODate(date));
  const weekend = date.getDay() === 0 || date.getDay() === 6;
  const busy: BusySlot[] = [];
  for (const court of COURTS) {
    for (let m = VENUE.hours.open; m < VENUE.hours.close; m += 60) {
      const hour = m / 60;
      const peak = hour >= 17 && hour < 22;
      const p = weekend ? (hour >= 8 && hour < 20 ? 0.62 : 0.25) : peak ? 0.68 : hour < 9 ? 0.3 : 0.18;
      if (rand() < p) busy.push({ courtId: court.id, startMinute: m });
    }
  }
  return busy;
}

export function isPast(date: Date, startMinute: number, now: Date) {
  const slot = new Date(date);
  slot.setHours(0, startMinute, 0, 0);
  return slot.getTime() <= now.getTime();
}
