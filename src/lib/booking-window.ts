import { addDays, addMonths, differenceInCalendarDays, parseISO } from "date-fns";
import { VENUE } from "./venue";
import { toISODate } from "./utils";

/** Most court-hours one online order can hold, repeats included. */
export const MAX_ORDER_HOURS = 60;
export const MAX_HOURS_PER_DAY = 12;

/** Last day that can be booked online, as YYYY-MM-DD. */
export const lastBookable = (todayISO: string) => toISODate(addMonths(parseISO(todayISO), VENUE.bookAheadMonths));

/** Today in the Philippines, whatever timezone the server runs in. */
export const manilaToday = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);

/** How many sessions fit from `iso` to `last`, repeating every `weeks`. */
export const maxSessions = (iso: string, last: string, weeks: number) =>
  Math.max(1, Math.floor(differenceInCalendarDays(parseISO(last), parseISO(iso)) / (7 * weeks)) + 1);

export const repeatDates = (iso: string, weeks: number, count: number) =>
  Array.from({ length: count }, (_, i) => toISODate(addDays(parseISO(iso), i * 7 * weeks)));
