import { format, parseISO } from "date-fns";
import type { Booking } from "./store";

/** Everything booked under one reference, on any day and whatever happened to it. */
export interface TicketRecord {
  slots: Booking[];
  checkedInAt?: string;
}

export type Verdict =
  | { kind: "ready"; slots: Booking[]; over: boolean } // over: every time on it has ended
  | { kind: "refused"; title: string; why: string; slots: Booking[]; tone: "warn" | "danger" };

/** The reference in a scanned code or in what someone typed. */
export const ticketReference = (text: string) => /^\s*(PC-[A-Z0-9]{4,12})\s*$/i.exec(text)?.[1].toUpperCase();

const day = (iso: string) => format(parseISO(iso), "EEEE, MMMM d");

/** Whether this ticket lets someone in today, and why not when it doesn't. */
export function judge({ slots, checkedInAt }: TicketRecord, today: string, minute: number): Verdict {
  const refuse = (title: string, why: string, shown: Booking[] = [], tone: "warn" | "danger" = "danger"): Verdict => ({ kind: "refused", title, why, slots: shown, tone });
  if (!slots.length) return refuse("No booking found", "This code doesn't match any booking. Check the reference, or search by name.");
  const paid = slots.filter((b) => b.status === "confirmed" || b.status === "checked_in" || b.status === "no_show");
  if (!paid.length) {
    return slots.some((b) => b.status === "held")
      ? refuse("Not paid yet", "The player hasn't finished paying for this booking.", slots)
      : refuse("Booking cancelled", "This booking was cancelled or never paid for.", slots);
  }
  const now = paid.filter((b) => b.date === today);
  if (!now.length) {
    const next = paid.find((b) => b.date > today);
    return next ? refuse("Not for today", `This booking is for ${day(next.date)}.`, paid.filter((b) => b.date === next.date), "warn") : refuse("Already past", `This booking was for ${day(paid[paid.length - 1].date)}.`, paid.filter((b) => b.date === paid[paid.length - 1].date));
  }
  const waiting = now.filter((b) => b.status !== "checked_in");
  if (!waiting.length) {
    const at = checkedInAt ? ` at ${format(new Date(checkedInAt), "h:mm a")}` : "";
    return refuse("Already checked in", `Someone checked in with this ticket${at}. If that wasn't this player, it may be a shared screenshot.`, now, "warn");
  }
  return { kind: "ready", slots: waiting, over: waiting.every((b) => b.endMinute <= minute) };
}
