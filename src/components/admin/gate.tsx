import { Suspense, type ReactNode } from "react";
import { CourtLoader } from "@/components/ui/loaders";
import { requireStaff } from "@/lib/auth";
import type { StaffPage } from "@/lib/staff";

/**
 * Wraps every staff page. The check lives here and not only in the layout, because a layout
 * doesn't run again when someone moves between its pages.
 */
export function Gate({ page, children }: { page: StaffPage; children: ReactNode }) {
  return <Suspense fallback={<GateLoader />}><Checked page={page}>{children}</Checked></Suspense>;
}

async function Checked({ page, children }: { page: StaffPage; children: ReactNode }) {
  await requireStaff(page);
  return children;
}

export function GateLoader() {
  return <div className="grid min-h-[60vh] place-items-center"><CourtLoader label="Warming up" /></div>;
}
