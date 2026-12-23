"use client";

import { motion, useMotionValueEvent, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef, useState, type ReactNode } from "react";
import { priceForSlot } from "@/lib/pricing";
import { useStore } from "@/lib/store";
import { useCatalogue } from "@/lib/use-catalogue";
import { cn, formatPeso, minutesToLabel } from "@/lib/utils";
import { VENUE } from "@/lib/venue";
import { LinkButton } from "@/components/ui/button";
import { CourtCanvas } from "./court-canvas";
import { Nav } from "./nav";
import { SmoothScroll } from "./smooth-scroll";
import { Courts, Faq, Footer, HowItWorks, LastCall, WeekOfRates } from "./sections";

const HOURS = Array.from({ length: (VENUE.hours.close - VENUE.hours.open) / 60 }, (_, i) => VENUE.hours.open + i * 60);

// A Tuesday, so the story quotes ordinary weekday rates
const WEEKDAY = new Date(2026, 0, 6);
const COUNT = 6;

/** The page is one day at the court: light, colour and rates follow the scroll. */
export function Landing() {
  const story = useRef<HTMLElement>(null);
  const { scrollYProgress: p } = useScroll({ target: story, offset: ["start start", "end end"] });
  const bg = useTransform(p, [0, 0.2, 0.42, 0.6, 0.72, 1], ["#d5dfe6", "#e6edf0", "#f3f6f7", "#e98a54", "#061022", "#03060f"]);
  const fg = useTransform(p, [0, 0.65, 0.68], ["#0c1218", "#0c1218", "#f3f6fb"]);
  const night = useTransform(p, [0, 0.65, 0.68], ["0%", "0%", "100%"]);

  return (
    <motion.div style={{ "--page-bg": bg, "--page-fg": fg, "--page-night": night } as never} className="bg-(--page-bg) text-(--page-fg)">
      <SmoothScroll />
      <Nav />
      <main>
        <section ref={story} className="relative h-[620vh]" aria-label="A day at PickleCorner">
          <div className="sticky top-0 h-[100svh] overflow-hidden">
            <div className="page-grid absolute inset-0" />
            <CourtCanvas progress={p} className="absolute inset-0 h-full w-full" />
            <Story p={p} />
          </div>
        </section>
        <div className="bg-ink text-cream">
          <WeekOfRates />
          <Courts />
          <HowItWorks />
          <Faq />
          <LastCall />
        </div>
      </main>
      <Footer />
    </motion.div>
  );
}

function Story({ p }: { p: MotionValue<number> }) {
  const { content } = useStore();
  const { rates, promotions } = useCatalogue();
  const slot = (m: number) => priceForSlot("", WEEKDAY, m, rates, []);
  const rate = (m: number) => slot(m).price;
  const cheapest = HOURS.every((m) => rate(m) >= rate(360)) && HOURS.some((m) => rate(m) > rate(360));
  const early = promotions.find((x) => x.active && x.startMinute < 9 * 60);

  return (
    <>
      <div className="relative mx-auto h-full max-w-[1200px] px-5 sm:px-8">
        <Chapter p={p} i={0}>
          <h1 className="text-[clamp(2.4rem,5.2vw,4.4rem)] font-medium leading-[1.02] tracking-[-0.045em]">
            {content.title} {content.accent}
          </h1>
          <p className="mt-6 max-w-sm text-[17px] [@media(max-height:700px)]:mt-3 leading-relaxed opacity-75">{content.subtitle}</p>
          <div className="mt-8 flex flex-wrap items-center gap-6 [@media(max-height:700px)]:mt-4">
            <LinkButton href="/book" size="lg" variant="page">{content.cta}</LinkButton>
            <a href="#rates" className="text-[15px] underline-offset-4 hover:underline">See rates</a>
          </div>
        </Chapter>
        <Chapter p={p} i={1} title="First light. The courts are yours.">
          {cheapest ? "Early games are the cheapest of the day at" : "Early games are"} {formatPeso(rate(360))} an hour.
          {early && ` ${early.name} takes another ${early.kind === "percent" ? `${early.value}%` : formatPeso(early.value)} off until ${minutesToLabel(early.endMinute)}, ${early.weekdays.length === 7 ? "every day" : "on weekdays"}.`}
        </Chapter>
        <Chapter p={p} i={2} title="Midday, with room to drill.">
          Take a court for a lesson, or two hours of nothing but third shots. {formatPeso(rate(720))} an hour on weekdays.
        </Chapter>
        <Chapter p={p} i={3} title="Five o’clock. Everyone’s here.">
          After-work doubles run {formatPeso(rate(1080))} an hour on weekdays. Book ahead and bring the barkada.
        </Chapter>
        <Chapter p={p} i={4} title="Lights on until midnight.">
          One more game, then one more after that. Late courts {rate(1320) < rate(1260) ? "drop to" : "are"} {formatPeso(rate(1320))} an hour from {minutesToLabel(1320)}.
        </Chapter>
        <Chapter p={p} i={5} title="Twenty feet by forty-four. Pick your hour.">
          <span className="mt-8 block">
            <LinkButton href="/book" size="lg" variant="page">{content.cta}</LinkButton>
          </span>
        </Chapter>
      </div>
      <DayBar p={p} rate={slot} />
    </>
  );
}

function Chapter({ p, i, title, children }: { p: MotionValue<number>; i: number; title?: string; children: ReactNode }) {
  const a = i / COUNT;
  const b = (i + 1) / COUNT;
  const first = i === 0;
  const last = i === COUNT - 1;
  const range = [a + 0.015, a + 0.05, b - 0.035, b - 0.005];
  const opacity = useTransform(p, range, [first ? 1 : 0, 1, 1, last ? 1 : 0]);
  const y = useTransform(p, range, [first ? 0 : 36, 0, 0, last ? 0 : -36]);
  // Hidden chapters must not catch clicks or keyboard focus
  const visibility = useTransform(opacity, (o) => (o < 0.02 ? "hidden" : "visible"));
  return (
    <motion.div data-chapter style={{ opacity, y, visibility }} className="absolute inset-x-5 top-24 max-w-[30rem] max-lg:[@media(max-height:700px)]:top-20 sm:inset-x-8 lg:inset-y-0 lg:right-auto lg:flex lg:flex-col lg:justify-center lg:pb-32">
      {title ? (
        <>
          <h2 className="text-[clamp(2.1rem,4.2vw,3.5rem)] font-medium leading-[1.04] tracking-[-0.04em]">{title}</h2>
          <div className="mt-5 max-w-sm text-[17px] leading-relaxed text-(--page-fg)/80">{children}</div>
        </>
      ) : (
        children
      )}
    </motion.div>
  );
}

/** Text whose digits roll to their new value, like an odometer. */
function Rolling({ text }: { text: string }) {
  const chars = [...text];
  return (
    <span className="inline-flex leading-[1.1] tabular-nums">
      <span className="sr-only">{text}</span>
      {chars.map((ch, i) => {
        // Keyed from the right, so the ones column stays the ones column when the length changes
        const place = chars.length - i;
        if (!/\d/.test(ch)) return <span key={`s${place}`} aria-hidden className="whitespace-pre">{ch}</span>;
        return (
          <span key={`d${place}`} aria-hidden className="h-[1.1em] overflow-hidden">
            <span
              className="flex flex-col transition-transform duration-[900ms] ease-(--ease-out-expo)"
              style={{ transform: `translateY(${-Number(ch) * 1.1}em)`, transitionDelay: `${(place - 1) * 60}ms` }}
            >
              {Array.from({ length: 10 }, (_, n) => <span key={n} className="h-[1.1em]">{n}</span>)}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** The day as a row of bookable hours, with the current one lit and its rate as the headline. */
function DayBar({ p, rate }: { p: MotionValue<number>; rate: (m: number) => { price: number; label: string } }) {
  const minute = useTransform(p, [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1], [360, 360, 540, 1020, 1320, 1380, 1439]);
  const [now, setNow] = useState(HOURS[0]);
  useMotionValueEvent(minute, "change", (m) => setNow(Math.floor(m / 60) * 60));
  const index = HOURS.indexOf(now);
  const cell = 100 / HOURS.length;
  const { price, label } = rate(now);
  const [hour, half] = minutesToLabel(now).split(" ");
  const glide = "transition-[left,width] duration-700 ease-(--ease-out-expo)";
  return (
    <div data-daybar className="absolute inset-x-0 bottom-0">
      <div className="mx-auto max-w-[1200px] px-5 pb-5 sm:px-8">
        <div className="mb-3 flex items-end justify-between">
          <p className="text-2xl font-medium tracking-[-0.03em] sm:text-3xl">
            <span className="block text-[15px] font-normal tracking-normal opacity-70">{label}</span>
            <Rolling text={hour} /> {half}
          </p>
          <p className="flex items-baseline gap-2 font-medium">
            <span className="text-[clamp(3rem,6vw,5rem)] tracking-[-0.05em]"><Rolling text={formatPeso(price)} /></span>
            <span className="text-[15px] font-normal opacity-70">an hour</span>
          </p>
        </div>
        <div className="relative h-11 border border-current/25" aria-hidden>
          <span className={cn("absolute inset-y-0 left-0 bg-current/12", glide)} style={{ width: `${index * cell}%` }} />
          <span className={cn("absolute -inset-y-1.5 bg-ball", glide)} style={{ left: `${index * cell}%`, width: `${cell}%` }} />
          <span className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${HOURS.length}, 1fr)` }}>
            {HOURS.map((m) => <span key={m} className="border-r border-current/20 last:border-r-0" />)}
          </span>
        </div>
        <div className="mt-2.5 grid text-xs tabular-nums opacity-70" style={{ gridTemplateColumns: `repeat(${HOURS.length}, 1fr)` }} aria-hidden>
          {HOURS.map((m, i) => <span key={m} className="whitespace-nowrap">{i % 3 === 0 && minutesToLabel(m)}</span>)}
        </div>
      </div>
    </div>
  );
}
