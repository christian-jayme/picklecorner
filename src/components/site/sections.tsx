"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowRight, Check, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { priceForSlot, promoStatus } from "@/lib/pricing";
import { useStore } from "@/lib/store";
import { useCatalogue } from "@/lib/use-catalogue";
import { cn, dayLabel, formatPeso, minutesToLabel } from "@/lib/utils";
import { COURTS, VENUE, type Court } from "@/lib/venue";
import { LinkButton } from "@/components/ui/button";
import { Logo } from "./logo";

const EASE = [0.16, 1, 0.3, 1] as const;
const HOURS = Array.from({ length: (VENUE.hours.close - VENUE.hours.open) / 60 }, (_, i) => VENUE.hours.open + i * 60);
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// Jan 5 2026 is a Monday, so index i is that weekday
const dayDate = (i: number) => new Date(2026, 0, 5 + i);

function Section({ id, title, children, note }: { id?: string; title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-[1200px] scroll-mt-16 px-5 py-20 sm:px-8 lg:py-28">
      <motion.div
        initial={{ opacity: 0, y: 28 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.8, ease: EASE }}
      >
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <h2 className="max-w-xl text-[clamp(2rem,3.6vw,2.9rem)] font-medium leading-[1.08] tracking-[-0.04em]">{title}</h2>
          {note && <p className="max-w-xs text-[15px] leading-relaxed text-muted">{note}</p>}
        </div>
        {children}
      </motion.div>
    </section>
  );
}

/* ── Rates: the whole week as one grid ── */
export function WeekOfRates() {
  const { rates, promotions, promoCodes } = useCatalogue();
  const [at, setAt] = useState({ d: 4, m: 18 * 60 });
  const price = (d: number, m: number) => priceForSlot("", dayDate(d), m, rates, promotions);
  const all = DAYS.flatMap((_, d) => HOURS.map((m) => price(d, m).price));
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const cur = price(at.d, at.m);
  const premium = rates.filter((r) => r.courtId && r.active !== false);
  const code = promoCodes.find((c) => c.public && promoStatus(c) === "live");
  return (
    <Section id="rates" title="A week of rates, hour by hour." note="Per court, not per player. The brighter the square, the higher the rate.">
      <div className="overflow-hidden rounded-xl border border-line-strong">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-line-strong p-5 sm:p-7">
          <p>
            <span className="block text-[15px] text-muted">{DAYS[at.d]}, {minutesToLabel(at.m)} to {minutesToLabel(at.m + 60)}</span>
            <span className="mt-1 block text-5xl font-medium tabular-nums tracking-[-0.04em]">{formatPeso(cur.price)}</span>
          </p>
          <p className="text-[15px] text-muted">{cur.promo ? <>{cur.promo.name}, down from {formatPeso(cur.base)}</> : cur.label}</p>
        </div>
        <div className="overflow-x-auto p-5 sm:p-7">
          <div className="min-w-[640px]" onPointerLeave={() => setAt({ d: 4, m: 18 * 60 })}>
            {DAYS.map((day, d) => (
              <div key={day} className="flex items-center">
                <span className="w-12 text-[13px] text-muted">{day}</span>
                {HOURS.map((m) => {
                  const v = price(d, m).price;
                  const on = at.d === d && at.m === m;
                  return (
                    <button
                      key={m}
                      onPointerEnter={() => setAt({ d, m })}
                      onFocus={() => setAt({ d, m })}
                      onClick={() => setAt({ d, m })}
                      aria-label={`${day} ${minutesToLabel(m)}, ${formatPeso(v)}`}
                      className={cn("relative h-9 flex-1 border border-ink", on && "z-10 outline-2 outline-cream")}
                      style={{ background: `color-mix(in oklab, var(--color-ball) ${Math.round(8 + ((v - lo) / (hi - lo || 1)) * 84)}%, #101a2c)` }}
                    />
                  );
                })}
              </div>
            ))}
            <div className="mt-2 flex text-xs text-muted">
              <span className="w-12" />
              {HOURS.map((m, i) => <span key={m} className="flex-1 whitespace-nowrap">{i % 3 === 0 && minutesToLabel(m)}</span>)}
            </div>
          </div>
        </div>
        <div className="grid border-t border-line-strong text-[15px] text-muted md:grid-cols-2 md:divide-x md:divide-line-strong">
          {premium.length > 0 && (
            <div className="space-y-1 p-5 sm:px-7">
              {premium.map((r) => (
                <p key={r.id}>{COURTS.find((c) => c.id === r.courtId)?.name} is {formatPeso(r.pricePerHour)} from {minutesToLabel(r.startMinute)} to {minutesToLabel(r.endMinute)}{r.weekdays.length < 7 && ` (${dayLabel(r.weekdays)})`}.</p>
              ))}
            </div>
          )}
          {code && <p className="border-t border-line-strong p-5 sm:px-7 md:border-t-0"><span className="text-cream">{code.code}</span> gets you {code.description}.</p>}
        </div>
      </div>
    </Section>
  );
}

/* ── Courts ── */
export function Courts() {
  return (
    <Section id="courts" title="Two indoors with air-con. Two under a roof, with the breeze.">
      <div className="grid overflow-hidden rounded-xl border border-line-strong md:grid-cols-2">
        {COURTS.map((c, i) => (
          <Link
            key={c.id}
            href={`/book?court=${c.id}`}
            className={cn("group flex flex-col border-line-strong p-5 transition-colors duration-300 hover:bg-surface sm:p-7", i > 0 && "border-t", i === 1 && "md:border-t-0", i % 2 === 1 && "md:border-l")}
          >
            <Plan court={c} />
            <span className="mt-6 flex items-start justify-between gap-4">
              <span>
                <span className="block text-xl font-medium tracking-[-0.02em]">{c.name}</span>
                <span className="mt-1 block text-[15px] leading-relaxed text-muted">{c.tagline} {c.surface}. {c.features.join(", ")}.</span>
              </span>
              <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-muted transition-transform duration-300 group-hover:translate-x-1 group-hover:text-cream" />
            </span>
          </Link>
        ))}
      </div>
    </Section>
  );
}

/** Court plan, drawn to scale: 44 x 20 ft with 7 ft kitchens. */
function Plan({ court }: { court: Court }) {
  const indoor = court.kind === "indoor";
  return (
    <svg viewBox="-3 -3 50 26" className="w-full rounded-lg" style={{ background: indoor ? "#0b2140" : "#0a2a33" }} role="img" aria-label={`Plan of ${court.name}`}>
      <rect width="44" height="20" fill={indoor ? "#174f96" : "#17616b"} />
      <rect x="15" width="14" height="20" fill="#229dff" />
      <g stroke="#fff" strokeWidth="0.22" fill="none">
        <rect width="44" height="20" />
        <path d="M15 0V20M29 0V20M0 10H15M29 10H44" />
      </g>
      <path d="M22 -1V21" stroke="#10151c" strokeWidth="0.35" />
    </svg>
  );
}

/* ── How booking works, shown with the real interface ── */
export function HowItWorks() {
  const cells = [
    { t: "Choose your hours", d: "Every open slot shows its price. Take one court or several, in a single booking.", ui: <SlotsDemo /> },
    { t: "Pay from your phone", d: "QR Ph, GCash, Maya or card. The slot is held for you while you pay.", ui: <PayDemo /> },
    { t: "Show your code", d: "The front desk scans it and you walk on. No account, no app to install.", ui: <CodeDemo /> },
  ];
  return (
    <Section id="booking" title="Booking takes three steps, and none of them is a group chat.">
      <div className="grid overflow-hidden rounded-xl border border-line-strong lg:grid-cols-3">
        {cells.map((c, i) => (
          <div key={c.t} className={cn("flex flex-col border-line-strong", i > 0 && "border-t lg:border-l lg:border-t-0")}>
            <div className="grid h-64 place-items-center border-b border-line-strong p-7">{c.ui}</div>
            <div className="p-5 sm:p-7">
              <h3 className="text-lg font-medium tracking-[-0.02em]">{c.t}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{c.d}</p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function SlotsDemo() {
  const { rates, promotions } = useCatalogue();
  const [on, setOn] = useState<string[]>(["1-1", "1-2"]);
  return (
    <div className="grid w-full max-w-xs grid-cols-3 gap-1.5">
      {[17, 18, 19, 20].flatMap((h) =>
        [0, 1, 2].map((c) => {
          const k = `${c}-${h - 17}`;
          const sel = on.includes(k);
          return (
            <button key={k} aria-pressed={sel} aria-label={`${COURTS[c].name}, ${minutesToLabel(h * 60)}`} onClick={() => setOn((s) => (sel ? s.filter((x) => x !== k) : [...s, k]))} className={cn("grid h-11 place-items-center rounded-md border text-sm tabular-nums transition-colors", sel ? "border-ball bg-ball text-ink" : "border-line-strong hover:border-cream/50")}>
              {sel ? <Check className="h-4 w-4" /> : formatPeso(priceForSlot(COURTS[c].id, dayDate(1), h * 60, rates, promotions).price)}
            </button>
          );
        }),
      )}
    </div>
  );
}

function PayDemo() {
  const [m, setM] = useState("QR Ph");
  return (
    <div className="w-full max-w-xs overflow-hidden rounded-lg border border-line-strong">
      {["QR Ph", "GCash", "Maya", "Card"].map((x) => (
        <button key={x} aria-pressed={x === m} onClick={() => setM(x)} className={cn("flex h-12 w-full items-center justify-between border-b border-line-strong px-4 text-[15px] transition-colors last:border-b-0", x === m ? "bg-surface-3" : "text-muted hover:text-cream")}>
          {x}
          <span className={cn("grid h-5 w-5 place-items-center rounded-full border", x === m ? "border-ball bg-ball text-ink" : "border-line-strong")}>{x === m && <Check className="h-3 w-3" />}</span>
        </button>
      ))}
    </div>
  );
}

function CodeDemo() {
  return (
    <div className="flex items-center gap-5 rounded-lg bg-cream p-5 text-ink">
      <QRCodeSVG value="PC-SAMPLE" size={112} bgColor="transparent" fgColor="#03060f" />
      <span className="text-[15px] leading-snug">
        <span className="block font-medium">Court Two</span>
        6 PM to 8 PM
        <span className="mt-3 block text-sm opacity-60">Sample booking</span>
      </span>
    </div>
  );
}

/* ── FAQ ── */
export function Faq() {
  const { faq } = useStore().content;
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Section id="faq" title="Before you book">
      <div className="border-t border-line-strong">
        {faq.map((f, i) => (
          <div key={i} className="border-b border-line-strong">
            <h3>
              <button className="flex w-full items-center justify-between gap-6 py-5 text-left text-lg tracking-[-0.01em]" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                {f.q}
                <Plus className={cn("h-5 w-5 shrink-0 text-muted transition-transform duration-300", open === i && "rotate-45")} />
              </button>
            </h3>
            <AnimatePresence initial={false}>
              {open === i && (
                <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} transition={{ duration: 0.4, ease: EASE }} className="overflow-hidden">
                  <p className="max-w-2xl pb-6 leading-relaxed text-muted">{f.a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ── Close ── */
export function LastCall() {
  return (
    <section className="border-t border-line-strong bg-ball text-ink">
      <div className="mx-auto flex max-w-[1200px] flex-col justify-between gap-10 px-5 py-20 sm:px-8 md:flex-row md:items-end lg:py-28">
        <h2 className="max-w-2xl text-[clamp(2.4rem,5.2vw,4.4rem)] font-medium leading-[1.02] tracking-[-0.045em]">There’s a court with your name on it. For an hour, at least.</h2>
        <LinkButton href="/book" size="lg" variant="ink">Book a court</LinkButton>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="bg-ink text-[15px] text-muted">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-14 sm:px-8 md:grid-cols-[2fr_1fr_1fr]">
        <Logo layout="stacked" className="text-cream [--page-night:100%]" />
        <address className="space-y-1.5 not-italic">
          <p>{VENUE.address}</p>
          <p>Daily, {minutesToLabel(VENUE.hours.open)} to midnight</p>
        </address>
        <div className="flex flex-col gap-1.5">
          <a className="hover:text-cream" href={`tel:${VENUE.phone.replace(/\s/g, "")}`}>{VENUE.phone}</a>
          <a className="hover:text-cream" href={`mailto:${VENUE.email}`}>{VENUE.email}</a>
          <a className="hover:text-cream" href={VENUE.messenger}>Messenger</a>
          <a className="hover:text-cream" href={VENUE.instagram}>Instagram</a>
          <Link className="hover:text-cream" href="/book/manage">Change a booking</Link>
          <Link className="hover:text-cream" href="/login">Staff login</Link>
        </div>
      </div>
    </footer>
  );
}
