"use client";

import { AnimatePresence, motion } from "motion/react";
import { addDays, format, parseISO } from "date-fns";
import { Ban, ChevronLeft, ChevronRight, Clock, Search, UserCheck, UserX, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ChangeTime } from "@/components/change-time";
import { STARTS, STEP, canShorten, lengthLabel, priceForRange, rangeLabel, runOf, type Change } from "@/lib/slots";
import { useCatalogue } from "@/lib/use-catalogue";
import { slotAt, type Booking, type Method } from "@/lib/store";
import { cn, formatPeso, minutesToLabel, toISODate } from "@/lib/utils";
import { COURTS, VENUE, getCourt } from "@/lib/venue";
import { BookingsNotice, PageHead, useStaff } from "./shell";
import { useBookingActions, useBookings } from "./use-bookings";

const METHODS = (["Cash", "GCash", "Maya", "QR Ph", "Card"] as Method[]).map((value) => ({ value, label: value }));
const LOOK: Record<Booking["status"], { label: string; cls: string }> = {
  confirmed: { label: "Paid", cls: "bg-indigo-soft/25 border-indigo-soft/50" },
  checked_in: { label: "Checked in", cls: "bg-success/15 border-success/40" },
  no_show: { label: "No-show", cls: "bg-danger/15 border-danger/40" },
  blocked: { label: "Blocked", cls: "bg-white/5 border-line-strong text-muted" },
  held: { label: "Paying now", cls: "border-dashed border-line-strong text-muted" },
  cancelled: { label: "Cancelled", cls: "" },
};

/** Grid rows from one time to another. */
const rows = (from: number, to = from + STEP) => `${(from - VENUE.hours.open) / STEP + 1} / ${(to - VENUE.hours.open) / STEP + 1}`;

/** A court's day as the board draws it: each booking as one block, each free half hour on its own. */
function cells(list: Booking[], courtId: string) {
  const out: { from: number; to: number; booking?: Booking }[] = [];
  for (const m of STARTS) {
    const booking = slotAt(list, courtId, m);
    const last = out.at(-1);
    if (booking && last?.booking && runOf(list, booking).includes(last.booking)) last.to = m + STEP;
    else out.push({ from: m, to: m + STEP, booking });
  }
  return out;
}

export function CalendarBoard() {
  const [date, setDate] = useState(() => new Date());
  const [sel, setSel] = useState<{ courtId: string; m: number } | null>(null);
  const [lit, setLit] = useState<{ from: number; to: number } | null>(null); // the time being pointed at
  const [q, setQ] = useState("");
  const { list, ready, error, retry } = useBookings(toISODate(date));
  const { saving, mark } = useBookingActions();
  const at = (courtId: string, m: number) => slotAt(list, courtId, m);

  const checkIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !ready) return;
    const hits = list.filter((b) => b.reference.toLowerCase() === q.trim().toLowerCase() && b.status === "confirmed");
    if (!hits.length) return void toast.error("No paid booking with that reference on this day.");
    mark(hits, "checked_in", `${hits[0].name} checked in · ${hits.map((b) => `${getCourt(b.courtId)?.name} ${minutesToLabel(b.startMinute)}`).join(", ")}`, () => setQ(""));
  };

  return (
    <>
      <PageHead title="Bookings">
        <form onSubmit={checkIn} className="relative">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input aria-label="Check in by reference" placeholder="Reference to check in" value={q} onChange={(e) => setQ(e.target.value)} className="field !h-11 !w-60 !pl-11" />
        </form>
        <div className="flex h-11 items-center rounded-full hairline">
          <button aria-label="Previous day" className="grid h-11 w-11 place-items-center" onClick={() => setDate(addDays(date, -1))}><ChevronLeft className="h-4 w-4" /></button>
          <label className="flex items-center gap-1 text-sm">
            {format(date, "EEE")}
            <input type="date" aria-label="Go to date" value={toISODate(date)} onChange={(e) => e.target.value && setDate(parseISO(e.target.value))} className="bg-transparent text-sm tabular-nums" />
          </label>
          <button aria-label="Next day" className="grid h-11 w-11 place-items-center" onClick={() => setDate(addDays(date, 1))}><ChevronRight className="h-4 w-4" /></button>
        </div>
      </PageHead>
      <BookingsNotice ready={ready} error={error} retry={retry} />

      {ready && <div className="overflow-x-auto rounded-xl hairline bg-surface p-4">
        <motion.div key={toISODate(date)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="min-w-[640px] space-y-1.5">
          <div className="grid grid-cols-[4rem_repeat(4,1fr)] gap-1.5 pb-2 text-sm font-medium">
            <span />
            {COURTS.map((c) => <span key={c.id}>{c.name}</span>)}
          </div>
          <div className="grid grid-cols-[4rem_repeat(4,1fr)] gap-x-1.5" style={{ gridTemplateRows: `repeat(${STARTS.length}, 1.75rem)` }} onPointerLeave={() => setLit(null)}>
            {lit && <span aria-hidden className="rounded-xl bg-ball/[0.07]" style={{ gridColumn: "1 / -1", gridRow: rows(lit.from, lit.to) }} />}
            {STARTS.map((m) => {
              const on = lit && m >= lit.from && m < lit.to;
              return <span key={m} className={cn("pl-2 pt-1.5 text-xs transition-colors", on ? "font-medium text-ball" : m % 60 ? "text-transparent" : "text-muted")} style={{ gridColumn: 1, gridRow: rows(m) }}>{minutesToLabel(m)}</span>;
            })}
            {COURTS.flatMap((c, i) => cells(list, c.id).map(({ from, to, booking: b }) => {
              const light = () => setLit({ from, to });
              const short = to - from <= STEP;
              return (
                <button
                  key={`${c.id}${from}`}
                  onClick={() => setSel({ courtId: c.id, m: from })}
                  onPointerEnter={light}
                  onFocus={light}
                  aria-label={b ? `${c.name}, ${rangeLabel(from, to)}, ${b.name}, ${LOOK[b.status].label}` : `${c.name}, ${minutesToLabel(from)}, open`}
                  style={{ gridColumn: i + 2, gridRow: rows(from, to) }}
                  className={cn("min-w-0 border px-3 text-left text-sm transition-colors", b ? cn("mb-1 rounded-xl", short ? "" : "flex flex-col justify-start py-1.5", LOOK[b.status].cls) : cn("border-transparent bg-white/[0.02] hover:border-ball/50 hover:bg-ball/10", from % 60 ? "mb-1 rounded-b-xl" : "rounded-t-xl"))}
                >
                  {b && <><span className={cn("truncate leading-tight", short ? "mr-2 inline" : "block")}>{b.name}</span><span className={cn("truncate text-xs text-muted", short ? "inline" : "block")}>{LOOK[b.status].label}{b.status !== "blocked" && b.status !== "held" && ` · ${b.method}`}{to - from > 60 && ` · ${rangeLabel(from, to)}`}</span></>}
                </button>
              );
            }))}
          </div>
        </motion.div>
      </div>}

      <AnimatePresence>
        {sel && <SlotDrawer key={`${sel.courtId}${sel.m}`} date={date} {...sel} list={list} booking={at(sel.courtId, sel.m)} onClose={() => setSel(null)} />}
      </AnimatePresence>
    </>
  );
}

export function SlotDrawer({ date, courtId, m, list, booking: current, onClose }: { date: Date; courtId: string; m: number; list: Booking[]; booking?: Booking; onClose: () => void }) {
  // Stays as it was opened, so a refresh behind it can't swap the form for something else mid-use
  const [booking] = useState(current);
  const { rates, promotions } = useCatalogue();
  const { staff, demo } = useStaff();
  const { saving, walkIn, block, reopen, mark, change } = useBookingActions();
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [method, setMethod] = useState<Method>("Cash");
  const [opened] = useState(() => new Date());
  const [changing, setChanging] = useState(false);
  // The booking with any time added to it since, handled as one
  const [play] = useState(() => (current ? runOf(list, current) : []));
  const iso = toISODate(date);
  const isFree = (h: number) => {
    const b = slotAt(list, courtId, h);
    return !b || b.status === "no_show";
  };
  const freeUntil = (h: number) => {
    let end = h + STEP;
    while (end < VENUE.hours.close && isFree(end)) end += STEP;
    return end;
  };
  const [start, setStart] = useState(m);
  const [end, setEnd] = useState(() => Math.min(m + 60, freeUntil(m)));
  // Times already over are left out, unless that's the one that was clicked
  const now = iso === toISODate(opened) ? Math.floor((opened.getHours() * 60 + opened.getMinutes()) / STEP) * STEP : 0;
  const starts = STARTS.filter((h) => h === m || h === start || (h >= now && isFree(h)));
  const last = freeUntil(start);
  const ends = STARTS.map((h) => h + STEP).filter((h) => h === end || (h > start && h <= last));
  const pickStart = (h: number) => {
    setStart(h);
    setEnd(Math.min(h + end - start, freeUntil(h))); // keep the length when it fits
  };
  const price = priceForRange(courtId, date, start, end, rates, promotions);
  const online = play.some((b) => b.source === "online");
  // Cancelling a paid online booking means a refund, so that stays with the owner or manager
  const mayCancel = staff.role !== "front_desk" || !online;
  const mayShorten = staff.role === "owner" || canShorten(iso);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const slot = { date: iso, courtId, startMinute: start, endMinute: end };
  const sell = () => {
    // Someone paying at the counter for time that's running is already here
    const at = new Date();
    const minute = at.getHours() * 60 + at.getMinutes();
    walkIn({ ...slot, name, mobile, method, price }, iso === toISODate(at) && minute >= start && minute < end, onClose);
  };
  const cancel = () => {
    const refund = !demo && online;
    if (window.confirm(refund ? "Cancel this booking and reopen the slot? You'll still need to send the player their refund." : "Cancel this booking and reopen the slot?")) mark(play, "cancelled", refund ? "Booking cancelled. Send the player their refund." : "Booking cancelled", onClose);
  };
  const shorten = (plan: Change, from: number, to: number) => {
    // Money from an online payment goes back through the payment provider, not the till
    const viaOnline = !demo && plan.kind === "shorten" && play.some((b, i) => b.source === "online" && plan.totals[i] < b.price);
    const done = viaOnline ? `Now ${rangeLabel(from, to)}. The refund is on the owner's dashboard.` : `Now ${rangeLabel(from, to)}. Give back ${formatPeso(plan.amount)}.`;
    change(play, plan, from, to, method, done, onClose);
  };

  return (
    <motion.div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label="Slot details" onClick={(e) => e.stopPropagation()} initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="absolute inset-y-0 right-0 flex w-full max-w-sm flex-col gap-6 overflow-y-auto border-l border-line bg-surface p-7">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="display text-2xl">{booking ? booking.name : "Open slot"}</h2>
            <p className="mt-2 text-sm text-muted">{getCourt(courtId)?.name} · {format(date, "EEE, MMM d")} · {booking ? rangeLabel(play[0].startMinute, play[play.length - 1].endMinute) : rangeLabel(start, end)}</p>
          </div>
          <button aria-label="Close" autoFocus onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full hairline"><X className="h-4 w-4" /></button>
        </div>
        {booking ? (
          <>
            {booking.status !== "blocked" && (
              <dl className="space-y-3 text-sm">
                {[["Reference", booking.reference], ["Status", LOOK[booking.status].label], ...(booking.status === "held" ? [] : [["Paid with", [...new Set(play.map((b) => b.method))].join(", ")]]), ["Amount", formatPeso(play.reduce((a, b) => a + b.price, 0))], ["Mobile", booking.mobile || "Not given"], ...(booking.by ? [["Last handled by", booking.by]] : [])].map(([k, v]) => (
                  <div key={k} className="flex justify-between border-b border-line pb-3"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            )}
            {booking.status === "held" ? (
              <p className="text-sm text-muted">This player is paying online now. If they don&rsquo;t finish in time, the slot opens again by itself.</p>
            ) : (
              <div className="space-y-3">
                {booking.status === "blocked" && <Button variant="ghost" className="w-full" disabled={saving} onClick={() => reopen(booking, onClose)}>Reopen slot</Button>}
                {play.some((b) => b.status === "confirmed" || b.status === "no_show") && <Button className="w-full" disabled={saving} onClick={() => mark(play.filter((b) => b.status !== "checked_in"), "checked_in", "Checked in", onClose)}><span className="flex items-center gap-2"><UserCheck className="h-4 w-4" /> Check in</span></Button>}
                {play.every((b) => b.status === "confirmed") && <Button variant="outline" className="w-full" disabled={saving} onClick={() => mark(play, "no_show", "Marked as no-show", onClose)}><span className="flex items-center gap-2"><UserX className="h-4 w-4" /> Mark no-show</span></Button>}
                {(booking.status === "confirmed" || booking.status === "checked_in") && (changing ? (
                  <div className="space-y-5 border-y border-line py-5">
                    <ChangeTime play={play} day={date} isFree={isFree} earliest={Math.max(VENUE.hours.open, now)} shorten={mayShorten} rates={rates} promotions={promotions}>
                      {(plan, from, to) => plan.kind === "extend" ? (
                        <>
                          <label className="block text-sm"><span className="mb-2 block text-muted">Paid with</span><Select value={method} onChange={setMethod} options={METHODS} /></label>
                          <Button className="w-full" disabled={saving} onClick={() => change(play, plan, from, to, method, `Now ${rangeLabel(from, to)}`, onClose)}>{saving ? "Saving" : `Add ${lengthLabel(plan.minutes)} · ${formatPeso(plan.amount)}`}</Button>
                        </>
                      ) : (
                        <Button className="w-full" disabled={saving} onClick={() => shorten(plan, from, to)}>{saving ? "Saving" : `Take off ${lengthLabel(plan.minutes)} · refund ${formatPeso(plan.amount)}`}</Button>
                      )}
                    </ChangeTime>
                    {!mayShorten && <p className="text-sm text-muted">This day has passed, so only the owner or manager can take time off.</p>}
                  </div>
                ) : <Button variant="outline" className="w-full" disabled={saving} onClick={() => setChanging(true)}><span className="flex items-center gap-2"><Clock className="h-4 w-4" /> Change time</span></Button>)}
                {booking.status !== "blocked" && (mayCancel ? <Button variant="ghost" className="w-full text-danger" disabled={saving} onClick={cancel}>Cancel booking</Button> : <p className="text-sm text-muted">To cancel or refund a paid online booking, ask the owner or manager.</p>)}
              </div>
            )}
          </>
        ) : (
          <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (!saving) sell(); }}>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm"><span className="mb-2 block text-muted">From</span><Select value={start} onChange={pickStart} options={starts.map((value) => ({ value, label: minutesToLabel(value) }))} /></label>
              <label className="block text-sm"><span className="mb-2 block text-muted">Until</span><Select value={end} onChange={setEnd} options={ends.map((value) => ({ value, label: minutesToLabel(value) }))} /></label>
            </div>
            <label className="block text-sm"><span className="mb-2 block text-muted">Player name</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="block text-sm"><span className="mb-2 block text-muted">Mobile (optional)</span><input type="tel" className="field" value={mobile} onChange={(e) => setMobile(e.target.value)} /></label>
            <label className="block text-sm"><span className="mb-2 block text-muted">Paid with</span>
              <Select value={method} onChange={setMethod} options={METHODS} />
            </label>
            <Button type="submit" className="w-full" disabled={saving}>{saving ? "Saving" : `Save ${lengthLabel(end - start)} · ${formatPeso(price)}`}</Button>
            <Button type="button" variant="outline" className="w-full" disabled={saving} onClick={() => block(slot, onClose)}><span className="flex items-center gap-2"><Ban className="h-4 w-4" /> Block this time</span></Button>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}
