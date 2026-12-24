"use client";

import { AnimatePresence, useMotionValueEvent, useScroll } from "motion/react";
import { ChevronDown, ChevronRight, Plus, ScanLine, Search, UserCheck } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { slotAt, type Booking } from "@/lib/store";
import { rangeLabel, runOf, STEP } from "@/lib/slots";
import { ticketReference } from "@/lib/ticket";
import { cn, minutesToLabel, toISODate } from "@/lib/utils";
import { COURTS, VENUE, getCourt } from "@/lib/venue";
import { SlotDrawer } from "./calendar";
import { Clock } from "./clock";
import { ScanTicket } from "./scan-ticket";
import { BookingsNotice, PageHead, Panel } from "./shell";
import { useBookingActions, useBookings } from "./use-bookings";

type Tab = "expected" | "in" | "missed";
const TITLES: Record<Tab, string> = { expected: "To check in", in: "Checked in", missed: "Didn’t arrive" };
const { open, close } = VENUE.hours;

/** Everything one person paid for today under one reference. */
interface Visit {
  reference: string;
  name: string;
  mobile: string;
  slots: Booking[];
  tab: Tab;
}

function toVisits(list: Booking[], minute: number): Visit[] {
  const groups = new Map<string, Booking[]>();
  for (const b of list) if (b.status !== "blocked" && b.status !== "held") groups.set(b.reference, [...(groups.get(b.reference) ?? []), b]);
  return [...groups.values()]
    .map((group) => {
      const slots = group.sort((a, b) => a.startMinute - b.startMinute);
      const waiting = slots.filter((b) => b.status === "confirmed");
      const tab: Tab = waiting.some((b) => b.endMinute > minute) ? "expected" : slots.some((b) => b.status === "checked_in") ? "in" : "missed";
      return { reference: slots[0].reference, name: slots[0].name, mobile: slots[0].mobile, slots, tab };
    })
    .sort((a, b) => a.slots[0].startMinute - b.slots[0].startMinute);
}

/** "Court Two, 6 PM – 8:30 PM", joining times that run on. */
function when(slots: Booking[]) {
  const runs: { courtId: string; from: number; to: number }[] = [];
  for (const b of slots) {
    const run = runs.find((r) => r.courtId === b.courtId && r.to === b.startMinute);
    if (run) run.to = b.endMinute;
    else runs.push({ courtId: b.courtId, from: b.startMinute, to: b.endMinute });
  }
  return runs.map((r) => `${getCourt(r.courtId)?.name}, ${rangeLabel(r.from, r.to)}`).join(" · ");
}

/** "L. Mendoza, S. Aquino and 3 more" */
function names(list: Visit[]) {
  const first = list.slice(0, 2).map((v) => v.name).join(", ");
  return list.length > 2 ? `${first} and ${list.length - 2} more` : first;
}

const digits = (s: string) => s.replace(/\D/g, "").replace(/^63/, "0");

export function FrontDesk() {
  const [now, setNow] = useState(() => new Date());
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("expected");
  const [seen, setSeen] = useState<string>(); // who was missing when that list was last opened
  const [sel, setSel] = useState<{ courtId: string; m: number } | null>(null);
  const [scan, setScan] = useState<{ code?: string } | null>(null);
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 20_000);
    return () => clearInterval(id);
  }, []);

  const minute = now.getHours() * 60 + now.getMinutes();
  const slot = Math.floor(minute / STEP) * STEP;
  const { list, ready, error, retry } = useBookings(toISODate(now));
  const { saving, mark } = useBookingActions();
  const visits = toVisits(list, minute);
  const term = q.trim().toLowerCase();
  const phone = digits(q);
  // Searching looks through the whole day, whichever tab is open
  const shown = term
    ? visits.filter((v) => v.name.toLowerCase().includes(term) || v.reference.toLowerCase().includes(term) || (phone.length > 3 && digits(v.mobile).includes(phone)))
    : visits.filter((v) => v.tab === tab);
  const expected = visits.filter((v) => v.tab === "expected");
  const here = visits.filter((v) => v.tab === "in").reverse();
  const missed = visits.filter((v) => v.tab === "missed").reverse();
  const missing = missed.map((v) => v.reference).join();
  const late = expected.filter((v) => v.slots.some((b) => b.status === "confirmed" && b.startMinute < minute && b.endMinute > minute)).length;
  const next = expected[0]?.slots.find((b) => b.status === "confirmed");
  const show = (t: Tab) => {
    setTab(t);
    setQ("");
    if (t === "missed") setSeen(missing);
  };

  const checkIn = (v: Visit) => {
    const slots = v.slots.filter((b) => b.status === "confirmed" || b.status === "no_show");
    mark(slots, "checked_in", `${v.name} checked in · ${when(slots)}`, () => setQ(""));
  };

  return (
    <>
      <PageHead title="Front desk"><Clock /></PageHead>
      <BookingsNotice ready={ready} error={error} retry={retry} />
      {ready && <>

      <div className="grid gap-2.5 min-[340px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {COURTS.map((c) => {
          const at = (m: number) => slotAt(list, c.id, m);
          const b = minute >= open ? at(slot) : undefined;
          let until = b ? runOf(list, b).at(-1)!.endMinute : slot + STEP;
          while (!b && until < close && !at(until)) until += STEP;
          const state = minute < open ? { text: "Closed", cls: "text-muted", sub: `Opens at ${minutesToLabel(open)}` }
            : !b ? { text: "Free", cls: "text-success", sub: until >= close ? "Until closing" : `Until ${minutesToLabel(until)}` }
            : b.status === "blocked" ? { text: "Blocked", cls: "text-muted", sub: `Until ${minutesToLabel(until)}` }
            : b.status === "held" ? { text: "Being booked", cls: "text-muted", sub: "A player is paying online now" }
            : { text: b.name, cls: "", sub: `${b.status === "checked_in" ? "Playing" : b.status === "no_show" ? "No-show" : "Not here yet"} · until ${minutesToLabel(until)}` };
          return (
            <Panel key={c.id} className="flex items-center justify-between gap-3 p-3.5 min-[340px]:flex-col min-[340px]:items-start sm:p-5">
              <div className="w-full min-w-0">
              <p className="text-[13px] text-muted sm:text-sm">{c.name}</p>
              <p className={cn("mt-0.5 truncate text-lg sm:mt-2 sm:text-xl font-medium tracking-[-0.02em]", state.cls)}>{state.text}</p>
              <p className="mt-0.5 text-[13px] leading-snug text-muted sm:mt-1 sm:text-sm">{state.sub}</p>
              </div>
              {minute >= open && (
                <Button size="sm" variant="outline" className="shrink-0 min-[340px]:mt-auto" onClick={() => setSel({ courtId: c.id, m: slot })}>
                  {b ? "Details" : <><Plus className="h-4 w-4" /> Walk-in</>}
                </Button>
              )}
            </Panel>
          );
        })}
      </div>

      <Panel className="mt-4">
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-[1.6fr_1fr_1fr]" role="group" aria-label="Show bookings">
          <Glance main label={TITLES.expected} count={expected.length} on={!term && tab === "expected"} onClick={() => show("expected")}>
            {late ? <span className="font-medium">{late} running late</span> : next ? `Next: ${expected[0].name}, ${minutesToLabel(next.startMinute)}` : "All done for today"}
          </Glance>
          <Glance label={TITLES.in} tone="success" count={here.length} on={!term && tab === "in"} onClick={() => show("in")}>
            {here.length ? names(here) : "Nobody yet"}
          </Glance>
          {/* Keeps pulsing until someone opens the list, and again when a new name joins it */}
          <Glance label={TITLES.missed} tone="warn" pulse={missed.length > 0 && tab !== "missed" && seen !== missing} count={missed.length} on={!term && tab === "missed"} onClick={() => show("missed")}>
            {missed.length ? names(missed) : "Nobody missing"}
          </Glance>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-medium">{term ? `${shown.length} found today` : TITLES[tab]}</h2>
          {/* USB scanners type the code and press Enter */}
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <form className="relative w-full sm:w-64 lg:w-72" onSubmit={(e) => { e.preventDefault(); const code = ticketReference(q); if (code) { setScan({ code }); setQ(""); } }}>
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input type="search" aria-label="Find a booking by name, mobile or reference" placeholder="Name, mobile or reference" value={q} onChange={(e) => setQ(e.target.value)} className="field !h-11 !pl-9 text-base sm:!h-10 sm:text-sm" />
            </form>
            <Button className="max-sm:hidden sm:h-10" onClick={() => setScan({})}><ScanLine className="h-4 w-4" /> Scan ticket</Button>
          </div>
        </div>
        <ul className="mt-3 divide-y divide-line">
            {shown.map((v) => {
              const next = v.slots.find((b) => b.status === "confirmed");
              const late = next && v.tab === "expected" ? minute - next.startMinute : 0;
              return (
                <li key={v.reference} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
                  <button onClick={() => { const b = next ?? v.slots[0]; setSel({ courtId: b.courtId, m: b.startMinute }); }} className="min-w-0 flex-1 basis-60 text-left hover:text-ball">
                    <span className="flex flex-wrap items-center gap-2.5">
                      {v.name}
                      <span className="font-mono text-xs text-muted">{v.reference}</span>
                      {late > 0 && <span className="rounded-md bg-danger/15 px-2 py-0.5 text-xs text-danger">{late} min late</span>}
                    </span>
                    <span className="mt-0.5 block text-sm text-muted">{when(v.slots)}</span>
                  </button>
                  {v.tab === "in" ? <span className="flex items-center gap-2 text-sm text-success"><UserCheck className="h-4 w-4" /> Checked in</span> : <Button variant={v.tab === "expected" ? "ball" : "outline"} disabled={saving} aria-label={`Check in ${v.name}`} onClick={() => checkIn(v)}><UserCheck className="h-4 w-4" /> Check in</Button>}
                </li>
              );
            })}
          {!shown.length && <li className="py-8 text-center text-sm text-muted">{term ? "No booking today matches that. For another day, open Bookings." : tab === "expected" ? "Nobody left to check in today." : tab === "in" ? "Nobody has checked in yet." : "Everyone has arrived so far."}</li>}
        </ul>
      </Panel>
      <div className="h-[calc(5rem+var(--host-badge,0px))] sm:hidden" />
      <ScanFab onClick={() => setScan({})} />
      </>}

      <AnimatePresence>
        {sel && <SlotDrawer key={`${toISODate(now)}${sel.courtId}${sel.m}`} date={now} {...sel} list={list} booking={slotAt(list, sel.courtId, sel.m)} onClose={() => setSel(null)} />}
        {scan && <ScanTicket key="scan" {...scan} today={toISODate(now)} minute={minute} onClose={() => setScan(null)} />}
      </AnimatePresence>
    </>
  );
}

/** Phones only: steps aside while reading down the page, comes back on the way up. */
function ScanFab({ onClick }: { onClick: () => void }) {
  const { scrollY } = useScroll();
  const [away, setAway] = useState(false);
  const from = useRef(0);
  useMotionValueEvent(scrollY, "change", (y) => {
    // iOS overshoots both ends of the page and springs back, which is not the user changing direction
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const at = Math.min(Math.max(y, 0), max);
    if (at < 8) setAway(false);
    else if (Math.abs(at - from.current) < 8) return;
    else setAway(at > from.current);
    from.current = at;
  });
  return (
    <button
      aria-label="Scan ticket"
      onClick={onClick}
      className={cn(
        "fixed bottom-[calc(1rem+env(safe-area-inset-bottom)+var(--host-badge,0px))] right-4 z-40 grid h-15 w-15 cursor-pointer place-items-center rounded-full bg-ball text-ink shadow-[0_12px_32px_rgb(0_0_0/0.55)] transition duration-300 ease-(--ease-out-expo) active:scale-95 motion-reduce:transition-none sm:hidden",
        away && "pointer-events-none translate-y-6 scale-50 opacity-0 focus-visible:pointer-events-auto focus-visible:translate-y-0 focus-visible:scale-100 focus-visible:opacity-100",
      )}
    >
      <ScanLine className="h-6 w-6" />
    </button>
  );
}

const TONES = {
  success: { text: "text-success", dot: "bg-success", idle: "border-success/25 bg-success/5 hover:border-success/60", on: "border-success bg-success/15" },
  warn: { text: "text-warn", dot: "bg-warn", idle: "border-warn/25 bg-warn/5 hover:border-warn/60", on: "border-warn bg-warn/15" },
};

/** One group of today's bookings: how many, and who. Opens that list. */
function Glance({ label, count, on, onClick, children, main, tone = "success", pulse }: { label: string; count: number; on: boolean; onClick: () => void; children: ReactNode; main?: boolean; tone?: keyof typeof TONES; pulse?: boolean }) {
  const t = TONES[tone];
  return (
    <button
      aria-pressed={on}
      onClick={onClick}
      className={cn("group min-w-0 cursor-pointer rounded-xl border p-3 text-left transition duration-200 sm:p-4 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99]", main ? cn("col-span-2 lg:col-span-1", on ? "border-ball bg-ball text-ink" : "border-ball/40 bg-ball/10 hover:border-ball") : !count ? "border-line text-muted hover:border-line-strong" : on ? t.on : t.idle)}
    >
      <span className="flex items-center gap-1.5 whitespace-nowrap text-sm sm:gap-2.5">
        {!main && count > 0 && (
          <span aria-hidden className="relative h-2 w-2 shrink-0">
            {pulse && <span className={cn("absolute inset-0 animate-ring rounded-full", t.dot)} />}
            <span className={cn("absolute inset-0 rounded-full", t.dot)} />
          </span>
        )}
        {label}
        <span className={cn("ml-auto flex items-center gap-1 rounded-md text-xs max-sm:!bg-transparent sm:py-1 sm:pl-2.5 sm:pr-1.5 font-medium transition-colors", main && on ? "bg-ink/15" : on ? "bg-white/10 text-cream" : "bg-white/10 group-hover:bg-white/20")}>
          <span className="max-sm:sr-only">{on ? "Showing" : "View list"}</span>
          {on ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />}
        </span>
      </span>
      {/* A new key replays the pop whenever the number changes */}
      <span key={count} className={cn("mt-1 block origin-left animate-pop font-medium tabular-nums tracking-[-0.03em]", main ? "text-4xl" : "text-3xl", !main && count > 0 && t.text)}>{count}</span>
      <span className={cn("mt-1 block truncate text-sm", !(main && on) && "text-muted")}>{children}</span>
    </button>
  );
}
