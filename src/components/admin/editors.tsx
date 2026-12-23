"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { setPromotion } from "@/app/admin/promotions/actions";
import { Button, LinkButton } from "@/components/ui/button";
import { update, useStore, type SiteContent } from "@/lib/store";
import { dayLabel, formatPeso, minutesToLabel } from "@/lib/utils";
import { useCatalogue } from "@/lib/use-catalogue";
import type { PromoCode, Promotion } from "@/lib/venue";
import { PageHead, Panel, Toggle, useSave, useStaff } from "./shell";
import { Vouchers } from "./vouchers";

/** `codes` are the saved vouchers. Left out in the demo, which keeps its own. */
export function PromotionsEditor({ codes }: { codes?: PromoCode[] }) {
  const { promotions } = useCatalogue();
  const demoCodes = useStore().promoCodes;
  const { demo } = useStaff();
  const [saving, save] = useSave();
  const setPromo = (p: Promotion, active: boolean) =>
    save(async () => (demo ? (update((s) => ({ promotions: s.promotions.map((x) => (x.id === p.id ? { ...x, active } : x)) })), {}) : setPromotion(p.id, active)), `${p.name} is ${active ? "on" : "off"}`);

  return (
    <>
      <PageHead title="Promotions" />
      <Panel title="Automatic discounts" note="Applied on the booking grid without a code, and announced on the landing page.">
        <ul className="mt-5 divide-y divide-line">
          {promotions.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-4 py-4">
              <span>{p.name}<span className="block text-sm text-muted">{p.kind === "percent" ? `${p.value}%` : formatPeso(p.value)} off, {dayLabel(p.weekdays).toLowerCase()}, {minutesToLabel(p.startMinute)} – {minutesToLabel(p.endMinute)}</span></span>
              <Toggle on={p.active} disabled={saving} label={p.name} onChange={(active) => setPromo(p, active)} />
            </li>
          ))}
        </ul>
      </Panel>
      <Vouchers codes={codes ?? demoCodes} />
    </>
  );
}

export function ContentEditor() {
  const { content } = useStore();
  const [draft, setDraft] = useState<SiteContent | null>(null);
  const c = draft ?? content;
  const set = (patch: Partial<SiteContent>) => setDraft({ ...c, ...patch });
  const fields = [["title", "Headline"], ["accent", "Headline ending"], ["cta", "Button text"]] as const;
  return (
    <>
      <PageHead title="Landing page">
        <LinkButton href="/" variant="ghost">View site</LinkButton>
        {draft && <Button variant="ghost" onClick={() => setDraft(null)}>Discard</Button>}
        <Button disabled={!draft || !c.title.trim() || !c.cta.trim()} onClick={() => { update(() => ({ content: c })); setDraft(null); toast.success("Landing page updated"); }}>Publish</Button>
      </PageHead>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel title="Hero">
          <div className="mt-5 space-y-5">
            {fields.map(([k, label]) => (
              <label key={k} className="block text-sm"><span className="mb-2 block text-muted">{label}</span><input className="field" value={c[k]} onChange={(e) => set({ [k]: e.target.value })} /></label>
            ))}
            <label className="block text-sm"><span className="mb-2 block text-muted">Intro text</span><textarea rows={4} className="field" value={c.subtitle} onChange={(e) => set({ subtitle: e.target.value })} /></label>
          </div>
        </Panel>
        <Panel title="Preview">
          <div className="mt-5 rounded-lg bg-[#d5dfe6] p-7 text-[#0c1218]">
            <p className="text-4xl font-medium leading-[1.04] tracking-[-0.04em]">{c.title} {c.accent}</p>
            <p className="mt-4 text-sm leading-relaxed opacity-75">{c.subtitle}</p>
            <span className="mt-6 inline-flex h-11 items-center rounded-lg bg-[#0c1218] px-5 text-sm font-medium text-[#d5dfe6]">{c.cta}</span>
          </div>
        </Panel>
        <Panel title="Questions and answers" className="xl:col-span-2">
          <div className="mt-5 space-y-4">
            {c.faq.map((f, i) => (
              <div key={i} className="grid gap-3 border-b border-line pb-4 md:grid-cols-[1fr_1.6fr_auto]">
                <input aria-label={`Question ${i + 1}`} className="field" value={f.q} onChange={(e) => set({ faq: c.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} />
                <textarea aria-label={`Answer ${i + 1}`} rows={2} className="field" value={f.a} onChange={(e) => set({ faq: c.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} />
                <button aria-label={`Delete question ${i + 1}`} onClick={() => set({ faq: c.faq.filter((_, j) => j !== i) })} className="grid h-12 w-10 place-items-center text-muted hover:text-danger"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <Button variant="outline" onClick={() => set({ faq: [...c.faq, { q: "New question", a: "" }] })}><span className="flex items-center gap-2"><Plus className="h-4 w-4" /> Add question</span></Button>
          </div>
        </Panel>
      </div>
    </>
  );
}
