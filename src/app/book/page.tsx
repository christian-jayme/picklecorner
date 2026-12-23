import type { Metadata } from "next";
import { Suspense } from "react";
import { WithCatalogue } from "@/components/catalogue";
import { BookingFlow } from "@/components/booking/booking-flow";
import { CourtLoader } from "@/components/ui/loaders";
import { ClientOnly } from "@/components/ui/client-only";

export const metadata: Metadata = { title: "Book a court" };

export default function BookPage() {
  return (
    <Suspense fallback={<div className="grid min-h-[60vh] place-items-center"><CourtLoader label="Warming up" /></div>}>
      <ClientOnly>
        <WithCatalogue><BookingFlow /></WithCatalogue>
      </ClientOnly>
    </Suspense>
  );
}
