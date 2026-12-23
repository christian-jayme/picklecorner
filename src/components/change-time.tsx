"use client";

import { useState, type ReactNode } from "react";
import { Select } from "@/components/ui/select";
import { planChange, STEP, type Change } from "@/lib/slots";
import type { Booking } from "@/lib/store";
import { minutesToLabel } from "@/lib/utils";
import { VENUE, type Promotion, type RateRule } from "@/lib/venue";

/** Picks new start and end times for a booking. Only offers free time, and earlier endings only when `shorten` is on. */
export function ChangeTime({ play, day, isFree, earliest = VENUE.hours.open, shorten, rates, promotions, children }: {
  play: Booking[];
  day: Date;
  isFree: (minute: number) => boolean;
  earliest?: number;
  shorten: boolean;
  rates: RateRule[];
  promotions: Promotion[];
  children: (plan: Change, from: number, to: number) => ReactNode;
}) {
  const start = play[0].startMinute;
  const end = play[play.length - 1].endMinute;
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  const starts = [start];
  for (let m = start - STEP; m >= earliest && isFree(m); m -= STEP) starts.unshift(m);
  const ends = [end];
  for (let m = end; m < VENUE.hours.close && isFree(m); m += STEP) ends.push(m + STEP);
  if (shorten) {
    for (let m = start + STEP; m < end; m += STEP) starts.push(m);
    for (let m = end - STEP; m > start; m -= STEP) ends.unshift(m);
  }
  const options = (list: number[]) => list.map((value) => ({ value, label: minutesToLabel(value) }));
  const changed = from !== start || to !== end;
  const plan = planChange(play, day, from, to, rates, promotions);

  if (starts.length === 1 && ends.length === 1) return <p className="text-sm text-muted">There&rsquo;s no free time right before or after this booking.</p>;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm"><span className="mb-2 block text-muted">From</span><Select value={from} onChange={setFrom} options={options(starts)} /></label>
        <label className="block text-sm"><span className="mb-2 block text-muted">Until</span><Select value={to} onChange={setTo} options={options(ends)} /></label>
      </div>
      {plan ? children(plan, from, to) : changed && (
        <p role="status" className="text-sm text-muted">{from >= to ? "The end has to be after the start." : "Add time or take time off, one at a time."}</p>
      )}
    </div>
  );
}
