"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { format, parseISO } from "date-fns";
import { ArrowLeft, Check, CreditCard, CupSoda, Dumbbell, Minus, Plus, QrCode, Shirt, Tag, Timer, Volleyball, Wallet, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ContactDesk, DatePicker } from "./date-picker";
import { RepeatPicker } from "./repeat-picker";
import { Logo } from "@/components/site/logo";
import { Button, LinkButton } from "@/components/ui/button";
import { CourtLoader, Skeleton } from "@/components/ui/loaders";
import { isPast } from "@/lib/availability";
import { MAX_HOURS_PER_DAY, MAX_ORDER_HOURS, lastBookable, maxSessions, repeatDates } from "@/lib/booking-window";
import { computeTotals, priceForSlot } from "@/lib/pricing";
import { STARTS, STEP, joinSlots, lengthLabel, priceForRange, rangeLabel, type Range } from "@/lib/slots";
import { addBookings, bookingsFor, isActive, redeemCode, slotAt, slotId, useStore, type Booking, type Method } from "@/lib/store";
import { bookingReference, cn, formatPeso, minutesToLabel, toISODate } from "@/lib/utils";
import { useCatalogue } from "@/lib/use-catalogue";
import { ADDONS, COURTS, VENUE, getCourt, type PromoCode } from "@/lib/venue";

const EASE = [0.16, 1, 0.3, 1] as const;
const STEPS = ["Court & time", "Your details", "Payment", "Confirmed"];
const ADDON_ICONS = { paddle: Dumbbell, ball: Volleyball, drink: CupSoda, towel: Shirt, coach: Dumbbell };
const METHODS: { name: Method; note: string; icon: typeof QrCode }[] = [
  { name: "QR Ph", note: "Scan with any bank or e-wallet", icon: QrCode },
  { name: "GCash", note: "Approve in the app", icon: Zap },
  { name: "Maya", note: "Wallet or Maya card", icon: Wallet },
  { name: "Card", note: "Visa or Mastercard", icon: CreditCard },
];
const keyOf = (courtId: string, m: number) => `${courtId}|${m}`;

const takenOn = (list: Booking[]) => new Set(COURTS.flatMap((c) => STARTS.filter((m) => slotAt(list, c.id, m)).map((m) => keyOf(c.id, m))));
const minutesOf = (list: Range[]) => list.reduce((a, s) => a + s.endMinute - s.startMinute, 0);
const rangeKey = (s: Range) => `${s.date}|${s.courtId}|${s.startMinute}`;

const holdDeadline = () => Date.now() + VENUE.holdMinutes * 60_000;

interface Live {
  mode: "demo" | "live" | "error";
  days: Record<string, Set<string>>; // taken slots per loaded date
}

export function BookingFlow() {
  const params = useSearchParams();
  const router = useRouter();
  const store = useStore();
  const { rates, promotions } = useCatalogue();
  const [today] = useState(() => new Date());
  const todayISO = toISODate(today);
  const last = lastBookable(todayISO);
  const [iso, setIso] = useState(todayISO);
  const [weeks, setWeeks] = useState(0); // 0 = one-off
  const [wanted, setWanted] = useState(4);
  const [picked, setPicked] = useState<string[]>([]);
  const [step, setStep] = useState(0);
  const [addons, setAddons] = useState<Record<string, number>>({});
  const [form, setForm] = useState({ name: "", mobile: "", email: "" });
  const [touched, setTouched] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [code, setCode] = useState<string>();
  const [checked, setChecked] = useState<PromoCode[]>([]); // the entered code, as the server knows it
  const [checking, setChecking] = useState(false);
  const [method, setMethod] = useState<Method>("QR Ph");
  const [holdUntil, setHoldUntil] = useState(0);
  const [paying, setPaying] = useState(false);
  const [receipt, setReceipt] = useState<Omit<TicketProps, "name" | "method">>();
  const [live, setLive] = useState<Live>();
  const [reload, setReload] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const date = useMemo(() => parseISO(iso), [iso]);
  const max = weeks ? maxSessions(iso, last, weeks) : 1;
  const count = Math.min(wanted, max);
  const datesKey = (weeks ? repeatDates(iso, weeks, count) : [iso]).join(",");
  const dates = useMemo(() => datesKey.split(","), [datesKey]);
  const highlight = params.get("court");
  const cancelled = params.get("cancelled");

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/availability?date=${datesKey}`, { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const d: { mode: "demo" | "live"; busy: { date: string; courtId: string; startMinute: number }[] } = await r.json();
        const fresh: Live["days"] = Object.fromEntries(datesKey.split(",").map((x) => [x, new Set<string>()]));
        for (const b of d.busy) fresh[b.date]?.add(keyOf(b.courtId, b.startMinute));
        setLive((p) => ({ mode: d.mode, days: { ...p?.days, ...fresh } }));
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setLive({ mode: "error", days: {} });
      });
    return () => ctrl.abort();
  }, [datesKey, reload]);

  const ready = Boolean(live?.days[iso]);
  const allReady = dates.every((d) => live?.days[d]);
  const taken = useMemo(() => {
    if (live?.mode !== "demo") return live?.days ?? {};
    return Object.fromEntries(
      dates.map((d) => [d, takenOn(bookingsFor(parseISO(d), store).filter(isActive))]),
    );
  }, [live, dates, store]);
  const busy = taken[iso] ?? new Set<string>();

  const demo = live?.mode === "demo";
  // Every picked half hour on every date, split into what can be booked and what someone already has
  const wantedSlots = dates.flatMap((d) =>
    picked.map((k) => {
      const [courtId, minute] = k.split("|");
      const m = Number(minute);
      return { date: d, courtId, startMinute: m, free: !taken[d]?.has(k), price: priceForRange(courtId, parseISO(d), m, m + STEP, rates, promotions) };
    }),
  );
  const slots = joinSlots(wantedSlots.filter((s) => s.free));
  const skipped = joinSlots(wantedSlots.filter((s) => !s.free));
  const minutes = minutesOf(slots);
  const sessions = new Set(slots.map((s) => s.date)).size;
  const tooMany = minutes > MAX_ORDER_HOURS * 60;
  const subtotal = slots.reduce((a, s) => a + s.price, 0);
  const addonTotal = ADDONS.reduce((a, x) => a + x.price * (addons[x.id] ?? 0), 0);
  const totals = computeTotals(subtotal, addonTotal, code, demo ? store.promoCodes : checked);

  const mobile = form.mobile.replace(/[\s-]/g, "");
  const errors = {
    name: form.name.trim().length < 2 ? "Enter your name" : "",
    mobile: /^(\+63|0)9\d{9}$/.test(mobile) ? "" : "Use a PH mobile number, like 0917 123 4567",
    email: !form.email || /^\S+@\S+\.\S+$/.test(form.email) ? "" : "Check your email address",
  };

  const go = (n: number) => {
    setStep(n);
    top.current?.scrollIntoView({ behavior: "smooth" });
  };

  const toggle = (k: string) => {
    if (picked.includes(k)) return setPicked(picked.filter((x) => x !== k));
    const [courtId, minute] = k.split("|");
    const m = Number(minute);
    // A second tap on the same court fills the time in between, as long as all of it is free
    const near = picked.filter((x) => x.startsWith(`${courtId}|`)).map((x) => Number(x.split("|")[1])).sort((a, b) => Math.abs(a - m) - Math.abs(b - m))[0];
    const between = near === undefined ? [] : STARTS.filter((x) => x > Math.min(near, m) && x < Math.max(near, m)).map((x) => keyOf(courtId, x));
    const next = [...picked, ...(between.some((x) => busy.has(x)) ? [] : between), k];
    if (next.length * STEP > MAX_HOURS_PER_DAY * 60) return void toast(`You can book up to ${MAX_HOURS_PER_DAY} court-hours a day.`);
    setPicked(next);
  };

  const next = () => {
    if (step === 0) return go(1);
    setTouched(true);
    if (errors.name || errors.mobile || errors.email) return;
    setHoldUntil(holdDeadline());
    go(2);
  };

  const applyCode = async () => {
    const entered = codeInput.trim();
    if (!entered || demo) return setCode(entered || undefined);
    setChecking(true);
    try {
      const res = await fetch("/api/promo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: entered }) });
      if (!res.ok) throw new Error();
      const { promo }: { promo: PromoCode | null } = await res.json();
      setChecked(promo ? [promo] : []);
      setCode(entered);
    } catch {
      toast.error("We couldn't check that code. Please try again.");
    } finally {
      setChecking(false);
    }
  };

  const pay = async () => {
    setPaying(true);
    try {
      if (demo) {
        await new Promise((r) => setTimeout(r, 1800));
        const ref = bookingReference();
        const ratio = subtotal ? Math.max(0, subtotal - totals.discount) / subtotal : 0;
        addBookings(
          slots.map((s) => ({
            id: slotId(s, ref),
            reference: ref,
            date: s.date,
            courtId: s.courtId,
            startMinute: s.startMinute,
            endMinute: s.endMinute,
            name: form.name.trim(),
            mobile,
            method,
            source: "online",
            status: "confirmed",
            price: Math.round(s.price * ratio),
          })),
        );
        if (totals.promo) redeemCode(totals.promo.code);
        // Frozen copy: once saved, these slots count as taken
        setReceipt({ reference: ref, slots, total: totals.total });
        go(3);
        return;
      }
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slots: slots.map(({ date, courtId, startMinute, endMinute }) => ({ date, courtId, startMinute, endMinute })),
          addons,
          promoCode: totals.promo?.code,
          total: totals.total,
          customer: { name: form.name.trim(), mobile, email: form.email },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.checkoutUrl) {
        toast.error(data.error ?? "Payment could not start. Please try again.");
        if (res.status === 409) {
          setPicked([]);
          setReload((n) => n + 1);
          router.refresh(); // prices may have changed too
          go(0);
        }
        return;
      }
      window.location.assign(data.checkoutUrl);
    } catch {
      toast.error("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setPaying(false);
    }
  };

  const expire = () => {
    toast("Your hold ran out, so we released the slots. Pick again to continue.");
    go(0);
  };

  // One line per court and time, however many times it repeats
  const grouped = new Map<string, { key: string; courtId: string; startMinute: number; endMinute: number; price: number; n: number }>();
  for (const s of slots) {
    const k = `${s.courtId}|${s.startMinute}|${s.endMinute}|${s.price}`;
    const g = grouped.get(k);
    if (g) g.n++;
    else grouped.set(k, { key: k, courtId: s.courtId, startMinute: s.startMinute, endMinute: s.endMinute, price: s.price, n: 1 });
  }
  const lines = [...grouped.values()];

  const summary = (
    <div className="rounded-xl hairline bg-surface p-6">
      <p className="mb-5 text-[15px] text-muted">Your booking</p>
      {slots.length === 0 ? (
        <p className="text-sm text-muted">Tap your start time, then your last half hour on the same court. The time in between is added for you.</p>
      ) : (
        <ul className="space-y-3">
          {dates.length > 1 && (
            <li className="border-b border-line pb-3 text-sm">
              {sessions < dates.length ? `${sessions} of ${dates.length}` : sessions} sessions, {weeks === 1 ? "every" : "every other"} {format(date, "EEEE")}
              <span className="block text-xs text-muted">{format(date, "MMM d")} to {format(parseISO(dates[dates.length - 1]), "MMM d, yyyy")}. All paid today.</span>
            </li>
          )}
          <AnimatePresence initial={false}>
            {lines.map((s) => (
              <motion.li
                key={s.key}
                layout
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.35, ease: EASE }}
                className="flex justify-between gap-3 text-sm"
              >
                <span>
                  {getCourt(s.courtId)?.name}
                  <span className="block text-xs text-muted">{dates.length > 1 ? rangeLabel(s.startMinute, s.endMinute) : `${format(date, "EEE, MMM d")} · ${rangeLabel(s.startMinute, s.endMinute)}`}{dates.length > 1 && ` · ${formatPeso(s.price)} × ${s.n}`}</span>
                </span>
                <span className="tabular-nums">{formatPeso(s.price * s.n)}</span>
              </motion.li>
            ))}
          </AnimatePresence>
          {skipped.length > 0 && (
            <li className="rounded-lg bg-white/5 p-3 text-xs leading-relaxed text-muted">
              <span className="block text-cream">Already taken, so not included or charged:</span>
              {skipped.map((s) => <span key={rangeKey(s)} className="block">{format(parseISO(s.date), "MMM d")}, {getCourt(s.courtId)?.name}, {rangeLabel(s.startMinute, s.endMinute)}</span>)}
            </li>
          )}
          {ADDONS.filter((a) => addons[a.id]).map((a) => (
            <li key={a.id} className="flex justify-between text-sm text-muted">
              <span>{a.name} × {addons[a.id]}</span>
              <span className="tabular-nums">{formatPeso(a.price * addons[a.id])}</span>
            </li>
          ))}
          {totals.discount > 0 && (
            <li className="flex justify-between text-sm text-success">
              <span>{totals.promo?.code}</span>
              <span className="tabular-nums">−{formatPeso(totals.discount)}</span>
            </li>
          )}
        </ul>
      )}
      <div className="mt-6 flex items-end justify-between border-t border-line pt-5">
        <span className="text-sm text-muted">Total</span>
        <motion.span key={totals.total} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="display text-4xl tabular-nums">
          {formatPeso(totals.total)}
        </motion.span>
      </div>
    </div>
  );

  return (
    <div ref={top} className="mx-auto w-full max-w-6xl px-4 pb-36 pt-6 sm:px-6 lg:pb-20">
      <header className="mb-10 flex items-center justify-between">
        <Link href="/" aria-label="PickleCorner home"><Logo /></Link>
        <span className="flex items-center gap-4">
          {demo && <span className="hidden rounded-full bg-ball/10 px-3 py-1 text-xs text-ball sm:inline">Demo: no real payment</span>}
          <Link href="/book/manage" className="text-sm text-muted hover:text-cream">Change a booking</Link>
        </span>
      </header>

      <ol className="mb-10 grid grid-cols-4 gap-2" aria-label="Booking steps">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined}>
            <span className="block h-1 overflow-hidden rounded-full bg-white/10">
              <motion.span className="block h-full bg-ball" initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ duration: 0.7, ease: EASE }} />
            </span>
            <span className={cn("mt-2 hidden text-xs sm:block", i <= step ? "text-cream" : "text-muted")}>{s}</span>
          </li>
        ))}
      </ol>

      {cancelled && step === 0 && (
        <p className="mb-6 rounded-xl hairline bg-surface p-4 text-sm text-muted">Payment for {cancelled} wasn&rsquo;t completed. Pick your slots again whenever you&rsquo;re ready.</p>
      )}

      {step === 3 && receipt ? (
        <Ticket {...receipt} name={form.name} method={method} />
      ) : (
        <div className="grid items-start gap-8 lg:grid-cols-[1fr_320px]">
          <AnimatePresence mode="wait">
            <motion.section
              key={step}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.45, ease: EASE }}
              className="min-w-0"
            >
              {step > 0 && (
                <button onClick={() => go(step - 1)} disabled={paying} className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-cream">
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
              )}

              {step === 0 && (
                <>
                  <h1 className="display text-4xl sm:text-5xl">Pick your court.</h1>
                  <DatePicker
                    value={iso}
                    today={todayISO}
                    last={last}
                    marked={dates}
                    onChange={(d) => {
                      setIso(d);
                      setPicked([]);
                    }}
                  />
                  <RepeatPicker weeks={weeks} count={count} max={max} dates={dates} onWeeks={setWeeks} onCount={setWanted} />

                  <p className="mb-3 text-sm text-muted">Tap your start time, then your last half hour. Prices are per half hour.</p>
                  <div className="sticky top-0 z-10 grid grid-cols-[3rem_repeat(4,1fr)] gap-1.5 bg-ink/90 py-3 text-center text-[0.7rem] backdrop-blur sm:grid-cols-[4rem_repeat(4,1fr)] sm:gap-2 sm:text-sm">
                    <span />
                    {COURTS.map((c) => (
                      <span key={c.id} className={cn("font-medium", highlight === c.id && "text-ball")}>
                        {c.name}
                        <span className="block text-[0.65rem] capitalize text-muted">{c.kind}</span>
                      </span>
                    ))}
                  </div>

                  {live?.mode === "error" ? (
                    <div className="grid place-items-center gap-4 py-20 text-center text-muted">
                      We couldn&rsquo;t load the schedule.
                      <Button variant="outline" onClick={() => setReload((n) => n + 1)}>Try again</Button>
                    </div>
                  ) : (
                    <motion.div key={iso + ready} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }} className="space-y-1">
                      {STARTS.map((m) => (
                        <div key={m} className={cn(m % 60 !== 0 && "!mb-2.5", "grid grid-cols-[3rem_repeat(4,1fr)] items-center gap-1.5 sm:grid-cols-[4rem_repeat(4,1fr)] sm:gap-2")}>
                          <span className={cn("text-xs", m % 60 ? "text-dim" : "text-cream")}>{minutesToLabel(m)}</span>
                          {COURTS.map((c) => {
                            const k = keyOf(c.id, m);
                            if (!ready) return <Skeleton key={k} className="h-10" />;
                            const past = isPast(date, m, today);
                            const off = past || busy.has(k);
                            const on = picked.includes(k);
                            const promo = priceForSlot(c.id, date, m, rates, promotions).promo;
                            const half = formatPeso(priceForRange(c.id, date, m, m + STEP, rates, promotions));
                            const label = `${c.name}, ${minutesToLabel(m)}`;
                            return (
                              <motion.button
                                key={k}
                                whileTap={off ? undefined : { scale: 0.94 }}
                                disabled={off}
                                aria-pressed={on}
                                aria-label={off ? `${label}, unavailable` : `${label}, ${half}`}
                                onClick={() => toggle(k)}
                                className={cn(
                                  "relative h-10 rounded-xl text-xs font-medium tabular-nums transition-colors duration-300 sm:text-sm",
                                  on && "bg-ball text-ink",
                                  !on && !off && "hairline bg-surface hover:border-ball/60 hover:bg-ball/10",
                                  off && "cursor-not-allowed bg-white/[0.02] font-normal text-dim",
                                )}
                              >
                                {on ? <Check className="mx-auto h-4 w-4" /> : off ? (past ? "–" : "Taken") : half}
                                {promo && !off && !on && <Tag className="absolute right-1.5 top-1.5 h-2.5 w-2.5 text-ball" />}
                              </motion.button>
                            );
                          })}
                        </div>
                      ))}
                    </motion.div>
                  )}
                </>
              )}

              {step === 1 && (
                <>
                  <h1 className="display text-4xl sm:text-5xl">Who&rsquo;s playing?</h1>
                  <div className="mt-8 grid gap-5 sm:grid-cols-2">
                    {([
                      ["name", "Full name", "name", "text"],
                      ["mobile", "Mobile number", "tel", "tel"],
                      ["email", "Email (optional)", "email", "email"],
                    ] as const).map(([k, label, auto, type]) => (
                      <label key={k} className={cn("block text-sm", k === "email" && "sm:col-span-2")}>
                        <span className="mb-2 block text-muted">{label}</span>
                        <input
                          type={type}
                          autoComplete={auto}
                          value={form[k]}
                          onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                          aria-invalid={touched && Boolean(errors[k])}
                          className="field"
                        />
                        {touched && errors[k] && <span className="mt-1.5 block text-xs text-danger">{errors[k]}</span>}
                      </label>
                    ))}
                  </div>

                  <h2 className="display mb-5 mt-12 text-2xl">Add extras</h2>
                  {sessions > 1 && <p className="-mt-3 mb-5 text-sm text-muted">Extras are for your first session. Add more at the desk on the day.</p>}
                  <div className="grid gap-3 sm:grid-cols-2">
                    {ADDONS.map((a) => {
                      const Icon = ADDON_ICONS[a.icon];
                      const q = addons[a.id] ?? 0;
                      return (
                        <div key={a.id} className={cn("flex items-center gap-3 rounded-xl border p-4 transition-colors", q ? "border-ball/50 bg-ball/5" : "border-line bg-surface")}>
                          <Icon className="h-5 w-5 shrink-0 text-ball" />
                          <span className="min-w-0 flex-1 text-sm">
                            {a.name}
                            <span className="block text-xs text-muted">{formatPeso(a.price)} {a.unit}</span>
                          </span>
                          <button aria-label={`Remove one ${a.name}`} disabled={!q} onClick={() => setAddons({ ...addons, [a.id]: q - 1 })} className="grid h-9 w-9 place-items-center rounded-full hairline disabled:opacity-30">
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-4 text-center tabular-nums">{q}</span>
                          <button aria-label={`Add one ${a.name}`} disabled={q >= 20} onClick={() => setAddons({ ...addons, [a.id]: q + 1 })} className="grid h-9 w-9 place-items-center rounded-full hairline disabled:opacity-30">
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <h2 className="display mb-5 mt-12 text-2xl">Promo code</h2>
                  <form
                    className="flex gap-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      applyCode();
                    }}
                  >
                    <input aria-label="Promo code" value={codeInput} onChange={(e) => setCodeInput(e.target.value.toUpperCase())} className="field font-mono" />
                    <Button type="submit" variant="outline" className="h-12" disabled={checking}>{checking ? "Checking…" : "Apply"}</Button>
                  </form>
                  {code && (
                    <p className={cn("mt-2 text-sm", totals.promoError ? "text-danger" : "text-success")} role="status">
                      {totals.promoError ?? `${totals.promo?.code} applied. You save ${formatPeso(totals.discount)}.`}
                    </p>
                  )}
                </>
              )}

              {step === 2 && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="display text-4xl sm:text-5xl">Pay your way.</h1>
                    <Hold until={holdUntil} onExpire={expire} paused={paying} />
                  </div>
                  {demo ? (
                    <div className="mt-8 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
                      {METHODS.map((m) => {
                        const on = m.name === method;
                        return (
                          <button key={m.name} role="radio" aria-checked={on} onClick={() => setMethod(m.name)} className={cn("flex items-center gap-4 rounded-xl border p-5 text-left transition-colors", on ? "border-ball bg-ball/5" : "border-line bg-surface hover:border-line-strong")}>
                            <m.icon className={cn("h-6 w-6", on ? "text-ball" : "text-muted")} />
                            <span className="flex-1">
                              <span className="block font-medium">{m.name}</span>
                              <span className="block text-xs text-muted">{m.note}</span>
                            </span>
                            {on && <motion.span layoutId="method" className="grid h-6 w-6 place-items-center rounded-full bg-ball text-ink"><Check className="h-3.5 w-3.5" /></motion.span>}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-8 rounded-xl hairline bg-surface p-6 text-muted">
                      You&rsquo;ll choose QR Ph, GCash, Maya or card on PayMongo&rsquo;s secure page, then come straight back here.
                    </p>
                  )}
                  <ul className="mt-8 space-y-2 text-sm text-muted">
                    <li className="mb-3 text-cream">If plans change</li>
                    {VENUE.cancellation.map((c, i, all) => (
                      <li key={c.outcome} className="flex justify-between border-b border-line pb-2">
                        <span>{i === 0 ? `More than ${c.hoursBefore} hours before` : i === all.length - 1 ? `Less than ${all[i - 1].hoursBefore} hours before` : `${c.hoursBefore} to ${all[i - 1].hoursBefore} hours before`}</span>
                        <span className="text-cream">{c.outcome}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </motion.section>
          </AnimatePresence>

          <aside className="lg:sticky lg:top-6">
            <div className={cn(step === 0 && !(weeks && picked.length) && "hidden lg:block")}>{summary}</div>
            {tooMany && (
              <div className="mt-4"><ContactDesk>That&rsquo;s {minutes / 60} court-hours. We take up to {MAX_ORDER_HOURS} online, so please message us or call the front desk for a booking this big.</ContactDesk></div>
            )}
            <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 border-t border-line bg-ink/90 p-4 backdrop-blur-xl lg:static lg:mt-4 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
              <span className="flex-1 text-sm lg:hidden">
                <span className="block text-xs text-muted">{minutes ? lengthLabel(minutes) : "Nothing picked"}{sessions > 1 && ` in ${sessions} sessions`}</span>
                <span className="font-display text-xl font-semibold tracking-[-0.03em] tabular-nums">{formatPeso(totals.total)}</span>
              </span>
              <Button size="lg" className="lg:w-full" disabled={!slots.length || !allReady || tooMany} loading={paying} onClick={step === 2 ? pay : next}>
                {step === 2 ? (demo ? `Pay ${formatPeso(totals.total)}` : "Continue to payment") : "Continue"}
              </Button>
            </div>
          </aside>
        </div>
      )}

      <AnimatePresence>
        {paying && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-ink/85 backdrop-blur-md">
            <CourtLoader label={demo ? "Confirming payment" : "Opening secure checkout"} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Hold({ until, onExpire, paused }: { until: number; onExpire: () => void; paused: boolean }) {
  const [left, setLeft] = useState(() => until - Date.now());
  const expire = useRef(onExpire);
  useEffect(() => {
    expire.current = onExpire;
  });
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      const ms = until - Date.now();
      setLeft(ms);
      if (ms <= 0) {
        clearInterval(id);
        expire.current();
      }
    }, 500);
    return () => clearInterval(id);
  }, [until, paused]);
  const s = Math.max(0, Math.ceil(left / 1000));
  return (
    <span className={cn("flex items-center gap-2 rounded-full px-4 py-2 font-mono text-sm tabular-nums", s < 60 ? "bg-danger/15 text-danger" : "bg-ball/10 text-ball")}>
      <Timer className="h-4 w-4" /> {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")} to pay
    </span>
  );
}

interface TicketProps {
  reference: string;
  slots: Range[];
  total: number;
  name: string;
  method: Method;
}

function Ticket({ reference, slots, total, name, method }: TicketProps) {
  const dates = [...new Set(slots.map((s) => s.date))];
  return (
    <div className="mx-auto max-w-lg text-center">
      <h1 className="display text-5xl">You&rsquo;re on court.</h1>
      <p className="mt-4 text-muted">Show this QR at the front desk. Take a screenshot so you have it offline.</p>
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, delay: 0.35, ease: EASE }}
        className="mt-10 overflow-hidden rounded-xl bg-cream text-left text-ink"
      >
        <div className="grid place-items-center p-8">
          <QRCodeSVG value={reference} size={184} bgColor="transparent" fgColor="#03060f" level="M" />
          <p className="mt-5 font-mono text-2xl font-bold tracking-widest">{reference}</p>
        </div>
        <div className="relative border-t-2 border-dashed border-ink/20 p-8">
          <span className="absolute -left-4 -top-4 h-8 w-8 rounded-full bg-ink" />
          <span className="absolute -right-4 -top-4 h-8 w-8 rounded-full bg-ink" />
          {dates.length > 1 && <p className="mb-5 text-sm opacity-70">{dates.length} sessions. Show this same code each time.</p>}
          <div className="space-y-5">
            {dates.map((d) => (
              <div key={d}>
                <p className={cn("font-semibold tracking-[-0.03em]", dates.length > 1 ? "text-base" : "text-xl")}>{format(parseISO(d), "EEEE, MMMM d")}</p>
                <ul className="mt-1.5 space-y-1.5 text-sm">
                  {slots.filter((s) => s.date === d).map((s) => (
                    <li key={rangeKey(s)} className="flex justify-between">
                      <span>{getCourt(s.courtId)?.name}</span>
                      <span>{rangeLabel(s.startMinute, s.endMinute)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-5 flex justify-between border-t border-ink/10 pt-4 text-sm">
            <span>{name} · {method}</span>
            <span className="font-bold">{formatPeso(total)}</span>
          </p>
        </div>
      </motion.div>
      <div className="mt-8 flex justify-center gap-3">
        <LinkButton href={`/book/manage?ref=${reference}`} variant="outline">Change this booking</LinkButton>
        <LinkButton href="/" variant="ghost">Back to home</LinkButton>
      </div>
    </div>
  );
}
