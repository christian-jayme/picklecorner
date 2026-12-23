import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DemoRoles, LoginForm } from "@/components/admin/login";
import { Logo } from "@/components/site/logo";
import { getStaff } from "@/lib/auth";
import { authMode } from "@/lib/auth-mode";
import { ROLES } from "@/lib/staff";

export const metadata: Metadata = { title: "Staff login", robots: { index: false } };

export default function Page({ searchParams }: PageProps<"/login">) {
  return (
    <main className="relative grid min-h-screen place-items-center px-5 py-12">
      <div className="page-grid absolute inset-0" />
      <div className="relative w-full max-w-md">
        <Link href="/" aria-label="PickleCorner home" className="mb-8 inline-block"><Logo /></Link>
        <div className="rounded-xl hairline bg-surface p-6 sm:p-8">
          <h1 className="display text-3xl">Staff login</h1>
          <Suspense fallback={<div className="skeleton mt-6 h-64 rounded-lg" />}>
            <Entry searchParams={searchParams} />
          </Suspense>
        </div>
        <p className="mt-6 text-sm text-muted">Here to play? <Link href="/book" className="text-cream underline underline-offset-4">Book a court</Link>. You don&rsquo;t need an account.</p>
      </div>
    </main>
  );
}

async function Entry({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const [{ next }, staff] = await Promise.all([searchParams, getStaff()]);
  if (staff) redirect(ROLES[staff.role].home);
  const to = typeof next === "string" ? next : undefined;
  if (authMode === "incomplete") return <p role="alert" className="mt-4 text-sm leading-relaxed text-danger">Staff login isn&rsquo;t fully set up. One or more Supabase keys are missing on the server.</p>;
  return authMode === "demo" ? <DemoRoles next={to} /> : <LoginForm next={to} />;
}
