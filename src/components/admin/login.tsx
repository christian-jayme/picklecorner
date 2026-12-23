"use client";

import { ArrowRight } from "lucide-react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { signIn, signInDemo } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/loaders";
import { ROLES, type Role } from "@/lib/staff";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signIn, undefined);
  return (
    <form action={action} className="mt-6 space-y-5">
      {next && <input type="hidden" name="next" value={next} />}
      <label className="block text-sm"><span className="mb-2 block text-muted">Email</span><input name="email" type="email" autoComplete="username" required defaultValue={state?.email} className="field" /></label>
      <label className="block text-sm"><span className="mb-2 block text-muted">Password</span><input name="password" type="password" autoComplete="current-password" required className="field" /></label>
      {state?.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <Button type="submit" loading={pending} className="w-full">Log in</Button>
      <p className="text-sm text-muted">Forgot your password? Ask the owner or manager to set a new one.</p>
    </form>
  );
}

export function DemoRoles({ next }: { next?: string }) {
  return (
    <>
      <p className="mt-2 text-sm leading-relaxed text-muted">This is a demo, so there&rsquo;s no password. Pick a role to see what that person would see.</p>
      <div className="mt-6 space-y-3">
        {(Object.keys(ROLES) as Role[]).map((role) => (
          <form key={role} action={signInDemo}>
            <input type="hidden" name="role" value={role} />
            {next && <input type="hidden" name="next" value={next} />}
            <RoleButton role={role} />
          </form>
        ))}
      </div>
    </>
  );
}

function RoleButton({ role }: { role: Role }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="group flex w-full items-center justify-between gap-4 rounded-lg p-4 text-left transition-colors hairline hover:border-ball/60 hover:bg-ball/10">
      <span>{ROLES[role].label}<span className="mt-0.5 block text-sm text-muted">{ROLES[role].can}</span></span>
      {pending ? <Spinner /> : <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-1 group-hover:text-cream" />}
    </button>
  );
}
