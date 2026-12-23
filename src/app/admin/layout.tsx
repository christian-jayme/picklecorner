import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { GateLoader } from "@/components/admin/gate";
import { AdminShell } from "@/components/admin/shell";
import { WithCatalogue } from "@/components/catalogue";
import { requireStaff } from "@/lib/auth";
import { authMode } from "@/lib/auth-mode";

export const metadata: Metadata = { title: "Staff portal", robots: { index: false } };
export const instant = false;

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <Suspense fallback={<GateLoader />}><Frame>{children}</Frame></Suspense>;
}

async function Frame({ children }: { children: ReactNode }) {
  const staff = await requireStaff();
  return <AdminShell staff={staff} demo={authMode === "demo"}><WithCatalogue all>{children}</WithCatalogue></AdminShell>;
}
