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
import { addBookings, bookingsFor, isActive, setStatus, useStore, type Booking, type Method } from "@/lib/store";
import { bookingReference, cn, formatPeso, minutesToLabel, toISODate } from "@/lib/utils";
import { COURTS, VENUE, getCourt } from "@/lib/venue";
import { PageHead, useStaff } from "./shell";

const HOURS = Array.from({ length: (VENUE.hours.close - VENUE.hours.open) / 60 }, (_, i) => VENUE.hours.open + i * 60);
const METHODS = (["Cash", "GCash", "Maya", "QR Ph", "Card"] as Method[]).map((value) => ({ value, label: value }));
const LOOK: Record<Booking["status"], { label: string; cls: string }> = {
  confirmed: { label: "Paid", cls: "bg-indigo-soft/25 border-indigo-soft/50" },
  checked_in: { label: "Checked in", cls: "bg-success/15 border-success/40" },
  no_show: { label: "No-show", cls: "bg-danger/15 border-danger/40" },
  blocked: { label: "Blocked", cls: "bg-white/5 border-line-strong text-muted" },
  cancelled: { label: "Cancelled", cls: "" },
};

export function CalendarBoard() {
  const s = useStore();
  const { staff } = useStaff();
  const [date, setDate] = useState(() => new Date());
  const [sel, setSel] = useState<{ courtId: string; m: number } | null>(null);
  const [q, setQ] = useState("");
  const list = bookingsFor(date, s).filter(isActive);
  const at = (courtId: string, m: number) => list.find((b) => b.courtId === courtId && b.startMinute === m);

  const checkIn = (e: React.FormEvent) => {
    e.preventDefault();
    const hits = list.filter((b) => b.reference.toLowerCase() === q.trim().toLowerCase() && b.status === "confirmed");
    if (!hits.length) return void toast.error("No paid booking with that reference on this day.");
    hits.forEach((b) => setStatus(b.id, "checked_in", staff.name));
    toast.success(`${hits[0].name} checked in · ${hits.map((b) => `${getCourt(b.courtId)?.name} ${minutesToLabel(b.startMinute)}`).join(", ")}`);
    setQ("");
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

      <div className="overflow-x-auto rounded-xl hairline bg-surface p-4">
        <motion.div key={toISODate(date)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="min-w-[640px] space-y-1.5">
          <div className="grid grid-cols-[4rem_repeat(4,1fr)] gap-1.5 pb-2 text-sm font-medium">
            <span />
            {COURTS.map((c) => <span key={c.id}>{c.name}</span>)}
          </div>
          {HOURS.map((m) => (
            <div key={m} className="grid grid-cols-[4rem_repeat(4,1fr)] items-center gap-1.5">
              <span className="text-xs text-muted">{minutesToLabel(m)}</span>
              {COURTS.map((c) => {
                const b = at(c.id, m);
                return (
                  <button
                    key={c.id}
                    onClick={() => setSel({ courtId: c.id, m })}
                    aria-label={b ? undefined : `${c.name}, ${minutesToLabel(m)}, open`}
                    className={cn("h-12 truncate rounded-xl border px-3 text-left text-sm transition-colors", b ? LOOK[b.status].cls : "border-transparent bg-white/[0.02] hover:border-ball/50 hover:bg-ball/10")}
                  >
                    {b && <><span className="block truncate leading-tight">{b.name}</span><span className="block truncate text-xs text-muted">{LOOK[b.status].label}{b.status !== "blocked" && ` · ${b.method}`}</span></>}
                  </button>
                );
              })}
            </div>
          ))}
        </motion.div>
      </div>

      <AnimatePresence>
        {sel && <SlotDrawer key={`${sel.courtId}${sel.m}`} date={date} {...sel} booking={at(sel.courtId, sel.m)} onClose={() => setSel(null)} />}
      </AnimatePresence>
    </>
  );
}

export function SlotDrawer({ date, courtId, m, booking, onClose }: { date: Date; courtId: string; m: number; booking?: Booking; onClose: () => void }) {
  const { rates, promotions } = useCatalogue();
  const { staff } = useStaff();
  // Cancelling a paid online booking means a refund, so that stays with the owner or manager
  const mayCancel = staff.role !== "front_desk" || booking?.source === "walk_in";
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [method, setMethod] = useState<Method>("Cash");
  const price = priceForSlot(courtId, date, m, rates, promotions).price;
  const iso = toISODate(date);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const create = (blocked: boolean) => {
    // Someone paying at the counter for the hour that's running is already here
    const now = new Date();
    const here = !blocked && iso === toISODate(now) && now.getHours() * 60 === m;
    addBookings([{ id: `${iso}|${courtId}|${m}`, reference: bookingReference(), date: iso, courtId, startMinute: m, name: blocked ? "Closed" : name.trim() || "Walk-in", mobile: blocked ? "" : mobile.trim(), method, source: "walk_in", status: blocked ? "blocked" : here ? "checked_in" : "confirmed", price: blocked ? 0 : price, by: staff.name }]);
    toast.success(blocked ? "Slot blocked" : here ? "Walk-in saved and checked in" : "Walk-in saved");
    onClose();
  };
  const set = (status: Booking["status"], msg: string) => {
    setStatus(booking!.id, status, staff.name);
    toast.success(msg);
    onClose();
  };

  return (
    <motion.div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label="Slot details" onClick={(e) => e.stopPropagation()} initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="absolute inset-y-0 right-0 flex w-full max-w-sm flex-col gap-6 overflow-y-auto border-l border-line bg-surface p-7">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="display text-2xl">{booking ? booking.name : "Open slot"}</h2>
            <p className="mt-2 text-sm text-muted">{getCourt(courtId)?.name} · {format(date, "EEE, MMM d")} · {minutesToLabel(m)}</p>
          </div>
          <button aria-label="Close" autoFocus onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full hairline"><X className="h-4 w-4" /></button>
        </div>
        {booking ? (
          <>
            {booking.status !== "blocked" && (
              <dl className="space-y-3 text-sm">
                {[["Reference", booking.reference], ["Status", LOOK[booking.status].label], ["Paid with", booking.method], ["Amount", formatPeso(booking.price)], ["Mobile", booking.mobile || "Not given"], ...(booking.by ? [["Last handled by", booking.by]] : [])].map(([k, v]) => (
                  <div key={k} className="flex justify-between border-b border-line pb-3"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            )}
            <div className="space-y-3">
              {booking.status !== "blocked" && booking.status !== "checked_in" && <Button className="w-full" onClick={() => set("checked_in", "Checked in")}><span className="flex items-center gap-2"><UserCheck className="h-4 w-4" /> Check in</span></Button>}
              {booking.status === "confirmed" && <Button variant="outline" className="w-full" onClick={() => set("no_show", "Marked as no-show")}><span className="flex items-center gap-2"><UserX className="h-4 w-4" /> Mark no-show</span></Button>}
              {!mayCancel ? <p className="text-sm text-muted">To cancel or refund a paid online booking, ask the owner or manager.</p> : <Button variant="ghost" className="w-full text-danger" onClick={() => { if (booking.status === "blocked" || window.confirm("Cancel this booking and reopen the slot?")) set("cancelled", booking.status === "blocked" ? "Slot reopened" : "Booking cancelled"); }}>{booking.status === "blocked" ? "Reopen slot" : "Cancel booking"}</Button>}
            </div>
          </>
        ) : (
          <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); create(false); }}>
            <label className="block text-sm"><span className="mb-2 block text-muted">Player name</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="block text-sm"><span className="mb-2 block text-muted">Mobile (optional)</span><input type="tel" className="field" value={mobile} onChange={(e) => setMobile(e.target.value)} /></label>
            <label className="block text-sm"><span className="mb-2 block text-muted">Paid with</span>
              <Select value={method} onChange={setMethod} options={METHODS} />
            </label>
            <Button type="submit" className="w-full">{`Save walk-in · ${formatPeso(price)}`}</Button>
            <Button type="button" variant="outline" className="w-full" onClick={() => create(true)}><span className="flex items-center gap-2"><Ban className="h-4 w-4" /> Block this slot</span></Button>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}
