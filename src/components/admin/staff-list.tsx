"use client";

import { KeyRound } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { addStaff, resetPassword, updateStaff, type Result } from "@/app/admin/staff/actions";
import { Button } from "@/components/ui/button";
import { update, useStore } from "@/lib/store";
import { ROLES, type Role, type StaffAccount } from "@/lib/staff";
import { cn } from "@/lib/utils";
import { PageHead, Panel, Toggle, useStaff } from "./shell";

interface Actions {
  add: (v: { name: string; email: string; role: Role; password: string }) => Promise<Result>;
  change: (id: string, v: { role?: Role; active?: boolean }) => Promise<Result>;
  reset?: (id: string, password: string) => Promise<Result>;
}

export function LiveStaffList({ staff }: { staff: StaffAccount[] }) {
  return <StaffList staff={staff} actions={{ add: addStaff, change: updateStaff, reset: resetPassword }} />;
}

/** Same screen on sample data. Nothing here can log in. */
export function DemoStaffList() {
  const { staff } = useStore();
  return (
    <StaffList
      staff={staff}
      actions={{
        add: async ({ name, email, role }) => {
          if (staff.some((s) => s.email.toLowerCase() === email.toLowerCase())) return { error: "That email already has an account." };
          update((s) => ({ staff: [...s.staff, { id: crypto.randomUUID(), name, email, role, active: true }] }));
          return {};
        },
        change: async (id, patch) => {
          update((s) => ({ staff: s.staff.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
          return {};
        },
      }}
    />
  );
}

const BLANK = { name: "", email: "", role: "front_desk" as Role, password: "" };
const roles = Object.keys(ROLES) as Role[];

function StaffList({ staff, actions }: { staff: StaffAccount[]; actions: Actions }) {
  const { staff: me, demo } = useStaff();
  const [form, setForm] = useState(BLANK);
  const [resetting, setResetting] = useState<string>();
  const [password, setPassword] = useState("");
  const [pending, start] = useTransition();
  const run = (job: () => Promise<Result>, done: string, after?: () => void) =>
    start(async () => {
      const result = await job().catch((): Result => ({ error: "Something went wrong. Please try again." }));
      if (result.error) return void toast.error(result.error);
      toast.success(done);
      after?.();
    });

  const add = (e: FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (name.length < 2) return void toast.error("Enter the person's name.");
    run(() => actions.add({ ...form, name, email: form.email.trim() }), `${name} added`, () => setForm(BLANK));
  };

  return (
    <>
      <PageHead title="Staff" />
      <Panel title="Add someone" note={demo ? "In the demo this only adds a name to the list. Real logins start once Supabase is connected." : "Give them the email and this first password. They can change it under Your account."}>
        <form onSubmit={add} className={cn("mt-5 grid items-end gap-4 sm:grid-cols-2", demo ? "xl:grid-cols-[1fr_1fr_12rem_auto]" : "xl:grid-cols-[1fr_1fr_11rem_1fr_auto]")}>
          <label className="block text-sm"><span className="mb-2 block text-muted">Name</span><input required maxLength={80} autoComplete="off" className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="block text-sm"><span className="mb-2 block text-muted">Email</span><input required type="email" autoComplete="off" className="field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label className="block text-sm"><span className="mb-2 block text-muted">Role</span>
            <select className="field" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>{roles.map((r) => <option key={r} value={r}>{ROLES[r].label}</option>)}</select>
          </label>
          {!demo && <label className="block text-sm"><span className="mb-2 block text-muted">First password (10+ characters)</span><input required type="password" minLength={10} maxLength={72} autoComplete="new-password" className="field" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>}
          <Button type="submit" loading={pending} className="h-12">Add</Button>
        </form>
        <dl className="mt-6 grid gap-4 border-t border-line pt-5 text-sm sm:grid-cols-2">
          {roles.map((r) => <div key={r}><dt>{ROLES[r].label}</dt><dd className="mt-1 text-muted">{ROLES[r].can}</dd></div>)}
        </dl>
      </Panel>

      <Panel title="Staff accounts" note="Switch off anyone who leaves. They lose access right away, and their past work stays on record." className="mt-4">
        <ul className="mt-5 divide-y divide-line">
          {staff.map((s) => {
            const self = s.id === me.id;
            return (
              <li key={s.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                  <span className={cn("min-w-0 flex-1 basis-56", !s.active && "opacity-50")}>
                    {s.name}{self && <span className="ml-2 rounded-md bg-ball/15 px-2 py-0.5 text-xs text-ball">You</span>}
                    <span className="block truncate text-sm text-muted">{s.email}</span>
                  </span>
                  {self ? <span className="text-sm text-muted">{ROLES[s.role].label}</span> : (
                    <span className="flex items-center gap-3">
                      <select aria-label={`${s.name}'s role`} className="field !w-48" disabled={pending} value={s.role} onChange={(e) => run(() => actions.change(s.id, { role: e.target.value as Role }), `${s.name} is now ${ROLES[e.target.value as Role].label}`)}>
                        {roles.map((r) => <option key={r} value={r}>{ROLES[r].label}</option>)}
                      </select>
                      {actions.reset && <button aria-label={`Set a new password for ${s.name}`} title="Set a new password" onClick={() => { setPassword(""); setResetting(resetting === s.id ? undefined : s.id); }} className="grid h-10 w-10 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-cream"><KeyRound className="h-4 w-4" /></button>}
                      <Toggle on={s.active} label={`${s.name} can log in`} onChange={(active) => !pending && run(() => actions.change(s.id, { active }), `${s.name} ${active ? "can log in again" : "can no longer log in"}`)} />
                    </span>
                  )}
                </div>
                {resetting === s.id && actions.reset && (
                  <form className="mt-3 flex flex-wrap gap-3" onSubmit={(e) => { e.preventDefault(); run(() => actions.reset!(s.id, password), `New password set for ${s.name}`, () => { setPassword(""); setResetting(undefined); }); }}>
                    <input autoFocus required type="password" minLength={10} maxLength={72} autoComplete="new-password" aria-label={`New password for ${s.name}`} placeholder="New password, 10+ characters" className="field !w-72" value={password} onChange={(e) => setPassword(e.target.value)} />
                    <Button type="submit" loading={pending} className="h-12">Set password</Button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
    </>
  );
}
