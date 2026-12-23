"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { addDays } from "date-fns";
import { useMemo, useState } from "react";
import { isSale } from "@/lib/store";
import { courtHours, lastDays, sumRevenue, utilization } from "@/lib/metrics";
import { formatPeso, minutesToLabel, toISODate } from "@/lib/utils";
import { getCourt } from "@/lib/venue";
import { Clock } from "./clock";
import { RevenueBars } from "./charts";
import { Refunds } from "./refunds";
import { BookingsNotice, PageHead, Panel } from "./shell";
import { useBookings } from "./use-bookings";

export function Dashboard() {
  const [now] = useState(() => new Date());
  const { list, ready, error, retry } = useBookings(toISODate(addDays(now, -29)), toISODate(now));
  const days = useMemo(() => lastDays(now, 30, list), [now, list]);
  const today = days.slice(-1);
  const week = days.slice(-7);
  const minute = now.getHours() * 60 + now.getMinutes();
  const upcoming = today[0].sales
    .filter((b) => isSale(b) && b.endMinute > minute)
    .sort((a, b) => a.startMinute - b.startMinute)
    .slice(0, 8);
  const kpis = [
    { label: "Booked for today", value: sumRevenue(today), peso: true },
    { label: "Last 7 days", value: sumRevenue(week), peso: true },
    { label: "Court-hours today", value: courtHours(today[0].sales) },
    { label: "Courts full, last 7 days", value: Math.round(utilization(week) * 100), suffix: "%" },
  ];
  return (
    <>
      <PageHead title="Today at a glance"><Clock /></PageHead>
      <BookingsNotice ready={ready} error={error} retry={retry} />
      <Refunds />
      {ready && <>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {kpis.map((k) => (
          <Panel key={k.label} className="p-5">
            <p className="text-sm text-muted">{k.label}</p>
            <p className="mt-3 font-display text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">
              {k.peso ? formatPeso(k.value) : `${k.value}${k.suffix ?? ""}`}
            </p>
          </Panel>
        ))}
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <Panel title="Revenue, last 30 days"><RevenueBars days={days} /></Panel>
        <Panel title="Next on court">
          <ul className="mt-5 divide-y divide-line">
            {upcoming.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span>
                  {b.name}
                  <span className="block text-xs text-muted">{getCourt(b.courtId)?.name} · {b.method}</span>
                </span>
                <span className="text-right">
                  {minutesToLabel(b.startMinute)}
                  <span className="block text-xs text-muted">{b.status === "checked_in" ? "Checked in" : b.status === "no_show" ? "No-show" : "Expected"}</span>
                </span>
              </li>
            ))}
            {!upcoming.length && <li className="py-3 text-sm text-muted">Nothing else booked today.</li>}
          </ul>
          <Link href="/admin/bookings" className="mt-4 inline-flex items-center gap-2 text-sm text-ball">Open the board <ArrowRight className="h-4 w-4" /></Link>
        </Panel>
      </div>
      </>}
    </>
  );
}
