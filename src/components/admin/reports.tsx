"use client";

import { Download } from "lucide-react";
import { addDays } from "date-fns";
import { useMemo, useState } from "react";
import { courtHours, groupRevenue, lastDays, sumRevenue, utilization } from "@/lib/metrics";
import { formatPeso, minutesToLabel, toISODate } from "@/lib/utils";
import { getCourt } from "@/lib/venue";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { BarList, Heatmap, RevenueBars } from "./charts";
import { BookingsNotice, PageHead, Panel } from "./shell";
import { useBookings } from "./use-bookings";

const PERIODS = [7, 30, 90].map((value) => ({ value, label: `Last ${value} days` }));

// Quote every cell, and defuse values a spreadsheet would run as a formula
const cell = (v: string | number) => {
  const t = String(v);
  return `"${(typeof v === "string" && /^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
};

export function Reports() {
  const [now] = useState(() => new Date());
  const [range, setRange] = useState(30);
  const { list, ready, error, retry } = useBookings(toISODate(addDays(now, 1 - range)), toISODate(now));
  const days = useMemo(() => lastDays(now, range, list), [now, range, list]);
  const hours = days.reduce((a, d) => a + courtHours(d.sales), 0);
  const revenue = sumRevenue(days);

  const exportCsv = () => {
    const rows = days.flatMap((d) =>
      d.sales.map((b) => [b.reference, b.date, minutesToLabel(b.startMinute), minutesToLabel(b.endMinute), getCourt(b.courtId)?.name ?? "", b.name, b.method, b.source, b.status, b.price]),
    );
    const csv = [["Reference", "Date", "Start", "End", "Court", "Customer", "Method", "Source", "Status", "Amount"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `picklecorner-sales-${toISODate(now)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHead title="Reports">
        <Select aria-label="Period" className="!h-11 !w-44" value={range} onChange={setRange} options={PERIODS} />
        <Button variant="outline" disabled={!ready} onClick={exportCsv}><span className="flex items-center gap-2"><Download className="h-4 w-4" /> Export CSV</span></Button>
      </PageHead>
      <BookingsNotice ready={ready} error={error} retry={retry} />
      {ready && <>
      <div className="grid gap-4 sm:grid-cols-3">
        {[["Court revenue", formatPeso(revenue)], ["Average per court-hour", formatPeso(hours ? revenue / hours : 0)], ["Courts full", `${Math.round(utilization(days) * 100)}%`]].map(([l, v]) => (
          <Panel key={l} className="p-5"><p className="text-sm text-muted">{l}</p><p className="mt-3 font-display text-3xl font-semibold tracking-[-0.03em]">{v}</p></Panel>
        ))}
      </div>
      <Panel title="Daily revenue" className="mt-4"><RevenueBars key={range} days={days} /></Panel>
      <Panel title="When your courts are busy" className="mt-4"><Heatmap days={days} /></Panel>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Panel title="By court"><BarList rows={groupRevenue(days, (b) => getCourt(b.courtId)?.name ?? "Other")} /></Panel>
        <Panel title="By payment method"><BarList rows={groupRevenue(days, (b) => b.method)} /></Panel>
      </div>
      </>}
    </>
  );
}
