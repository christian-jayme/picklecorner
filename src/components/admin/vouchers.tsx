"use client";

import { motion } from "motion/react";
import { format, parseISO } from "date-fns";
import { Copy, Pencil, Shuffle, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { promoStatus, type PromoStatus } from "@/lib/pricing";
import { deleteCode, saveCode } from "@/app/admin/promotions/actions";
import { update } from "@/lib/store";
import { bookingReference, cn, formatPeso, toISODate } from "@/lib/utils";
import type { PromoCode } from "@/lib/venue";
import { Panel, Toggle, useSave, useStaff } from "./shell";

const BLANK = { code: "", kind: "percent" as PromoCode["kind"], value: "", minSpend: "", maxDiscount: "", limited: false, limit: "", expires: false, endsAt: "", public: false };
const KINDS: { value: PromoCode["kind"]; label: string }[] = [{ value: "percent", label: "Percent off" }, { value: "fixed", label: "Pesos off" }];
type Form = typeof BLANK;

const STATUS: Record<PromoStatus, { label: string; cls: string }> = {
  live: { label: "Live", cls: "bg-success/15 text-success" },
  off: { label: "Off", cls: "bg-white/5 text-muted" },
  expired: { label: "Expired", cls: "bg-danger/15 text-danger" },
  used_up: { label: "Used up", cls: "bg-danger/15 text-danger" },
};

const toForm = (p: PromoCode): Form => ({
  code: p.code,
  kind: p.kind,
  value: String(p.value),
  minSpend: p.minSpend ? String(p.minSpend) : "",
  maxDiscount: p.maxDiscount ? String(p.maxDiscount) : "",
  limited: Boolean(p.usageLimit),
  limit: p.usageLimit ? String(p.usageLimit) : "",
  expires: Boolean(p.endsAt),
  endsAt: p.endsAt ?? "",
  public: Boolean(p.public),
});

const describe = (p: Pick<PromoCode, "kind" | "value" | "minSpend" | "maxDiscount">) =>
  `${p.kind === "percent" ? `${p.value}%` : formatPeso(p.value)} off${p.maxDiscount ? `, up to ${formatPeso(p.maxDiscount)}` : ""}${p.minSpend ? ` when you spend ${formatPeso(p.minSpend)}` : ""}`;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm"><span className="mb-2 block text-muted">{label}</span>{children}</label>;
}

/** Demo versions of the two saves, kept in this browser. */
const demoActions: { saveCode: typeof saveCode; deleteCode: typeof deleteCode } = {
  saveCode: async (next, editing) => {
    update((s) => ({ promoCodes: editing ? s.promoCodes.map((p) => (p.code === editing ? next : p)) : [next, ...s.promoCodes] }));
    return {};
  },
  deleteCode: async (code) => {
    update((s) => ({ promoCodes: s.promoCodes.filter((x) => x.code !== code) }));
    return {};
  },
};

export function Vouchers({ codes: promoCodes }: { codes: PromoCode[] }) {
  const { demo } = useStaff();
  const actions = demo ? demoActions : { saveCode, deleteCode };
  const [saving, run] = useSave();
  const [form, setForm] = useState<Form>(BLANK);
  const [editing, setEditing] = useState<string>();
  const [today] = useState(() => toISODate(new Date()));
  const top = useRef<HTMLFormElement>(null);
  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
  const old = promoCodes.find((p) => p.code === editing);

  const reset = () => {
    setForm(BLANK);
    setEditing(undefined);
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    const code = form.code.trim().toUpperCase();
    const value = Number(form.value);
    const limit = Number(form.limit);
    const used = old?.uses ?? 0;
    if (!/^[A-Z0-9]{3,20}$/.test(code)) return void toast.error("Codes are 3 to 20 letters or numbers.");
    if (promoCodes.some((p) => p.code === code && p.code !== editing)) return void toast.error("That code already exists.");
    if (!(value > 0) || (form.kind === "percent" && value > 100)) return void toast.error("Enter a valid discount.");
    if (form.limited && !(Number.isInteger(limit) && limit > 0)) return void toast.error("Enter how many times the code can be used.");
    if (form.limited && limit < used) return void toast.error(`This code has already been used ${used} times, so the limit can't be lower.`);
    if (form.expires && !form.endsAt) return void toast.error("Pick the last day the code works.");
    if (form.expires && form.endsAt < today && form.endsAt !== old?.endsAt) return void toast.error("The expiry date has already passed.");

    const terms = {
      kind: form.kind,
      value,
      minSpend: Math.max(0, Number(form.minSpend) || 0),
      maxDiscount: form.kind === "percent" && Number(form.maxDiscount) > 0 ? Number(form.maxDiscount) : undefined,
    };
    // Keep hand-written wording unless the discount itself changed
    const same = old && old.kind === terms.kind && old.value === terms.value && old.minSpend === terms.minSpend && old.maxDiscount === terms.maxDiscount;
    const next: PromoCode = {
      code,
      ...terms,
      description: same ? old.description : describe(terms),
      active: old?.active ?? true,
      uses: used,
      usageLimit: form.limited ? limit : undefined,
      endsAt: form.expires ? form.endsAt : undefined,
      public: form.public,
    };
    run(() => actions.saveCode(next, editing), old ? `${code} updated` : `${code} is ready to use`, reset);
  };

  const remove = (code: string) => {
    if (!window.confirm(`Delete ${code}? Players won't be able to use it any more.`)) return;
    run(() => actions.deleteCode(code), `${code} deleted`, () => editing === code && reset());
  };

  return (
    <Panel title={editing ? `Edit ${editing}` : "Vouchers and discount codes"} note="Players type the code at checkout. One booking counts as one use, even when it repeats weekly." className="mt-4">
      <form ref={top} onSubmit={save} className="mt-5 scroll-mt-8">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="text-sm">
            <label htmlFor="voucher-code" className="mb-2 block text-muted">Code</label>
            <span className="flex gap-2">
              <input id="voucher-code" className="field min-w-0 font-mono" disabled={Boolean(editing)} value={form.code} onChange={(e) => set({ code: e.target.value.toUpperCase() })} />
              {!editing && <button type="button" aria-label="Generate a random code" title="Generate a random code" onClick={() => set({ code: bookingReference().replace("PC-", "PC") })} className="grid w-12 shrink-0 place-items-center rounded-lg hairline text-muted hover:text-cream"><Shuffle className="h-4 w-4" /></button>}
            </span>
          </div>
          <Field label="Type"><Select value={form.kind} onChange={(kind) => set({ kind })} options={KINDS} /></Field>
          <Field label={form.kind === "percent" ? "Percent off" : "Amount off (₱)"}><input type="number" min={1} className="field" value={form.value} onChange={(e) => set({ value: e.target.value })} /></Field>
          <Field label="Minimum spend (₱, optional)"><input type="number" min={0} className="field" value={form.minSpend} onChange={(e) => set({ minSpend: e.target.value })} /></Field>
        </div>

        <div className="mt-4 grid gap-4 xl:grid-cols-2">
          <Option label="Limit how many times it can be used" on={form.limited} onChange={(limited) => set({ limited })}>
            <input type="number" min={1} step={1} aria-label="Total uses allowed" placeholder="Total uses" className="field !w-36" value={form.limit} onChange={(e) => set({ limit: e.target.value })} />
          </Option>
          <Option label="Set an expiry date" on={form.expires} onChange={(expires) => set({ expires })}>
            <input type="date" min={today} aria-label="Last day it works" className="field !w-44" value={form.endsAt} onChange={(e) => set({ endsAt: e.target.value })} />
          </Option>
          {form.kind === "percent" && (
            <Option label="Cap the discount (₱, optional)">
              <input type="number" min={0} aria-label="Largest discount in pesos" placeholder="No cap" className="field !w-36" value={form.maxDiscount} onChange={(e) => set({ maxDiscount: e.target.value })} />
            </Option>
          )}
          <Option label="Advertise it on the landing page" on={form.public} onChange={(v) => set({ public: v })} />
        </div>

        <div className="mt-5 flex gap-3">
          <Button type="submit" disabled={saving}>{editing ? "Save changes" : "Create code"}</Button>
          {editing && <Button type="button" variant="ghost" onClick={reset}>Cancel</Button>}
        </div>
      </form>

      <ul className="mt-8 divide-y divide-line border-t border-line">
        {promoCodes.map((p) => {
          const status = STATUS[promoStatus(p)];
          return (
            <motion.li layout="position" key={p.code} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
              <div className="min-w-0 flex-1 basis-64">
                <p className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono">{p.code}</span>
                  <span className={cn("rounded-md px-2 py-0.5 text-xs", status.cls)}>{status.label}</span>
                  {p.public && <span className="rounded-md bg-ball/15 px-2 py-0.5 text-xs text-ball">On landing page</span>}
                </p>
                <p className="mt-1 text-sm text-muted">{p.description}</p>
              </div>
              <div className="w-44 text-sm">
                <p className="tabular-nums">{p.usageLimit ? `${p.uses} of ${p.usageLimit.toLocaleString()} used` : `${p.uses} used, no limit`}</p>
                {p.usageLimit && <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full bg-ball" style={{ width: `${Math.min(100, (p.uses / p.usageLimit) * 100)}%` }} /></span>}
                <p className="mt-1.5 text-muted">{p.endsAt ? `Until ${format(parseISO(p.endsAt), "MMM d, yyyy")}` : "No expiry"}</p>
              </div>
              <div className="flex items-center gap-1">
                <Icon label={`Copy ${p.code}`} onClick={() => navigator.clipboard.writeText(p.code).then(() => toast.success(`${p.code} copied`), () => toast.error("Couldn't copy the code."))}><Copy className="h-4 w-4" /></Icon>
                <Icon label={`Edit ${p.code}`} onClick={() => { setForm(toForm(p)); setEditing(p.code); top.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }}><Pencil className="h-4 w-4" /></Icon>
                <Icon label={`Delete ${p.code}`} onClick={() => remove(p.code)}><Trash2 className="h-4 w-4" /></Icon>
                <span className="ml-2"><Toggle on={p.active} disabled={saving} label={`${p.code} active`} onChange={(active) => run(() => actions.saveCode({ ...p, active }, p.code), `${p.code} is ${active ? "on" : "off"}`)} /></span>
              </div>
            </motion.li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** A setting row. With a switch, its input only shows once switched on. */
function Option({ label, on, onChange, children }: { label: string; on?: boolean; onChange?: (v: boolean) => void; children?: ReactNode }) {
  return (
    <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-2 text-sm hairline">
      <span className="flex items-center gap-3">
        {onChange && <Toggle on={Boolean(on)} label={label} onChange={onChange} />}
        {label}
      </span>
      {(on || !onChange) && children}
    </div>
  );
}

function Icon({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button aria-label={label} title={label} onClick={onClick} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-cream">{children}</button>;
}
