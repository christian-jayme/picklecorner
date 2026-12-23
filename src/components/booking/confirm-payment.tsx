"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LinkButton } from "@/components/ui/button";
import { CourtLoader } from "@/components/ui/loaders";
import { ContactDesk } from "./date-picker";
import { Ticket, type TicketProps } from "./ticket";

const EVERY = 3000;
const TRIES = 30;

/** Waits for the payment to clear, then shows the booking QR. */
export function ConfirmPayment() {
  const params = useSearchParams();
  const reference = params.get("ref") ?? "your booking";
  const order = params.get("order");
  const [state, setState] = useState<"checking" | "slow" | "taken" | "paid">(order ? "checking" : "slow");
  const [ticket, setTicket] = useState<TicketProps>();

  useEffect(() => {
    if (!order) return;
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const check = async (left: number) => {
      try {
        const res = await fetch(`/api/checkout/status?order=${encodeURIComponent(order)}`, { signal: stop.signal });
        const data = await res.json();
        if (stop.signal.aborted) return;
        if (data.status === "taken") return setState("taken");
        if (data.status === "paid") {
          setTicket(data.ticket ?? undefined);
          return setState("paid");
        }
      } catch {
        if (stop.signal.aborted) return; // otherwise a dropped connection, so try again
      }
      if (left <= 1) return setState("slow");
      timer = setTimeout(() => check(left - 1), EVERY);
    };
    check(TRIES);
    return () => {
      stop.abort();
      clearTimeout(timer);
    };
  }, [order]);

  if (state === "paid" && ticket) return <Ticket {...ticket} />;
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-6 text-center">
      {state === "checking" && <CourtLoader label="Checking your payment" />}
      <h1 className="display text-4xl sm:text-5xl">
        {state === "checking" ? "Confirming your booking." : state === "taken" ? "That time was just taken." : state === "paid" ? "This booking has changed." : "We’re still waiting for your payment."}
      </h1>
      <p className="text-muted">Your reference is <span className="font-mono text-ball">{reference}</span>.</p>
      {state === "taken" && <ContactDesk>Your payment came in after your hold ran out, and someone else booked the court. We&rsquo;ll refund you in full. Message us if you&rsquo;d like another time.</ContactDesk>}
      {state === "paid" && <ContactDesk>We received your payment, but these times are no longer booked. Message us or call the front desk if that&rsquo;s not what you expect.</ContactDesk>}
      {state === "slow" && <ContactDesk>If you&rsquo;ve already paid, please don&rsquo;t pay again. Refresh this page in a minute, or send us your reference and we&rsquo;ll check it for you.</ContactDesk>}
      <LinkButton href="/" variant="outline">Back to home</LinkButton>
    </div>
  );
}
