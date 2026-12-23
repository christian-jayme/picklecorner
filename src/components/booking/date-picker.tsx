"use client";

import { AnimatePresence, motion } from "motion/react";
import { addDays, addMonths, differenceInCalendarDays, format, getDaysInMonth, isSameMonth, parseISO, startOfMonth } from "date-fns";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, MessageCircle, Phone } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn, toISODate } from "@/lib/utils";
import { VENUE } from "@/lib/venue";

const EASE = [0.16, 1, 0.3, 1] as const;
const arrow = "grid h-10 w-10 place-items-center rounded-lg hairline transition-colors hover:bg-white/5 disabled:pointer-events-none disabled:opacity-30";

/** Shown wherever a player reaches the edge of online booking. */
export function ContactDesk({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="flex flex-col gap-4 rounded-xl border border-ball/40 bg-ball/5 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="leading-relaxed">{children}</p>
      <span className="flex shrink-0 gap-2">
        <a href={VENUE.messenger} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg bg-ball px-4 font-medium text-ink"><MessageCircle className="h-4 w-4" /> Messenger</a>
        <a href={`tel:${VENUE.phone.replace(/\s/g, "")}`} className="inline-flex h-10 items-center gap-2 rounded-lg px-4 font-medium hairline"><Phone className="h-4 w-4" /> Call</a>
      </span>
    </div>
  );
}

/** A week at a glance, with a full month calendar behind the month name. */
export function DatePicker({ value, today, last, marked, onChange }: { value: string; today: string; last: string; marked: string[]; onChange: (iso: string) => void }) {
  const first = parseISO(today);
  const end = parseISO(last);
  const weekOf = (iso: string) => Math.floor(differenceInCalendarDays(parseISO(iso), first) / 7);
  const [week, setWeek] = useState(() => weekOf(value));
  const [month, setMonth] = useState(() => startOfMonth(parseISO(value)));
  const [open, setOpen] = useState(false);
  const [beyond, setBeyond] = useState(false);

  const pick = (iso: string) => {
    if (iso > last) return setBeyond(true);
    setBeyond(false);
    setWeek(weekOf(iso));
    setMonth(startOfMonth(parseISO(iso)));
    setOpen(false);
    onChange(iso);
  };
  const turnWeek = (n: number) => {
    if (n > weekOf(last)) return setBeyond(true);
    setBeyond(false);
    setWeek(n);
    setMonth(startOfMonth(addDays(first, n * 7)));
  };
  const turnMonth = (n: number) => {
    const to = addMonths(month, n);
    if (to > end) return setBeyond(true);
    setBeyond(false);
    setMonth(to);
  };

  const days = Array.from({ length: 7 }, (_, i) => addDays(first, week * 7 + i));
  return (
    <div className="my-8 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button onClick={() => setOpen(!open)} aria-expanded={open} className="inline-flex h-10 items-center gap-2.5 rounded-lg px-4 text-[15px] font-medium hairline transition-colors hover:bg-white/5">
          <CalendarDays className="h-4 w-4 text-ball" />
          {format(open ? month : days[0], "MMMM yyyy")}
          <ChevronDown className={cn("h-4 w-4 text-muted transition-transform duration-300", open && "rotate-180")} />
        </button>
        <span className="flex gap-2">
          <button className={arrow} aria-label={open ? "Previous month" : "Previous week"} disabled={open ? isSameMonth(month, first) : week === 0} onClick={() => (open ? turnMonth(-1) : turnWeek(week - 1))}><ChevronLeft className="h-4 w-4" /></button>
          <button className={arrow} aria-label={open ? "Next month" : "Next week"} onClick={() => (open ? turnMonth(1) : turnWeek(week + 1))}><ChevronRight className="h-4 w-4" /></button>
        </span>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {open ? (
          <motion.div key="month" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="rounded-xl bg-surface p-3 hairline sm:p-5">
            <div className="grid grid-cols-7 pb-2 text-center text-xs text-muted">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d}>{d}</span>)}
            </div>
            <motion.div key={toISODate(month)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }} className="grid grid-cols-7 gap-1">
              {Array.from({ length: getDaysInMonth(month) }, (_, i) => {
                const d = addDays(month, i);
                const iso = toISODate(d);
                const on = iso === value;
                const repeat = marked.includes(iso);
                return (
                  <button
                    key={iso}
                    style={i === 0 ? { gridColumnStart: d.getDay() + 1 } : undefined}
                    disabled={iso < today}
                    aria-pressed={on}
                    aria-label={`${format(d, "EEEE, MMMM d")}${iso > last ? ", contact the front desk" : repeat && !on ? ", repeat session" : ""}`}
                    onClick={() => pick(iso)}
                    className={cn(
                      "h-11 rounded-lg text-[15px] tabular-nums transition-colors",
                      on ? "bg-ball font-semibold text-ink" : repeat ? "border border-ball/60 bg-ball/15" : iso > last || iso < today ? "text-dim" : "hover:bg-white/8",
                      iso < today && "opacity-40",
                      iso === today && !on && "ring-1 ring-inset ring-line-strong",
                    )}
                  >
                    {format(d, "d")}
                  </button>
                );
              })}
            </motion.div>
          </motion.div>
        ) : (
          <motion.div key={week} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease: EASE }} className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {days.map((d) => {
              const iso = toISODate(d);
              const on = iso === value;
              return (
                <button
                  key={iso}
                  aria-pressed={on}
                  aria-label={`${format(d, "EEEE, MMMM d")}${iso > last ? ", contact the front desk" : ""}`}
                  onClick={() => pick(iso)}
                  className={cn("rounded-xl py-3 text-center transition-colors", on ? "bg-ball text-ink" : "text-muted hairline hover:text-cream", !on && marked.includes(iso) && "border-ball/60 bg-ball/15 text-cream", iso > last && "opacity-40")}
                >
                  <span className="block text-xs">{format(d, "EEE")}</span>
                  <span className="block text-xl font-semibold tracking-[-0.03em]">{format(d, "d")}</span>
                  <span className="block text-[0.65rem]">{format(d, "MMM")}</span>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {beyond ? (
        <ContactDesk>Online booking goes up to {format(end, "MMMM d, yyyy")}. For later dates, message us or call the front desk and we&rsquo;ll arrange it.</ContactDesk>
      ) : (
        open && <p className="text-sm text-muted">You can book online up to {format(end, "MMMM d, yyyy")}.</p>
      )}
    </div>
  );
}
