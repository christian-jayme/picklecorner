"use client";

import { motion } from "motion/react";
import { format } from "date-fns";
import { useState } from "react";
import { courtHours, type DayStat } from "@/lib/metrics";
import { cn, formatPeso, minutesToLabel } from "@/lib/utils";
import { COURTS, VENUE } from "@/lib/venue";

const EASE = [0.16, 1, 0.3, 1] as const;

export function RevenueBars({ days }: { days: DayStat[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const peak = Math.max(...days.map((d) => d.revenue), 1);
  const step = 10 ** Math.floor(Math.log10(peak));
  const max = Math.ceil(peak / step) * step;
  const every = Math.ceil(days.length / 7);
  const h = hover == null ? null : days[hover];
  return (
    <div className="mt-6">
      <p className="mb-3 h-5 text-sm text-muted" aria-live="polite">
        {h ? <><span className="text-cream">{formatPeso(h.revenue)}</span> on {format(h.date, "EEE, MMM d")} · {courtHours(h.sales)} court-hours</> : "Hover or tap a bar for the day's total"}
      </p>
      <div className="flex gap-3">
        <div className="flex h-56 flex-col justify-between text-right text-xs tabular-nums text-muted">
          {[max, max / 2, 0].map((v) => <span key={v}>{formatPeso(v)}</span>)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative flex h-56 items-end border-b border-line-strong">
            <span className="absolute inset-x-0 top-0 border-t border-line" />
            <span className="absolute inset-x-0 top-1/2 border-t border-line" />
            {days.map((d, i) => (
              <button
                key={d.date.toISOString()}
                aria-label={`${format(d.date, "MMM d")}: ${formatPeso(d.revenue)}`}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="relative flex h-full flex-1 items-end justify-center px-px"
              >
                <motion.span
                  className={cn("w-full max-w-6 rounded-t bg-ball transition-opacity", hover != null && hover !== i && "opacity-40")}
                  initial={{ height: 0 }}
                  animate={{ height: `${(d.revenue / max) * 100}%` }}
                  transition={{ duration: 0.9, delay: i * 0.015, ease: EASE }}
                />
              </button>
            ))}
          </div>
          <div className="mt-2 flex text-xs text-muted">
            {days.map((d, i) => (
              <span key={d.date.toISOString()} className="flex-1 overflow-visible whitespace-nowrap">{i % every === 0 ? format(d.date, "MMM d") : ""}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function BarList({ rows }: { rows: { label: string; revenue: number; hours: number }[] }) {
  const max = Math.max(...rows.map((r) => r.revenue), 1);
  if (!rows.length) return <p className="mt-6 text-sm text-muted">No sales in this period.</p>;
  return (
    <ul className="mt-6 space-y-4">
      {rows.map((r) => (
        <li key={r.label} className="text-sm" title={`${r.hours} court-hours`}>
          <span className="mb-1.5 flex justify-between">
            <span>{r.label}</span>
            <span className="tabular-nums text-muted">{formatPeso(r.revenue)}</span>
          </span>
          <motion.span className="block h-2 rounded-r bg-ball" initial={{ width: 0 }} animate={{ width: `${(r.revenue / max) * 100}%` }} transition={{ duration: 0.9, ease: EASE }} />
        </li>
      ))}
    </ul>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Share of courts booked, by weekday and hour. One hue, darker = emptier. */
export function Heatmap({ days }: { days: DayStat[] }) {
  const [hover, setHover] = useState<string | null>(null);
  const hours = Array.from({ length: (VENUE.hours.close - VENUE.hours.open) / 60 }, (_, i) => VENUE.hours.open + i * 60);
  const counts = new Map<string, number>();
  const dayCount = Array(7).fill(0);
  for (const d of days) {
    const wd = (d.date.getDay() + 6) % 7;
    dayCount[wd]++;
    for (const b of d.sales) {
      for (let m = b.startMinute; m < b.endMinute; m += VENUE.slotMinutes) {
        const k = `${wd}|${Math.floor(m / 60) * 60}`;
        counts.set(k, (counts.get(k) ?? 0) + VENUE.slotMinutes / 60);
      }
    }
  }
  const share = (wd: number, m: number) => (counts.get(`${wd}|${m}`) ?? 0) / (dayCount[wd] * COURTS.length || 1);
  const [hw, hm] = hover ? hover.split("|").map(Number) : [];
  return (
    <div className="mt-6">
      <p className="mb-3 h-5 text-sm text-muted" aria-live="polite">
        {hover ? <><span className="text-cream">{Math.round(share(hw, hm) * 100)}% booked</span> on {DAYS[hw]} at {minutesToLabel(hm)}</> : "Darker means emptier. Those are the hours to promote."}
      </p>
      <div className="overflow-x-auto">
        <div className="min-w-[620px] space-y-0.5">
          {DAYS.map((d, wd) => (
            <div key={d} className="flex items-center gap-0.5">
              <span className="w-10 text-xs text-muted">{d}</span>
              {hours.map((m) => {
                const v = share(wd, m);
                return (
                  <span
                    key={m}
                    role="img"
                    aria-label={`${d} ${minutesToLabel(m)}: ${Math.round(v * 100)}% booked`}
                    onPointerEnter={() => setHover(`${wd}|${m}`)}
                    onPointerLeave={() => setHover(null)}
                    className="h-8 flex-1 rounded transition-transform hover:scale-110"
                    style={{ background: `color-mix(in oklab, var(--color-ball) ${Math.round(v * 100)}%, var(--color-surface-3))` }}
                  />
                );
              })}
            </div>
          ))}
          <div className="flex gap-0.5 pt-1 text-[0.65rem] text-muted">
            <span className="w-10" />
            {hours.map((m, i) => <span key={m} className="flex-1 whitespace-nowrap">{i % 3 === 0 ? minutesToLabel(m) : ""}</span>)}
          </div>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-3 text-xs text-muted">
        0% <span className="h-2 w-32 rounded bg-[linear-gradient(90deg,var(--color-surface-3),var(--color-ball))]" /> 100% booked
      </div>
    </div>
  );
}
