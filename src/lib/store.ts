"use client";

import { useSyncExternalStore } from "react";
import { demoBusySlots } from "./availability";
import { priceForSlot } from "./pricing";
import type { StaffAccount } from "./staff";
import type { Change } from "./slots";
import { seeded, toISODate } from "./utils";
import { CONTENT, COURTS, PROMOTIONS, PROMO_CODES, RATE_RULES, STANDARD_RATE_ID, type PromoCode, type Promotion, type RateRule } from "./venue";

/**
 * Demo store: owner edits and bookings are kept in this browser so the whole product can be
 * tried before Supabase is connected. Nothing here is shared between devices.
 */
export type BookingStatus = "confirmed" | "checked_in" | "no_show" | "cancelled" | "blocked" | "held"; // held: a player is paying online right now
export type Method = "QR Ph" | "GCash" | "Maya" | "Card" | "Cash";

export interface Booking {
  id: string;
  reference: string;
  date: string;
  courtId: string;
  startMinute: number;
  endMinute: number;
  name: string;
  mobile: string;
  method: Method | "Other";
  source: "online" | "walk_in";
  status: BookingStatus;
  price: number;
  sample?: boolean;
  by?: string; // staff member who last changed it
}

export interface SiteContent {
  title: string;
  accent: string;
  subtitle: string;
  cta: string;
  faq: { q: string; a: string }[];
}

interface State {
  rates: RateRule[];
  promotions: Promotion[];
  promoCodes: PromoCode[];
  content: SiteContent;
  bookings: Booking[];
  statuses: Record<string, BookingStatus>;
  handledBy: Record<string, string>;
  staff: StaffAccount[];
}

const KEY = "picklecorner-demo-v2";
const initial: State = {
  rates: RATE_RULES,
  promotions: PROMOTIONS,
  promoCodes: PROMO_CODES,
  content: { ...CONTENT.hero, faq: CONTENT.faq },
  bookings: [],
  statuses: {},
  handledBy: {},
  staff: [
    { id: "demo-owner", name: "Demo owner", email: "owner@example.com", role: "owner", active: true },
    { id: "demo-manager", name: "Demo manager", email: "manager@example.com", role: "owner", active: true },
    { id: "demo-desk", name: "Demo front desk", email: "desk@example.com", role: "front_desk", active: true },
  ],
};

let state = initial;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? { ...initial, ...JSON.parse(raw) } : initial;
    // Fill in fields added since this browser last saved
    if (!state.rates.some((r) => r.id === STANDARD_RATE_ID)) state = { ...state, rates: [...state.rates, ...RATE_RULES.filter((r) => r.id === STANDARD_RATE_ID)] };
    state = { ...state, bookings: state.bookings.map((b) => ({ ...b, endMinute: b.endMinute ?? b.startMinute + 60 })) };
    state = { ...state, promoCodes: state.promoCodes.map((c) => ({ ...PROMO_CODES.find((d) => d.code === c.code && c.public === undefined), ...c })) };
  } catch {
    state = initial;
  }
}

function subscribe(fn: () => void) {
  if (!loaded) {
    loaded = true;
    load();
    window.addEventListener("storage", (e) => {
      if (e.key !== KEY) return;
      load();
      listeners.forEach((l) => l());
    });
  }
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useStore() {
  return useSyncExternalStore(subscribe, () => state, () => initial);
}

export function update(fn: (s: State) => Partial<State>) {
  state = { ...state, ...fn(state) };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* private mode or full: keep the change in memory */
  }
  listeners.forEach((l) => l());
}

export function resetDemo() {
  update(() => initial);
}

const NAMES = ["A. Santos", "J. Reyes", "M. Cruz", "K. Bautista", "P. Garcia", "L. Mendoza", "R. Torres", "C. Flores", "D. Ramos", "S. Aquino"];
const METHODS: Method[] = ["QR Ph", "QR Ph", "GCash", "GCash", "GCash", "Maya", "Card", "Cash"];

/** Sample bookings plus real ones made in this browser. Includes cancelled. */
export function bookingsFor(date: Date, s: State): Booking[] {
  const iso = toISODate(date);
  const own = s.bookings.filter((b) => b.date === iso);
  const taken = new Set(own.map((b) => b.id));
  const rand = seeded(`${iso}-people`);
  const samples = demoBusySlots(date).map((slot): Booking => {
    const id = `${iso}|${slot.courtId}|${slot.startMinute}`;
    const method = METHODS[Math.floor(rand() * METHODS.length)];
    return {
      id,
      reference: `PC-S${Math.floor(rand() * 90000 + 10000)}`,
      date: iso,
      courtId: slot.courtId,
      startMinute: slot.startMinute,
      endMinute: slot.startMinute + 60,
      name: NAMES[Math.floor(rand() * NAMES.length)],
      mobile: "",
      method,
      source: method === "Cash" ? "walk_in" : "online",
      status: "confirmed",
      // Default rates, so editing prices today doesn't rewrite past sales
      price: priceForSlot(slot.courtId, date, slot.startMinute).price,
      sample: true,
    };
  });
  return [...own, ...samples.filter((b) => !taken.has(b.id))].map((b) => ({ ...b, status: s.statuses[b.id] ?? b.status, by: s.handledBy[b.id] ?? b.by }));
}

export const isActive = (b: Booking) => b.status !== "cancelled";
export const isSale = (b: Booking) => b.status !== "cancelled" && b.status !== "blocked" && b.status !== "held";

/** What's on a court at that minute. After a no-show the time can be sold again, and the new booking wins. */
export function slotAt(list: Booking[], courtId: string, minute: number) {
  const here = list.filter((b) => b.courtId === courtId && b.startMinute <= minute && b.endMinute > minute);
  return here.find((b) => b.status !== "no_show") ?? here[0];
}

export function addBookings(list: Booking[]) {
  update((s) => {
    const ids = new Set(list.map((b) => b.id));
    // A new booking in a reopened slot starts clean
    const fresh = <T,>(map: Record<string, T>) => Object.fromEntries(Object.entries(map).filter(([id]) => !ids.has(id)));
    return { bookings: [...s.bookings.filter((b) => !ids.has(b.id)), ...list], statuses: fresh(s.statuses), handledBy: fresh(s.handledBy) };
  });
}

export const slotId = (b: { date: string; courtId: string; startMinute: number }, reference: string) => `${b.date}|${b.courtId}|${b.startMinute}|${reference}`;

/** Applies a time change the way the database does: added time is its own entry, removed time comes off the old ones. */
export function changeSample(run: Booking[], change: Change, from: number, to: number, extra: Pick<Booking, "method" | "source" | "by">) {
  const first = run[0];
  const end = run[run.length - 1].endMinute;
  if (change.kind === "extend") {
    const added = [{ startMinute: from, endMinute: first.startMinute, price: change.before }, { startMinute: end, endMinute: to, price: change.after }].filter((t) => t.startMinute < t.endMinute);
    return addBookings(added.map((t) => ({ ...first, ...t, ...extra, id: slotId({ ...first, ...t }, first.reference), sample: false })));
  }
  addBookings(run.map((b, i) => {
    const startMinute = Math.max(from, b.startMinute);
    const endMinute = Math.min(to, b.endMinute);
    if (startMinute >= endMinute) return { ...b, status: "cancelled", by: extra.by };
    return { ...b, startMinute, endMinute, price: change.totals[i], by: extra.by };
  }));
}

/** Count one use of a code. */
export function redeemCode(code: string) {
  update((s) => ({ promoCodes: s.promoCodes.map((p) => (p.code === code ? { ...p, uses: p.uses + 1 } : p)) }));
}

export function setStatus(id: string, status: BookingStatus, by: string) {
  update((s) => ({ statuses: { ...s.statuses, [id]: status }, handledBy: { ...s.handledBy, [id]: by } }));
}

export { COURTS };
