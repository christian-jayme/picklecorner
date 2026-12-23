import type { Metadata } from "next";
import { Suspense } from "react";
import { WithCatalogue } from "@/components/catalogue";
import { ManageBooking } from "@/components/booking/manage-booking";
import { CourtLoader } from "@/components/ui/loaders";
import { ClientOnly } from "@/components/ui/client-only";

export const metadata: Metadata = { title: "Change a booking" };

export default function ManagePage() {
  return (
    <Suspense fallback={<div className="grid min-h-[60vh] place-items-center"><CourtLoader label="Warming up" /></div>}>
      <ClientOnly>
        <WithCatalogue><ManageBooking /></WithCatalogue>
      </ClientOnly>
    </Suspense>
  );
}
