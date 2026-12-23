"use client";

import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { rateClash } from "@/lib/pricing";
import { saveRates } from "@/app/admin/pricing/actions";
import { update } from "@/lib/store";
import { useCatalogue } from "@/lib/use-catalogue";
import { cn, dayLabel, minutesToLabel } from "@/lib/utils";
import { COURTS, getCourt, STANDARD_RATE_ID, VENUE, type RateRule } from "@/lib/venue";
import { PageHead, Panel, Toggle, useSave, useStaff } from "./shell";

/** Price stays text while editing, so the field can be emptied and retyped. */
type Draft = Omit<RateRule, "pricePerHour"> & { price: string };

const toDraft = ({ pricePerHour, ...r }: RateRule): Draft => ({ ...r, price: String(pricePerHour) });
const toRule = ({ price, ...r }: Draft): RateRule => ({ ...r, label: r.label.trim(), pricePerHour: Number(price), priority: r.id === STANDARD_RATE_ID ? 0 : r.courtId ? 2 : 1 });
const isOn = (r: { active?: boolean }) => r.active !== false;

const DAYS = [["Mon", 1], ["Tue", 2], ["Wed", 3], ["Thu", 4], ["Fri", 5], ["Sat", 6], ["Sun", 0]] as const;
const { open, close } = VENUE.hours;
const TIMES = Array.from({ length: (close - open) / 60 + 1 }, (_, i) => open + i * 60);
const TIME_OPTIONS = TIMES.map((value) => ({ value, label: minutesToLabel(value) }));
const COURT_OPTIONS = [{ value: null, label: "All courts" }, ...COURTS.map((c) => ({ value: c.id, label: `${c.name} only` }))];

/** What's wrong with a category, if anything. Switched-off ones only need a name. */
function problem(r: Draft, all: Draft[]): string | undefined {
  if (!r.label.trim()) return "Give this category a name.";
  if (!isOn(r)) return;
  if (!(Number(r.price) > 0)) return "Enter a price above ₱0.";
  if (r.id === STANDARD_RATE_ID) return;
  if (!r.weekdays.length) return "Pick at least one day.";
  if (r.endMinute <= r.startMinute) return "The end time has to be after the start time.";
  for (const other of all) {
    const clash = rateClash(r, other);
    if (clash) return `Overlaps ${other.label.trim() || "another category"} (${dayLabel(clash.weekdays)}, ${minutesToLabel(clash.startMinute)} – ${minutesToLabel(clash.endMinute)}). Change the days or hours, or switch one off.`;
  }
}

/** Hours a week that no category covers on ordinary courts. */
function uncovered(rows: Draft[]) {
  const live = rows.filter((r) => isOn(r) && !r.courtId && r.id !== STANDARD_RATE_ID);
  return DAYS.flatMap(([, d]) => TIMES.slice(0, -1).filter((m) => !live.some((r) => r.weekdays.includes(d) && m >= r.startMinute && m < r.endMinute))).length;
}

export function PricingEditor() {
  const { rates } = useCatalogue();
  const { demo } = useStaff();
  const [saving, save] = useSave();
  const [draft, setDraft] = useState<Draft[] | null>(null);
  const [opened, setOpened] = useState<string>();
  const all = draft ?? rates.map(toDraft);
  const rows = all.filter((r) => r.id !== STANDARD_RATE_ID);
  const standard = all.find((r) => r.id === STANDARD_RATE_ID)!;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(rates.map(toDraft));
  const problems = new Map(all.map((r) => [r.id, problem(r, all)]));
  const blocked = [...problems.values()].some(Boolean);
  const gap = uncovered(all);

  const patch = (id: string, p: Partial<Draft>) => setDraft(all.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const add = () => {
    const id = crypto.randomUUID();
    setDraft([...rows, { id, label: "", weekdays: [1, 2, 3, 4, 5], startMinute: open, endMinute: open + 60, price: "", priority: 1, active: true }, standard]);
    setOpened(id);
  };

  return (
    <>
      <PageHead title="Pricing">
        {dirty && !saving && <Button variant="ghost" onClick={() => { setDraft(null); setOpened(undefined); }}>Discard</Button>}
        <Button
          disabled={!dirty || blocked || saving}
          onClick={() => {
            const next = all.map(toRule);
            save(async () => (demo ? (update(() => ({ rates: next })), {}) : saveRates(next)), "New rates are live on the booking page", () => {
              setDraft(null);
              setOpened(undefined);
            });
          }}
        >
          {saving ? "Publishing…" : "Publish rates"}
        </Button>
      </PageHead>
      <Panel title="Rate categories" note="Price per court, per hour. Changes go live when you publish. Bookings already made keep the price they were sold at.">
        <ul className="mt-5 divide-y divide-line">
          {rows.map((r) => {
            const name = r.label.trim() || "New category";
            const show = opened === r.id;
            const issue = problems.get(r.id);
            return (
              <li key={r.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                  <button aria-expanded={show} aria-label={`Edit ${name}`} onClick={() => setOpened(show ? undefined : r.id)} className="group flex min-w-0 flex-1 basis-56 items-center gap-3 text-left">
                    <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted transition-transform duration-300 group-hover:text-cream", show && "rotate-180")} />
                    <span className={cn("min-w-0 transition-opacity", !isOn(r) && "opacity-50")}>
                      <span className="break-words">{name}</span>
                      <span className="block text-sm text-muted">
                        {r.weekdays.length ? dayLabel(r.weekdays) : "No days"}, {minutesToLabel(r.startMinute)} – {minutesToLabel(r.endMinute)}{r.courtId ? ` · ${getCourt(r.courtId)?.name} only` : ""}
                      </span>
                    </span>
                  </button>
                  <span className="flex items-center gap-4">
                    <Price row={r} name={name} onChange={(price) => patch(r.id, { price })} />
                    <Toggle on={isOn(r)} label={`${name} active`} onChange={(active) => patch(r.id, { active })} />
                  </span>
                </div>
                {issue && <p role="alert" className="mt-2 pl-7 text-sm text-danger">{issue}</p>}
                <AnimatePresence initial={false}>
                  {show && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden">
                      <Details row={r} onChange={(p) => patch(r.id, p)} onDelete={() => {
                        if (!window.confirm(`Delete ${name}? Its hours will use the standard rate. To keep it for later, switch it off instead.`)) return;
                        setDraft(all.filter((x) => x.id !== r.id));
                      }} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
        <Button variant="outline" className="mt-4" onClick={add}><Plus className="h-4 w-4" /> Add category</Button>
      </Panel>

      <Panel className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span className="min-w-0 flex-1 basis-56">
            Standard rate
            <span className="block text-sm text-muted">
              Used for any hour without an active category. {gap ? `Right now that's ${gap} ${gap === 1 ? "hour" : "hours"} a week.` : "Right now every hour is covered."}
            </span>
          </span>
          <Price row={standard} name="Standard rate" onChange={(price) => patch(standard.id, { price })} />
        </div>
        {problems.get(standard.id) && <p role="alert" className="mt-2 text-sm text-danger">{problems.get(standard.id)}</p>}
      </Panel>
    </>
  );
}

function Price({ row, name, onChange }: { row: Draft; name: string; onChange: (v: string) => void }) {
  return (
    <span className="flex items-center gap-2">
      ₱
      <input type="number" min={1} step={1} inputMode="numeric" aria-label={`${name} price per hour`} value={row.price} onChange={(e) => onChange(e.target.value)} className={cn("field !w-28 text-right tabular-nums", !isOn(row) && "opacity-50")} />
    </span>
  );
}

function Details({ row, onChange, onDelete }: { row: Draft; onChange: (p: Partial<Draft>) => void; onDelete: () => void }) {
  return (
    <div className="grid gap-5 pb-2 pl-7 pr-1 pt-5 text-sm sm:grid-cols-2 xl:grid-cols-4">
      <label className="block">
        <span className="mb-2 block text-muted">Name</span>
        <input className="field" maxLength={40} placeholder="For example, Lunch special" value={row.label} onChange={(e) => onChange({ label: e.target.value })} />
      </label>
      <label className="block">
        <span className="mb-2 block text-muted">From</span>
        <Select value={row.startMinute} onChange={(startMinute) => onChange({ startMinute })} options={TIME_OPTIONS.slice(0, -1)} />
      </label>
      <label className="block">
        <span className="mb-2 block text-muted">Until</span>
        <Select value={row.endMinute} onChange={(endMinute) => onChange({ endMinute })} options={TIME_OPTIONS.slice(1)} />
      </label>
      <label className="block">
        <span className="mb-2 block text-muted">Courts</span>
        <Select value={row.courtId ?? null} onChange={(courtId) => onChange({ courtId })} options={COURT_OPTIONS} />
      </label>
      <fieldset className="sm:col-span-2 xl:col-span-3">
        <legend className="mb-2 text-muted">Days</legend>
        <div className="flex flex-wrap gap-2">
          {DAYS.map(([day, d]) => {
            const on = row.weekdays.includes(d);
            return (
              <button key={day} type="button" aria-pressed={on} onClick={() => onChange({ weekdays: on ? row.weekdays.filter((x) => x !== d) : [...row.weekdays, d].sort() })} className={cn("h-10 min-w-12 rounded-lg px-3 transition-colors", on ? "bg-ball text-ink" : "text-muted hairline hover:text-cream")}>
                {day}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="flex items-end xl:justify-end">
        <Button variant="ghost" className="text-danger" onClick={onDelete}><Trash2 className="h-4 w-4" /> Delete category</Button>
      </div>
      {row.courtId && <p className="text-muted sm:col-span-2 xl:col-span-4">A rate for one court replaces the all-courts rate during these hours.</p>}
    </div>
  );
}
