import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfirmPayment } from "@/components/booking/confirm-payment";
import { CourtLoader } from "@/components/ui/loaders";

export const metadata: Metadata = { title: "Your booking", robots: { index: false }, referrer: "no-referrer" };

export default function SuccessPage() {
  return (
    <main className="flex min-h-[90vh] flex-col justify-center px-4 py-16 sm:px-6">
      <Suspense fallback={<CourtLoader label="Checking your payment" />}>
        <ConfirmPayment />
      </Suspense>
    </main>
  );
}
