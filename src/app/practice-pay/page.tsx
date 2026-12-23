import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PracticePay } from "@/components/booking/practice-pay";
import { CourtLoader } from "@/components/ui/loaders";
import { LinkButton } from "@/components/ui/button";
import { getPracticeOrder, practicePay } from "@/lib/practice-pay";

export const metadata: Metadata = { title: "Practice payment", robots: { index: false } };

async function Order({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id = "" } = await searchParams;
  const order = getPracticeOrder(id);
  if (!order) {
    return (
      <div className="text-center">
        <h1 className="display text-4xl">This payment has expired.</h1>
        <p className="mb-6 mt-4 text-muted">Practice payments are cleared when the dev server restarts.</p>
        <LinkButton href="/book">Book again</LinkButton>
      </div>
    );
  }
  return <PracticePay id={id} reference={order.reference} items={order.items} successUrl={order.successUrl} cancelUrl={order.cancelUrl} />;
}

export default function PracticePayPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  if (!practicePay) notFound();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <Suspense fallback={<CourtLoader label="Loading" />}>
        <Order searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
