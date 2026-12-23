"use client";

import { useActionState } from "react";
import { changePassword } from "@/app/admin/account/actions";
import { Button } from "@/components/ui/button";
import { ROLES } from "@/lib/staff";
import { PageHead, Panel, useStaff } from "./shell";

export function Account() {
  const { staff, demo } = useStaff();
  const [state, action, pending] = useActionState(changePassword, undefined);
  return (
    <>
      <PageHead title="Your account" />
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel title={staff.name}>
          <dl className="mt-5 space-y-3 text-sm">
            {[["Email", staff.email], ["Role", ROLES[staff.role].label], ["Can use", ROLES[staff.role].can]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-6 border-b border-line pb-3"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>
            ))}
          </dl>
        </Panel>
        <Panel title="Change your password" note={demo ? "The demo has no passwords. This works once Supabase is connected." : "Use at least 10 characters."}>
          {!demo && (
            <form action={action} className="mt-5 space-y-5">
              <label className="block text-sm"><span className="mb-2 block text-muted">Current password</span><input name="current" type="password" autoComplete="current-password" required className="field" /></label>
              <label className="block text-sm"><span className="mb-2 block text-muted">New password</span><input name="next" type="password" autoComplete="new-password" minLength={10} maxLength={72} required className="field" /></label>
              {state?.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
              {state?.done && <p role="status" className="text-sm text-success">Your password is changed.</p>}
              <Button type="submit" loading={pending}>Change password</Button>
            </form>
          )}
        </Panel>
      </div>
    </>
  );
}
