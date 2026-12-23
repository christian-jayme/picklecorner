"use client";

import { motion } from "motion/react";
import { format, parseISO } from "date-fns";
import { QRCodeSVG } from "qrcode.react";
import { LinkButton } from "@/components/ui/button";
import { rangeLabel, type Range } from "@/lib/slots";
import type { Booking } from "@/lib/store";
import { cn, formatPeso } from "@/lib/utils";
import { getCourt } from "@/lib/venue";

const EASE = [0.16, 1, 0.3, 1] as const;

export interface TicketProps {
  reference: string;
  slots: Range[];
  total: number;
  name: string;
  method: Booking["method"];
}

/** The player's booking, with the QR the front desk scans. */
export function Ticket({ reference, slots, total, name, method }: TicketProps) {
  const dates = [...new Set(slots.map((s) => s.date))];
  return (
    <div className="mx-auto max-w-lg text-center">
      <h1 className="display text-5xl">You&rsquo;re on court.</h1>
      <p className="mt-4 text-muted">Show this QR at the front desk. Take a screenshot so you have it offline.</p>
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, delay: 0.35, ease: EASE }}
        className="mt-10 overflow-hidden rounded-xl bg-cream text-left text-ink"
      >
        <div className="grid place-items-center p-8">
          <QRCodeSVG value={reference} size={184} bgColor="transparent" fgColor="#03060f" level="M" />
          <p className="mt-5 font-mono text-2xl font-bold tracking-widest">{reference}</p>
        </div>
        <div className="relative border-t-2 border-dashed border-ink/20 p-8">
          <span className="absolute -left-4 -top-4 h-8 w-8 rounded-full bg-ink" />
          <span className="absolute -right-4 -top-4 h-8 w-8 rounded-full bg-ink" />
          {dates.length > 1 && <p className="mb-5 text-sm opacity-70">{dates.length} sessions. Show this same code each time.</p>}
          <div className="space-y-5">
            {dates.map((d) => (
              <div key={d}>
                <p className={cn("font-semibold tracking-[-0.03em]", dates.length > 1 ? "text-base" : "text-xl")}>{format(parseISO(d), "EEEE, MMMM d")}</p>
                <ul className="mt-1.5 space-y-1.5 text-sm">
                  {slots.filter((s) => s.date === d).map((s) => (
                    <li key={`${s.date}|${s.courtId}|${s.startMinute}`} className="flex justify-between">
                      <span>{getCourt(s.courtId)?.name}</span>
                      <span>{rangeLabel(s.startMinute, s.endMinute)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-5 flex justify-between border-t border-ink/10 pt-4 text-sm">
            <span>{name} · {method}</span>
            <span className="font-bold">{formatPeso(total)}</span>
          </p>
        </div>
      </motion.div>
      <div className="mt-8 flex justify-center gap-3">
        <LinkButton href={`/book/manage?ref=${reference}`} variant="outline">Change this booking</LinkButton>
        <LinkButton href="/" variant="ghost">Back to home</LinkButton>
      </div>
    </div>
  );
}
