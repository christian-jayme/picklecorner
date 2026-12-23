"use client";

import { addDays, parseISO } from "date-fns";
import { useCallback, useEffect, useMemo, useState } from "react";
import { addWalkIn, blockSlot, changeTime, reopenSlot, setBookingStatus } from "@/app/admin/bookings/actions";
import type { Result } from "@/lib/staff";
import type { Change } from "@/lib/slots";
import { addBookings, bookingsFor, changeSample, isActive, setStatus, slotId, useStore, type Booking, type Method } from "@/lib/store";
import type { TicketRecord } from "@/lib/ticket";
import { bookingReference, toISODate } from "@/lib/utils";
import { useSave, useStaff } from "./shell";

const DAY_REFRESH = 20_000; // another desk or an online player may have changed something
const REPORT_REFRESH = 5 * 60_000;

/** Every open list on the page, so a save can refresh them all before it reports back. */
const lists = new Set<() => Promise<void>>();

/** Bookings from one day to another: from the database, or this browser's samples in the demo. */
export function useBookings(from: string, to = from) {
  const { demo } = useStaff();
  const store = useStore();
  const key = `${from}/${to}`;
  const [saved, setSaved] = useState<{ key: string; list: Booking[] } | null>(null);
  const [failed, setFailed] = useState<{ key: string; error: string } | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch(`/api/staff/bookings?from=${from}&to=${to}`, { signal, cache: "no-store" });
      const body = await res.json();
      if (signal?.aborted) return;
      if (!res.ok) return setFailed({ key, error: body.error ?? "Could not load bookings" });
      setSaved({ key, list: body.bookings });
      setFailed(null);
    } catch {
      if (!signal?.aborted) setFailed({ key, error: "Can't reach the server. Check the internet connection." });
    }
  }, [from, to, key]);

  useEffect(() => {
    if (demo) return;
    const stop = new AbortController();
    const refresh = () => load(stop.signal);
    const seen = () => { if (!document.hidden) refresh(); };
    refresh();
    lists.add(refresh);
    const id = setInterval(seen, from === to ? DAY_REFRESH : REPORT_REFRESH);
    document.addEventListener("visibilitychange", seen);
    return () => {
      stop.abort();
      lists.delete(refresh);
      clearInterval(id);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [demo, load, from, to]);

  const samples = useMemo(() => {
    if (!demo) return [];
    const out: Booking[] = [];
    for (let d = parseISO(from); toISODate(d) <= to; d = addDays(d, 1)) out.push(...bookingsFor(d, store).filter(isActive));
    return out;
  }, [demo, store, from, to]);

  // Another day's bookings must never show while this day loads
  const list = demo ? samples : saved?.key === key ? saved.list : null;
  const error = !demo && failed?.key === key ? failed.error : undefined;
  return { list: list ?? NONE, ready: list !== null, error, retry: () => void load() };
}
const NONE: Booking[] = [];

/** Finds one ticket by its reference, on any day. */
export function useTicketLookup() {
  const { demo } = useStaff();
  const store = useStore();
  return useCallback(async (reference: string): Promise<TicketRecord> => {
    if (demo) {
      const days = new Set([toISODate(new Date()), ...store.bookings.filter((b) => b.reference === reference).map((b) => b.date)]);
      return { slots: [...days].sort().flatMap((d) => bookingsFor(parseISO(d), store)).filter((b) => b.reference === reference) };
    }
    const res = await fetch(`/api/staff/ticket?reference=${encodeURIComponent(reference)}`, { cache: "no-store" }).catch(() => null);
    if (!res) throw new Error("Can't reach the server. Check the internet connection.");
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? "Could not look up that ticket");
    return body;
  }, [demo, store]);
}

export interface WalkIn { date: string; courtId: string; startMinute: number; endMinute: number; name: string; mobile: string; method: Method; price: number }

/** Changes to bookings, saved to the database or to this browser in the demo. */
export function useBookingActions() {
  const { staff, demo } = useStaff();
  const [saving, save] = useSave();
  const run = (live: () => Promise<Result>, sample: () => void, done: string, after?: () => void) =>
    save(async () => {
      if (demo) {
        sample();
        return {};
      }
      try {
        return await live();
      } finally {
        await Promise.all([...lists].map((refresh) => refresh()));
      }
    }, done, after);
  const addSample = (b: WalkIn & { status: Booking["status"] }) => {
    const reference = bookingReference();
    addBookings([{ ...b, id: slotId(b, reference), reference, source: "walk_in", by: staff.name }]);
  };

  return {
    saving,
    walkIn: (w: WalkIn, here: boolean, after: () => void) =>
      run(() => addWalkIn(w), () => addSample({ ...w, name: w.name.trim() || "Walk-in", mobile: w.mobile.trim(), status: here ? "checked_in" : "confirmed" }), here ? "Walk-in saved and checked in" : "Walk-in saved", after),
    block: (slot: Pick<WalkIn, "date" | "courtId" | "startMinute" | "endMinute">, after: () => void) =>
      run(() => blockSlot(slot), () => addSample({ ...slot, name: "Closed", mobile: "", method: "Cash", price: 0, status: "blocked" }), "Slot blocked", after),
    change: (play: Booking[], plan: Change, from: number, to: number, method: Method, done: string, after: () => void) =>
      run(() => changeTime({ id: play[0].id, date: play[0].date, from, to, amount: plan.amount, method }), () => changeSample(play, plan, from, to, { method, source: "walk_in", by: staff.name }), done, after),
    reopen: (b: Booking, after: () => void) => run(() => reopenSlot(b.id), () => setStatus(b.id, "cancelled", staff.name), "Slot reopened", after),
    mark: (list: Booking[], status: "checked_in" | "no_show" | "cancelled", done: string, after?: () => void) =>
      run(() => setBookingStatus(list.map((b) => b.id), status), () => list.forEach((b) => setStatus(b.id, status, staff.name)), done, after),
  };
}
