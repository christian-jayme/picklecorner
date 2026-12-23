"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { BadgePercent, CalendarDays, ChartNoAxesColumn, ConciergeBell, ExternalLink, LayoutDashboard, LogOut, PanelsTopLeft, RotateCcw, Tags, Users } from "lucide-react";
import { createContext, use, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { signOut } from "@/app/login/actions";
import { Logo } from "@/components/site/logo";
import { ClientOnly } from "@/components/ui/client-only";
import { resetDemo } from "@/lib/store";
import { canOpen, ROLES, type Result, type Staff } from "@/lib/staff";
import { cn } from "@/lib/utils";

const StaffContext = createContext<{ staff: Staff; demo: boolean } | null>(null);

/** Who is signed in. For showing and hiding things only: the server does the real checks. */
export function useStaff() {
  const value = use(StaffContext);
  if (!value) throw new Error("useStaff needs AdminShell above it");
  return value;
}

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/desk", label: "Front desk", icon: ConciergeBell },
  { href: "/admin/bookings", label: "Bookings", icon: CalendarDays },
  { href: "/admin/reports", label: "Reports", icon: ChartNoAxesColumn },
  { href: "/admin/pricing", label: "Pricing", icon: Tags },
  { href: "/admin/promotions", label: "Promotions", icon: BadgePercent },
  { href: "/admin/content", label: "Landing page", icon: PanelsTopLeft },
  { href: "/admin/staff", label: "Staff", icon: Users },
];

export function AdminShell({ staff, demo, children }: { staff: Staff; demo: boolean; children: ReactNode }) {
  const path = usePathname();
  const exit = <form action={signOut}><button className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm text-muted hover:text-cream"><LogOut className="h-4 w-4" /> {demo ? "Switch role" : "Log out"}</button></form>;
  return (
    <StaffContext value={{ staff, demo }}>
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="shrink-0 border-b border-line bg-surface/60 lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between p-5">
          <Link href="/" aria-label="PickleCorner home"><Logo /></Link>
          <span className="lg:hidden">{exit}</span>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col" aria-label="Staff portal">
          {NAV.filter((n) => canOpen(staff.role, n.href)).map((n) => {
            const on = path === n.href;
            return (
              <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={cn("relative flex shrink-0 items-center gap-3 rounded-xl px-4 py-2.5 text-sm transition-colors", on ? "text-ink" : "text-muted hover:text-cream")}>
                {on && <motion.span layoutId="admin-nav" className="absolute inset-0 rounded-xl bg-ball" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
                <n.icon className="relative h-4 w-4" />
                <span className="relative">{n.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto hidden space-y-1 p-3 text-sm text-muted lg:block">
          <Link href="/" className="flex items-center gap-3 rounded-xl px-4 py-2.5 hover:text-cream"><ExternalLink className="h-4 w-4" /> View site</Link>
          {demo && staff.role === "owner" && <button
            className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 hover:text-cream"
            onClick={() => {
              if (!window.confirm("Clear every booking and edit you made in this demo?")) return;
              resetDemo();
              toast("Demo data reset");
            }}
          >
            <RotateCcw className="h-4 w-4" /> Reset demo
          </button>}
          {exit}
          <Link href="/admin/account" className="mt-2 block border-t border-line px-4 pt-4 pb-2 hover:text-cream"><span className="block truncate text-cream">{staff.name}</span>{ROLES[staff.role].label}</Link>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-8 sm:px-8">
        {(demo || path === "/admin/content") && <p className="mb-8 rounded-xl bg-ball/10 px-4 py-3 text-sm text-ball">
          {demo ? <>Demo, viewing as {ROLES[staff.role].label}. Bookings are samples and changes save in this browser only.</> : <>Changes to the landing page save in this browser only for now, so players won&rsquo;t see them yet.</>}
        </p>}
        <ClientOnly>{children}</ClientOnly>
      </main>
    </div>
    </StaffContext>
  );
}

/** Runs a save and reports how it went. */
export function useSave() {
  const [saving, start] = useTransition();
  const save = (job: () => Promise<Result>, done: string, after?: () => void) =>
    start(async () => {
      const result = await job().catch((): Result => ({ error: "Something went wrong. Please try again." }));
      if (result.error) return void toast.error(result.error);
      toast.success(done);
      if (after) start(after);
    });
  return [saving, save] as const;
}

/** Shown while bookings load, and when they can't be refreshed. */
export function BookingsNotice({ ready, error, retry }: { ready: boolean; error?: string; retry: () => void }) {
  if (error) return (
    <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
      <span>{error}{ready && " What you see may be out of date."}</span>
      <button onClick={retry} className="font-medium underline underline-offset-4">Try again</button>
    </div>
  );
  if (ready) return null;
  return <div role="status" aria-label="Loading bookings" className="space-y-4">{[28, 72].map((h) => <div key={h} className="skeleton rounded-xl" style={{ height: h * 4 }} />)}</div>;
}

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <h1 className="display text-4xl">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Panel({ title, note, children, className }: { title?: string; note?: string; children: ReactNode; className?: string }) {
  return (
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }} className={cn("rounded-xl hairline bg-surface p-6", className)}>
      {title && <h2 className="font-medium">{title}</h2>}
      {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      {children}
    </motion.section>
  );
}

export function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={cn("flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors disabled:opacity-60", on ? "justify-end bg-ball" : "justify-start bg-surface-3")}>
      <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 34 }} className={cn("h-5 w-5 rounded-full", on ? "bg-ink" : "bg-muted")} />
    </button>
  );
}
