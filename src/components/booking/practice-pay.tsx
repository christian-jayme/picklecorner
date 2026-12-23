"use client";

import { useState } from "react";
import { payPracticeOrder } from "@/app/practice-pay/actions";
import { Button } from "@/components/ui/button";
import { cn, formatPeso } from "@/lib/utils";

const METHODS = [["qrph", "QR Ph"], ["gcash", "GCash"], ["paymaya", "Maya"], ["card", "Card"]] as const;

/** Stands in for the payment provider's checkout page while developing. */
export function PracticePay({ id, reference, items, successUrl, cancelUrl }: {
  id: string;
  reference: string;
  items: { name: string; amount: number; quantity: number }[];
  successUrl: string;
  cancelUrl: string;
}) {
  const [method, setMethod] = useState<string>("qrph");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const total = items.reduce((n, i) => n + i.amount * i.quantity, 0);

  const pay = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const done = await payPracticeOrder(id, method);
      if (!done.error) return window.location.assign(successUrl);
      setError(done.error);
    } catch {
      setError("We couldn't reach the server. Please try again.");
    }
    setBusy(false);
  };

  return (
    <div>
      <p className="mb-6 rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">Practice only. No real money moves, but the booking is saved.</p>
      <h1 className="display text-4xl">Pay {formatPeso(total)}</h1>
      <p className="mt-2 font-mono text-sm text-muted">{reference}</p>
      <ul className="mt-6 space-y-3 border-y border-line py-5 text-sm">
        {items.map((i) => (
          <li key={i.name} className="flex justify-between gap-6">
            <span className="text-muted">{i.name}{i.quantity > 1 && ` × ${i.quantity}`}</span>
            <span>{formatPeso(i.amount * i.quantity)}</span>
          </li>
        ))}
      </ul>
      <div role="radiogroup" aria-label="Payment method" className="mt-6 grid grid-cols-2 gap-3">
        {METHODS.map(([code, name]) => (
          <button key={code} type="button" role="radio" aria-checked={method === code} onClick={() => setMethod(code)} className={cn("h-12 rounded-xl border text-sm transition-colors", method === code ? "border-ball bg-ball/10" : "border-line bg-surface hover:border-line-strong")}>
            {name}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-5 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
      <div className="mt-6 grid gap-3">
        <Button loading={busy} onClick={pay}>Pay</Button>
        <Button variant="outline" disabled={busy} onClick={() => setError("The payment failed. Nothing was charged. Try again or use another method.")}>Make it fail</Button>
        <Button variant="ghost" disabled={busy} onClick={() => window.location.assign(cancelUrl)}>Cancel</Button>
      </div>
    </div>
  );
}
