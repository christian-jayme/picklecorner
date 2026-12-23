"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChangeTime } from "@/components/change-time";
import { Logo } from "@/components/site/logo";
import { Button, LinkButton } from "@/components/ui/button";
import { manilaToday } from "@/lib/booking-window";
import { canShorten, lengthLabel, rangeLabel, runOf, type Change } from "@/lib/slots";
import { bookingsFor, changeSample, isActive, slotAt, useStore, type Booking } from "@/lib/store";
import { useCatalogue } from "@/lib/use-catalogue";
import { formatPeso, localMobile } from "@/lib/utils";
import { VENUE, getCourt } from "@/lib/venue";
import { ContactDesk } from "./date-picker";

const nowMinute = () => new Date().getHours() * 60 + new Date().getMinutes();
const upcoming = (b: Booking) => (b.status === "confirmed" || b.status === "checked_in") && (b.date > manilaToday() || (b.date === manilaToday() && b.endMinute > nowMinute()));

const post = (body: object) => fetch("/api/manage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Players find a booking with its reference and mobile number, then add time or take some off. */
export function ManageBooking() {
  const params = useSearchParams();
  const store = useStore();
  const [reference, setReference] = useState(params.get("ref") ?? "");
  const [mobile, setMobile] = useState("");
  const [found, setFound] = useState<{ demo: boolean; reference: string; mobile: string; list: Booking[] }>();
  const [busy, setBusy] = useState(false);

  const find = async (ref = reference.trim().toUpperCase(), phone = localMobile(mobile)) => {
    setBusy(true);
    try {
      const res = await post({ action: "find", reference: ref, mobile: phone });
      const data = await res.json();
      if (!res.ok) return void toast.error(data.error);
      setFound({ demo: data.mode === "demo", reference: ref, mobile: phone, list: data.bookings ?? [] });
    } catch {
      toast.error("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  // In the demo, bookings made in this browser stand in for the database
  const list = !found ? [] : !found.demo ? found.list
    : [...new Set(store.bookings.filter((b) => b.reference === found.reference).map((b) => b.date))]
        .flatMap((d) => bookingsFor(parseISO(d), store))
        .filter((b) => b.reference === found.reference && localMobile(b.mobile) === found.mobile);
  const plays: Booking[][] = [];
  const upcomingList = list.filter(upcoming);
  for (const b of upcomingList) if (!plays.some((p) => p.some((x) => x.id === b.id))) plays.push(runOf(upcomingList, b));
  plays.sort((a, b) => a[0].date.localeCompare(b[0].date) || a[0].startMinute - b[0].startMinute);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-20 pt-6 sm:px-6">
      <header className="mb-10 flex items-center justify-between">
        <Link href="/" aria-label="PickleCorner home"><Logo /></Link>
        <LinkButton href="/book" size="sm" variant="outline">Book a court</LinkButton>
      </header>
      <h1 className="display text-4xl sm:text-5xl">Change a booking.</h1>
      <p className="mt-4 leading-relaxed text-muted">Add time whenever the court is free. You can take time off until the day before you play.</p>

      <form className="mt-8 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); find(); }}>
        <label className="block text-sm"><span className="mb-2 block text-muted">Booking reference</span><input required className="field font-mono" autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value.toUpperCase())} /></label>
        <label className="block text-sm"><span className="mb-2 block text-muted">Mobile number</span><input required type="tel" autoComplete="tel" className="field" value={mobile} onChange={(e) => setMobile(e.target.value)} /></label>
        <Button type="submit" className="h-12" loading={busy}>Find it</Button>
      </form>

      {found && (
        <section className="mt-10 space-y-4" aria-live="polite">
          {plays.map((play) => <Play key={play.map((b) => `${b.id}${b.startMinute}${b.endMinute}`).join()} play={play} demo={found.demo} who={found} onChanged={() => find(found.reference, found.mobile)} />)}
          {!plays.length && <ContactDesk>We couldn&rsquo;t find an upcoming booking with that reference and mobile number. Check both, or message us and we&rsquo;ll look for it.</ContactDesk>}
        </section>
      )}
    </div>
  );
}

function Play({ play, demo, who, onChanged }: { play: Booking[]; demo: boolean; who: { reference: string; mobile: string }; onChanged: () => void }) {
  const store = useStore();
  const { rates, promotions } = useCatalogue();
  const [open, setOpen] = useState(false);
  const [taken, setTaken] = useState<Set<number>>();
  const [saving, setSaving] = useState(false);
  const { date, courtId } = play[0];
  const day = parseISO(date);
  const start = play[0].startMinute;
  const end = play[play.length - 1].endMinute;
  const mayShorten = canShorten(date);

  useEffect(() => {
    if (!open || demo) return;
    const stop = new AbortController();
    fetch(`/api/availability?date=${date}`, { signal: stop.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const { busy }: { busy: { courtId: string; startMinute: number }[] } = await r.json();
        setTaken(new Set(busy.filter((b) => b.courtId === courtId).map((b) => b.startMinute)));
      })
      .catch(() => {
        if (stop.signal.aborted) return;
        toast.error("We couldn't load the schedule. Please try again.");
        setOpen(false);
      });
    return () => stop.abort();
  }, [open, demo, date, courtId]);

  const samples = demo ? bookingsFor(day, store).filter(isActive) : [];
  const isFree = (m: number) => (demo ? !slotAt(samples, courtId, m) : !taken?.has(m));
  // The next half hour that hasn't started
  const earliest = date === manilaToday() ? Math.max(VENUE.hours.open, Math.floor(nowMinute() / VENUE.slotMinutes + 1) * VENUE.slotMinutes) : VENUE.hours.open;

  const save = async (plan: Change, from: number, to: number) => {
    setSaving(true);
    try {
      if (demo) {
        changeSample(play, plan, from, to, { method: "GCash", source: "online", by: undefined });
      } else {
        const res = await post({ action: "change", reference: who.reference, mobile: who.mobile, id: play[0].id, from, to, amount: plan.amount });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error);
          if (res.status === 409) onChanged();
          return;
        }
        if (data.checkoutUrl) return void window.location.assign(data.checkoutUrl);
      }
      toast.success(`Your booking is now ${rangeLabel(from, to)}.`);
      if (!demo) onChanged();
    } catch {
      toast.error("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="rounded-xl bg-surface p-5 hairline sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-medium tracking-[-0.02em]">{rangeLabel(start, end)}</h2>
          <p className="mt-1 text-sm text-muted">{format(day, "EEEE, MMMM d")} · {getCourt(courtId)?.name} · {lengthLabel(end - start)}</p>
        </div>
        {!open && <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Change time</Button>}
      </div>
      {open && (
        <div className="mt-5 space-y-5 border-t border-line pt-5">
          {!demo && !taken ? <p role="status" className="text-sm text-muted">Checking what&rsquo;s free</p> : (
            <ChangeTime play={play} day={day} isFree={isFree} earliest={earliest} shorten={mayShorten} rates={rates} promotions={promotions}>
              {(plan, from, to) => (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <p className="text-sm text-muted"><span className="block text-[15px] text-cream">{plan.kind === "extend" ? `${lengthLabel(plan.minutes)} more` : `${lengthLabel(plan.minutes)} less`}</span>{plan.kind === "extend" ? "Pay now to keep the time" : `We'll refund ${formatPeso(plan.amount)}`}</p>
                  <Button loading={saving} onClick={() => save(plan, from, to)}>{plan.kind === "extend" ? `Add for ${formatPeso(plan.amount)}` : "Shorten booking"}</Button>
                </div>
              )}
            </ChangeTime>
          )}
          {!mayShorten && <ContactDesk>You&rsquo;re playing today, so time can&rsquo;t be taken off online. Message us or call the front desk and we&rsquo;ll see what we can do.</ContactDesk>}
        </div>
      )}
    </article>
  );
}
