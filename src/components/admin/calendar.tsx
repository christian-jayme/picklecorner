"use client";

import { AnimatePresence, motion } from "motion/react";
import { addDays, format, parseISO } from "date-fns";
import { Ban, ChevronLeft, ChevronRight, Search, UserCheck, UserX, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { priceForSlot } from "@/lib/pricing";
import { useCatalogue } from "@/lib/use-catalogue";
import { slotAt, type Booking, type Method } from "@/lib/store";
import { cn, formatPeso, minutesToLabel, toISODate } from "@/lib/utils";
import { COURTS, VENUE, getCourt } from "@/lib/venue";
import { BookingsNotice, PageHead, useStaff } from "./shell";
import { useBookingActions, useBookings } from "./use-bookings";

const HOURS = Array.from({ length: (VENUE.hours.close - VENUE.hours.open) / 60 }, (_, i) => VENUE.hours.open + i * 60);
const METHODS = (["Cash", "GCash", "Maya", "QR Ph", "Card"] as Method[]).map((value) => ({ value, label: value }));
const LOOK: Record<Booking["status"], { label: string; cls: string }> = {
  confirmed: { label: "Paid", cls: "bg-indigo-soft/25 border-indigo-soft/50" },
  checked_in: { label: "Checked in", cls: "bg-success/15 border-success/40" },
  no_show: { label: "No-show", cls: "bg-danger/15 border-danger/40" },
  blocked: { label: "Blocked", cls: "bg-white/5 border-line-strong text-muted" },
  held: { label: "Paying now", cls: "border-dashed border-line-strong text-muted" },
  cancelled: { label: "Cancelled", cls: "" },
};

export function CalendarBoard() {
  const [date, setDate] = useState(() => new Date());
  const [sel, setSel] = useState<{ courtId: string; m: number } | null>(null);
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
          {HOURS.map((m) => (
            <div key={m} className="group grid grid-cols-[4rem_repeat(4,1fr)] items-center gap-1.5 rounded-xl transition-colors hover:bg-ball/[0.07] has-[:focus-visible]:bg-ball/[0.07]">
              <span className="pl-2 text-xs text-muted transition-colors group-hover:font-medium group-hover:text-ball group-has-[:focus-visible]:text-ball">{minutesToLabel(m)}</span>
              {COURTS.map((c) => {
                const b = at(c.id, m);
                return (
                  <button
                    key={c.id}
                    onClick={() => setSel({ courtId: c.id, m })}
                    aria-label={b ? undefined : `${c.name}, ${minutesToLabel(m)}, open`}
                    className={cn("h-12 truncate rounded-xl border px-3 text-left text-sm transition-colors", b ? LOOK[b.status].cls : "border-transparent bg-white/[0.02] hover:border-ball/50 hover:bg-ball/10")}
                  >
                    {b && <><span className="block truncate leading-tight">{b.name}</span><span className="block truncate text-xs text-muted">{LOOK[b.status].label}{b.status !== "blocked" && b.status !== "held" && ` · ${b.method}`}</span></>}
                  </button>
                );
              })}
            </div>
          ))}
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
  const { saving, walkIn, block, reopen, mark } = useBookingActions();
  // Cancelling a paid online booking means a refund, so that stays with the owner or manager
  const mayCancel = staff.role !== "front_desk" || booking?.source === "walk_in";
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [method, setMethod] = useState<Method>("Cash");
  const [start, setStart] = useState(m);
  const [opened] = useState(() => new Date());
  const iso = toISODate(date);
  const priceAt = (h: number) => priceForSlot(courtId, date, h, rates, promotions).price;
  const price = priceAt(start);
  // Open hours on this court. Hours already over are left out, unless that's the one that was clicked.
  const from = iso === toISODate(opened) ? opened.getHours() * 60 : 0;
  const times = HOURS.filter((h) => h === m || h === start || (h >= from && !slotAt(list, courtId, h)))
    .map((h) => ({ value: h, label: `${minutesToLabel(h)} – ${minutesToLabel(h + 60)} · ${formatPeso(priceAt(h))}` }));

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const slot = { date: iso, courtId, startMinute: start };
  const sell = () => {
    // Someone paying at the counter for the hour that's running is already here
    const now = new Date();
    walkIn({ ...slot, name, mobile, method, price }, iso === toISODate(now) && now.getHours() * 60 === start, onClose);
  };
  const cancel = (b: Booking) => {
    const refund = !demo && b.source === "online";
    if (window.confirm(refund ? "Cancel this booking and reopen the slot? You'll still need to refund the player in PayMongo." : "Cancel this booking and reopen the slot?")) mark([b], "cancelled", refund ? "Booking cancelled. Refund the player in PayMongo." : "Booking cancelled", onClose);
  };

  return (
    <motion.div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label="Slot details" onClick={(e) => e.stopPropagation()} initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="absolute inset-y-0 right-0 flex w-full max-w-sm flex-col gap-6 overflow-y-auto border-l border-line bg-surface p-7">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="display text-2xl">{booking ? booking.name : "Open slot"}</h2>
            <p className="mt-2 text-sm text-muted">{getCourt(courtId)?.name} · {format(date, "EEE, MMM d")} · {minutesToLabel(booking ? m : start)}</p>
          </div>
          <button aria-label="Close" autoFocus onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full hairline"><X className="h-4 w-4" /></button>
        </div>
        {booking ? (
          <>
            {booking.status !== "blocked" && (
              <dl className="space-y-3 text-sm">
                {[["Reference", booking.reference], ["Status", LOOK[booking.status].label], ...(booking.status === "held" ? [] : [["Paid with", booking.method]]), ["Amount", formatPeso(booking.price)], ["Mobile", booking.mobile || "Not given"], ...(booking.by ? [["Last handled by", booking.by]] : [])].map(([k, v]) => (
                  <div key={k} className="flex justify-between border-b border-line pb-3"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            )}
            {booking.status === "held" ? (
              <p className="text-sm text-muted">This player is paying online now. If they don&rsquo;t finish in time, the slot opens again by itself.</p>
            ) : (
              <div className="space-y-3">
                {booking.status === "blocked" && <Button variant="ghost" className="w-full" disabled={saving} onClick={() => reopen(booking, onClose)}>Reopen slot</Button>}
                {(booking.status === "confirmed" || booking.status === "no_show") && <Button className="w-full" disabled={saving} onClick={() => mark([booking], "checked_in", "Checked in", onClose)}><span className="flex items-center gap-2"><UserCheck className="h-4 w-4" /> Check in</span></Button>}
                {booking.status === "confirmed" && <Button variant="outline" className="w-full" disabled={saving} onClick={() => mark([booking], "no_show", "Marked as no-show", onClose)}><span className="flex items-center gap-2"><UserX className="h-4 w-4" /> Mark no-show</span></Button>}
                {booking.status !== "blocked" && (mayCancel ? <Button variant="ghost" className="w-full text-danger" disabled={saving} onClick={() => cancel(booking)}>Cancel booking</Button> : <p className="text-sm text-muted">To cancel or refund a paid online booking, ask the owner or manager.</p>)}
              </div>
            )}
          </>
        ) : (
          <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (!saving) sell(); }}>
            <label className="block text-sm"><span className="mb-2 block text-muted">Time</span>
              <Select value={start} onChange={setStart} options={times} />
            </label>
            <label className="block text-sm"><span className="mb-2 block text-muted">Player name</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="block text-sm"><span className="mb-2 block text-muted">Mobile (optional)</span><input type="tel" className="field" value={mobile} onChange={(e) => setMobile(e.target.value)} /></label>
            <label className="block text-sm"><span className="mb-2 block text-muted">Paid with</span>
              <Select value={method} onChange={setMethod} options={METHODS} />
            </label>
            <Button type="submit" className="w-full" disabled={saving}>{saving ? "Saving" : `Save walk-in · ${formatPeso(price)}`}</Button>
            <Button type="button" variant="outline" className="w-full" disabled={saving} onClick={() => block(slot, onClose)}><span className="flex items-center gap-2"><Ban className="h-4 w-4" /> Block this slot</span></Button>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}
