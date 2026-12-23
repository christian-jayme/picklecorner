"use client";

import { format } from "date-fns";
import { useCallback, useEffect, useState } from "react";
import { listRefunds, refundSent, type Refund } from "@/app/admin/bookings/actions";
import { Button } from "@/components/ui/button";
import { formatPeso } from "@/lib/utils";
import { Panel, useSave, useStaff } from "./shell";

const PAID: Record<string, string> = { counter: "at the counter", hitpay: "in HitPay", paymongo: "in PayMongo", practice: "on the practice page, no real money" };

/** Money still to be sent back to players. Hidden when there's none. */
export function Refunds() {
  const { demo } = useStaff();
  const [list, setList] = useState<Refund[]>([]);
  const [failed, setFailed] = useState(false);
  const [saving, save] = useSave();
  const load = useCallback(() => listRefunds().then((r) => { setList(r); setFailed(false); }, () => setFailed(true)), []);
  useEffect(() => {
    if (!demo) load();
  }, [demo, load]);

  if (failed) return <p role="alert" className="mb-4 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">Could not load the refunds waiting to be sent. Refresh to try again.</p>;
  if (!list.length) return null;
  return (
    <Panel title={`Refunds to send (${list.length})`} note="Send the money first, then mark it as sent. HitPay can't refund QR Ph, so send those by GCash or bank transfer." className="mb-4 border border-warn/40">
      <ul className="mt-4 divide-y divide-line">
        {list.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <span>
              {r.name} <span className="font-mono text-xs text-muted">{r.reference}</span>
              <span className="block text-xs text-muted">{r.mobile && `${r.mobile} · `}Paid {PAID[r.provider] ?? "online"} · since {format(new Date(r.created_at), "MMM d")}</span>
            </span>
            <span className="flex items-center gap-4">
              <span className="font-medium tabular-nums">{formatPeso(r.amount)}</span>
              <Button size="sm" variant="outline" disabled={saving} onClick={() => {
                if (window.confirm(`Have you already sent ${formatPeso(r.amount)} back to ${r.name}?`)) save(async () => { const done = await refundSent(r.id); await load(); return done; }, "Refund marked as sent");
              }}>Mark as sent</Button>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
