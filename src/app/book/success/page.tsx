import type { Metadata } from "next";
import { Suspense } from "react";
import { CourtLoader } from "@/components/ui/loaders";
import { LinkButton } from "@/components/ui/button";

export const metadata: Metadata = { title: "Payment received" };

async function Reference({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { ref } = await searchParams;
  return <span className="font-mono text-ball">{ref ?? "your booking"}</span>;
}

export default function SuccessPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  return (
    <main className="mx-auto flex min-h-[90vh] max-w-xl flex-col items-center justify-center gap-6 px-6 text-center">
      <CourtLoader />
      <h1 className="display text-5xl">Thanks! We&rsquo;re confirming your payment.</h1>
      <p className="text-muted">
        Keep this reference: <Suspense fallback="…"><Reference searchParams={searchParams} /></Suspense>. Your slot is confirmed as soon as PayMongo tells us the payment cleared.
      </p>
      <LinkButton href="/" variant="outline">Back to home</LinkButton>
    </main>
  );
}
