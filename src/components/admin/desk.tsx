"use client";

import { AnimatePresence } from "motion/react";
import { format } from "date-fns";
import { Plus, Search, UserCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { bookingsFor, isActive, setStatus, useStore, type Booking } from "@/lib/store";
import { cn, minutesToLabel, toISODate } from "@/lib/utils";
import { COURTS, VENUE, getCourt } from "@/lib/venue";
import { SlotDrawer } from "./calendar";
import { PageHead, Panel, useStaff } from "./shell";

type Tab = "expected" | "in" | "missed";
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
  for (const b of list) if (b.status !== "blocked") groups.set(b.reference, [...(groups.get(b.reference) ?? []), b]);
  return [...groups.values()]
    .map((group) => {
      const slots = group.sort((a, b) => a.startMinute - b.startMinute);
      const waiting = slots.filter((b) => b.status === "confirmed");
      const tab: Tab = waiting.some((b) => b.startMinute + 60 > minute) ? "expected" : slots.some((b) => b.status === "checked_in") ? "in" : "missed";
      return { reference: slots[0].reference, name: slots[0].name, mobile: slots[0].mobile, slots, tab };
    })
    .sort((a, b) => a.slots[0].startMinute - b.slots[0].startMinute);
}

/** "Court Two, 6 PM – 8 PM", joining hours that run on. */
function when(slots: Booking[]) {
  const runs: { courtId: string; from: number; to: number }[] = [];
  for (const b of slots) {
    const run = runs.find((r) => r.courtId === b.courtId && r.to === b.startMinute);
    if (run) run.to += 60;
    else runs.push({ courtId: b.courtId, from: b.startMinute, to: b.startMinute + 60 });
  }
  return runs.map((r) => `${getCourt(r.courtId)?.name}, ${minutesToLabel(r.from)} – ${minutesToLabel(r.to)}`).join(" · ");
}

const digits = (s: string) => s.replace(/\D/g, "").replace(/^63/, "0");

export function FrontDesk() {
  const s = useStore();
  const { staff } = useStaff();
  const [now, setNow] = useState(() => new Date());
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("expected");
  const [sel, setSel] = useState<{ courtId: string; m: number } | null>(null);
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 20_000);
    return () => clearInterval(id);
  }, []);

  const minute = now.getHours() * 60 + now.getMinutes();
  const hour = Math.floor(minute / 60) * 60;
  const list = bookingsFor(now, s).filter(isActive);
  const visits = toVisits(list, minute);
  const term = q.trim().toLowerCase();
  const phone = digits(q);
  // Searching looks through the whole day, whichever tab is open
  const shown = term
    ? visits.filter((v) => v.name.toLowerCase().includes(term) || v.reference.toLowerCase().includes(term) || (phone.length > 3 && digits(v.mobile).includes(phone)))
    : visits.filter((v) => v.tab === tab);
  const tabs: [Tab, string][] = [["expected", "To check in"], ["in", "Checked in"], ["missed", "Didn’t arrive"]];

  const checkIn = (v: Visit) => {
    v.slots.filter((b) => b.status === "confirmed" || b.status === "no_show").forEach((b) => setStatus(b.id, "checked_in", staff.name));
    toast.success(`${v.name} checked in · ${when(v.slots)}`);
    setQ("");
  };

  return (
    <>
      <PageHead title="Front desk"><p className="text-muted tabular-nums">{format(now, "EEEE, MMMM d · h:mm a")}</p></PageHead>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {COURTS.map((c) => {
          const at = (m: number) => list.find((b) => b.courtId === c.id && b.startMinute === m);
          const b = minute >= open ? at(hour) : undefined;
          let until = hour + 60;
          while (until < close && (b ? at(until)?.reference === b.reference : !at(until))) until += 60;
          const state = minute < open ? { text: "Closed", cls: "text-muted", sub: `Opens at ${minutesToLabel(open)}` }
            : !b ? { text: "Free", cls: "text-success", sub: until >= close ? "Until closing" : `Until ${minutesToLabel(until)}` }
            : b.status === "blocked" ? { text: "Blocked", cls: "text-muted", sub: `Until ${minutesToLabel(until)}` }
            : { text: b.name, cls: "", sub: `${b.status === "checked_in" ? "Playing" : b.status === "no_show" ? "No-show" : "Not here yet"} · until ${minutesToLabel(until)}` };
          return (
            <Panel key={c.id} className="flex flex-col p-5">
              <p className="text-sm text-muted">{c.name}</p>
              <p className={cn("mt-2 truncate text-xl font-medium tracking-[-0.02em]", state.cls)}>{state.text}</p>
              <p className="mt-1 text-sm text-muted">{state.sub}</p>
              {minute >= open && (
                <Button size="sm" variant="outline" className="mt-4 self-start" onClick={() => setSel({ courtId: c.id, m: hour })}>
                  {b ? "Details" : <><Plus className="h-4 w-4" /> Walk-in</>}
                </Button>
              )}
            </Panel>
          );
        })}
      </div>

      <Panel className="mt-4">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input type="search" aria-label="Find a booking" placeholder="Name, mobile or booking reference" value={q} onChange={(e) => setQ(e.target.value)} className="field !h-14 !pl-11 text-lg" />
        </div>
        {!term && (
          <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Show bookings">
            {tabs.map(([k, label]) => (
              <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)} className={cn("h-10 rounded-lg px-4 text-sm transition-colors", tab === k ? "bg-ball text-ink" : "text-muted hairline hover:text-cream")}>
                {label} <span className="tabular-nums opacity-70">{visits.filter((v) => v.tab === k).length}</span>
              </button>
            ))}
          </div>
        )}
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
                  {v.tab === "in" ? <span className="flex items-center gap-2 text-sm text-success"><UserCheck className="h-4 w-4" /> Checked in</span> : <Button variant={v.tab === "expected" ? "ball" : "outline"} aria-label={`Check in ${v.name}`} onClick={() => checkIn(v)}><UserCheck className="h-4 w-4" /> Check in</Button>}
                </li>
              );
            })}
          {!shown.length && <li className="py-8 text-center text-sm text-muted">{term ? "No booking today matches that. For another day, open Bookings." : tab === "expected" ? "Nobody left to check in today." : tab === "in" ? "Nobody has checked in yet." : "Everyone has arrived so far."}</li>}
        </ul>
      </Panel>

      <AnimatePresence>
        {sel && <SlotDrawer key={`${toISODate(now)}${sel.courtId}${sel.m}`} date={now} {...sel} booking={list.find((b) => b.courtId === sel.courtId && b.startMinute === sel.m)} onClose={() => setSel(null)} />}
      </AnimatePresence>
    </>
  );
}
