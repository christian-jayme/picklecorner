"use client";

import { motion } from "motion/react";
import { CircleAlert, CircleCheck, CircleX, UserCheck, X } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/loaders";
import { rangeLabel } from "@/lib/slots";
import type { Booking } from "@/lib/store";
import { judge, ticketReference, type TicketRecord } from "@/lib/ticket";
import { cn } from "@/lib/utils";
import { getCourt } from "@/lib/venue";
import { ScanCamera } from "./scan-camera";
import { useBookingActions, useTicketLookup } from "./use-bookings";

const REREAD = 3000; // the last player's phone is often still in view

type Answer = { key: string; ticket?: TicketRecord; error?: string };

/** Checks a player's ticket by camera, or straight from a reference someone typed or a USB scanner read. */
export function ScanTicket({ code, today, minute, onClose }: { code?: string; today: string; minute: number; onClose: () => void }) {
  const find = useTicketLookup();
  const { saving, mark } = useBookingActions();
  const [asked, setAsked] = useState(code ? { reference: code, n: 0 } : null);
  const [answer, setAnswer] = useState<Answer>();
  const [arrived, setArrived] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [stranger, setStranger] = useState(false); // saw a QR that isn't one of ours
  const [typed, setTyped] = useState("");
  const last = useRef({ reference: "", until: 0 });
  const key = asked ? `${asked.reference}/${asked.n}` : "";

  useEffect(() => {
    if (!asked) return;
    let live = true;
    find(asked.reference).then(
      (ticket) => { if (live) setAnswer({ key, ticket }); },
      (e: Error) => { if (live) setAnswer({ key, error: e.message }); },
    );
    return () => { live = false; };
  }, [asked, key, find]);

  const escape = useEffectEvent((e: KeyboardEvent) => { if (e.key === "Escape") onClose(); });
  useEffect(() => {
    const on = (e: KeyboardEvent) => escape(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const ask = (reference: string) => {
    setStranger(false);
    setArrived(undefined);
    setAsked((a) => ({ reference, n: (a?.n ?? 0) + 1 }));
  };
  const read = (text: string) => {
    const reference = ticketReference(text);
    if (!reference) return setStranger(true);
    if (reference === last.current.reference && Date.now() < last.current.until) return;
    navigator.vibrate?.(60);
    ask(reference);
  };
  const next = () => {
    last.current = { reference: asked?.reference ?? "", until: Date.now() + REREAD };
    setAsked(null);
    setTyped("");
  };

  const result = answer && answer.key === key ? answer : undefined;
  const verdict = result?.ticket && judge(result.ticket, today, minute);
  const name = result?.ticket?.slots[0]?.name;
  const tone = arrived ? "success" : result?.error ? "danger" : verdict?.kind === "ready" ? (verdict.over ? "warn" : "success") : (verdict?.tone ?? "success");
  const Icon = tone === "success" ? CircleCheck : tone === "warn" ? CircleAlert : CircleX;
  const title = arrived ? "Checked in" : result?.error ? "Couldn't check this ticket" : verdict?.kind === "ready" ? (verdict.over ? "This time has ended" : "Good to go") : verdict?.title;
  const text = { success: "text-success", warn: "text-warn", danger: "text-danger" }[tone];

  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/70 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label="Scan ticket" onClick={(e) => e.stopPropagation()} initial={{ y: 24, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 24, scale: 0.98 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium">{code ? "Check ticket" : "Scan ticket"}</h2>
          <button aria-label="Close" autoFocus onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full hairline"><X className="h-4 w-4" /></button>
        </div>

        {!code && (
          // Stays running behind a result so the next player is quick
          <div className={cn(asked && "hidden")}>
            <div className="relative aspect-square overflow-hidden rounded-xl bg-ink">
              {problem ? <p role="alert" className="grid h-full place-items-center p-8 text-center text-sm text-muted">{problem}</p> : <>
                <ScanCamera paused={asked !== null} onRead={read} onError={setProblem} />
                <span aria-hidden className="pointer-events-none absolute inset-[16%] rounded-2xl border-2 border-white/80 shadow-[0_0_0_100vmax_rgb(3_6_15/0.45)]" />
              </>}
            </div>
            <p role="status" className={cn("mt-3 text-center text-sm", stranger ? "text-warn" : "text-muted")}>{problem ? "You can still type the reference below." : stranger ? "That QR isn't a PickleCorner ticket." : "Hold the player's QR inside the square."}</p>
            <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); const r = ticketReference(typed); if (r) ask(r); }}>
              <input aria-label="Booking reference" placeholder="Or type PC-ABC123" value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" autoComplete="off" className="field !h-11 min-w-0 flex-1 text-base" />
              <Button variant="outline" disabled={!ticketReference(typed)}>Check</Button>
            </form>
          </div>
        )}

        {asked && (!result ? (
          <p role="status" className="flex items-center justify-center gap-3 py-16 text-muted"><Spinner /> Checking {asked.reference}</p>
        ) : (
          <div role="status">
            <p className={cn("flex items-center gap-2.5 text-xl font-medium", text)}><Icon className="h-6 w-6 shrink-0" /> {title}</p>
            {name && <p className="display mt-4 text-3xl [overflow-wrap:anywhere]">{name}</p>}
            <p className="mt-1 font-mono text-sm text-muted">{asked.reference}</p>
            {!arrived && (result.error || verdict?.kind === "refused") && <p className="mt-4 text-sm text-muted">{result.error ?? (verdict?.kind === "refused" && verdict.why)}</p>}
            {arrived ? <p className="mt-4">{arrived}</p> : verdict && verdict.slots.length > 0 && <Times slots={verdict.slots} />}
            <div className="mt-6 grid gap-3">
              {!arrived && verdict?.kind === "ready" && (
                <Button size="lg" variant={verdict.over ? "outline" : "ball"} loading={saving} onClick={() => {
                  const times = verdict.slots.map((b) => `${getCourt(b.courtId)?.name}, ${rangeLabel(b.startMinute, b.endMinute)}`).join(" · ");
                  mark(verdict.slots, "checked_in", `${name} checked in`, () => setArrived(times));
                }}><UserCheck className="h-4 w-4" /> {verdict.over ? "Check in anyway" : "Check in"}</Button>
              )}
              {result.error && <Button onClick={() => ask(asked.reference)}>Try again</Button>}
              <Button variant={arrived ? "ball" : "outline"} disabled={saving} onClick={code ? onClose : next}>{code ? "Done" : "Scan next"}</Button>
            </div>
          </div>
        ))}
      </motion.div>
    </motion.div>
  );
}

function Times({ slots }: { slots: Booking[] }) {
  return (
    <ul className="mt-4 divide-y divide-line border-y border-line">
      {slots.map((b) => (
        <li key={b.id} className="flex justify-between gap-4 py-3">
          <span>{getCourt(b.courtId)?.name}</span>
          <span className="tabular-nums">{rangeLabel(b.startMinute, b.endMinute)}</span>
        </li>
      ))}
    </ul>
  );
}
