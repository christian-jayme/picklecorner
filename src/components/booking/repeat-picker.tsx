"use client";

import { format, parseISO } from "date-fns";
import { Minus, Plus, Repeat } from "lucide-react";
import { cn } from "@/lib/utils";
import { VENUE } from "@/lib/venue";
import { ContactDesk } from "./date-picker";

const CHOICES = [
  { weeks: 0, label: "Just once" },
  { weeks: 1, label: "Every week" },
  { weeks: 2, label: "Every 2 weeks" },
];
const round = "grid h-10 w-10 place-items-center rounded-lg hairline transition-colors hover:bg-white/5 disabled:opacity-30";

export function RepeatPicker({ weeks, count, max, dates, onWeeks, onCount }: { weeks: number; count: number; max: number; dates: string[]; onWeeks: (w: number) => void; onCount: (n: number) => void }) {
  const day = format(parseISO(dates[0]), "EEEE");
  return (
    <div className="mb-8 rounded-xl bg-surface p-4 hairline sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <span className="flex items-center gap-2.5 text-[15px] font-medium"><Repeat className="h-4 w-4 text-ball" /> Repeat this booking</span>
        <div className="grid w-full grid-cols-3 rounded-lg p-1 hairline sm:w-auto" role="radiogroup" aria-label="Repeat this booking">
          {CHOICES.map((c) => (
            <button key={c.weeks} role="radio" aria-checked={c.weeks === weeks} onClick={() => onWeeks(c.weeks)} className={cn("h-9 whitespace-nowrap rounded-md px-1 text-[13px] sm:px-3 sm:text-sm transition-colors", c.weeks === weeks ? "bg-ball font-medium text-ink" : "text-muted hover:text-cream")}>
              {c.label}
            </button>
          ))}
        </div>
      </div>
      {weeks > 0 && (
        <div className="mt-4 space-y-4 border-t border-line pt-4">
          {max > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-muted">
                <span className="block text-[15px] text-cream">{weeks === 1 ? `Every ${day}` : `Every other ${day}`}</span>
                {format(parseISO(dates[0]), "MMM d")} to {format(parseISO(dates[dates.length - 1]), "MMM d, yyyy")}
              </p>
              <div className="flex items-center gap-3">
                <button className={round} aria-label="Fewer sessions" disabled={count <= 2} onClick={() => onCount(count - 1)}><Minus className="h-4 w-4" /></button>
                <span className="w-24 text-center text-[15px] tabular-nums" aria-live="polite">{count} sessions</span>
                <button className={round} aria-label="More sessions" disabled={count >= max} onClick={() => onCount(count + 1)}><Plus className="h-4 w-4" /></button>
              </div>
            </div>
          )}
          {count >= max && (
            <ContactDesk>
              {max > 1 ? `That's the longest repeat we take online (${VENUE.bookAheadMonths} months).` : "This date is too close to the end of online booking to repeat."} For a longer regular slot, message us or call the front desk.
            </ContactDesk>
          )}
        </div>
      )}
    </div>
  );
}
