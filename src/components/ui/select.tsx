"use client";

import { Check, ChevronDown } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

type Value = string | number | null;

interface Props<V extends Value> {
  value: V;
  options: readonly { value: V; label: string }[];
  onChange: (value: V) => void;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
}

const GAP = 6;
const EDGE = 8;
const MAX_HEIGHT = 288;

/** Dropdown that replaces the browser's own. Focus stays on the button while the list is open. */
export function Select<V extends Value>({ value, options, onChange, className, disabled, "aria-label": label }: Props<V>) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = options.findIndex((o) => o.value === value);

  useLayoutEffect(() => {
    const trigger = button.current;
    const menu = list.current;
    if (!open || !trigger || !menu) return;
    const place = () => {
      const r = trigger.getBoundingClientRect();
      const below = window.innerHeight - r.bottom - GAP - EDGE;
      const above = r.top - GAP - EDGE;
      const wanted = Math.min(menu.scrollHeight + 2, MAX_HEIGHT);
      const up = below < wanted && above > below;
      menu.style.minWidth = `${r.width}px`;
      menu.style.maxHeight = `${Math.min(MAX_HEIGHT, up ? above : below)}px`;
      menu.style.left = `${Math.max(EDGE, Math.min(r.left, window.innerWidth - menu.offsetWidth - EDGE))}px`;
      menu.style.top = up ? "auto" : `${r.bottom + GAP}px`;
      menu.style.bottom = up ? `${window.innerHeight - r.top + GAP}px` : "auto";
      menu.style.transformOrigin = up ? "bottom" : "top";
    };
    // The top layer keeps the list clear of panels that clip or move their contents
    menu.showPopover();
    place();
    menu.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "center" });
    const onScroll = (e: Event) => e.target !== menu && place();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  const show = () => {
    setActive(Math.max(0, selected));
    setOpen(true);
    button.current?.focus(); // Safari doesn't focus a clicked button
  };
  const pick = (i: number) => {
    setOpen(false);
    if (options[i] && options[i].value !== value) onChange(options[i].value);
  };
  const move = (i: number) => {
    const next = Math.max(0, Math.min(options.length - 1, i));
    setActive(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    const moves: Record<string, number> = { ArrowDown: active + 1, ArrowUp: active - 1, PageDown: active + 6, PageUp: active - 6, Home: 0, End: options.length - 1 };
    const typing = e.key.length === 1 && (e.key !== " " || (typed.current.text && e.timeStamp - typed.current.at < 600));
    if (e.key in moves) move(moves[e.key]);
    else if (e.key === "Escape") {
      e.stopPropagation();
      setOpen(false);
    } else if (typing) {
      const t = typed.current;
      t.text = (e.timeStamp - t.at < 600 ? t.text : "") + e.key.toLowerCase();
      t.at = e.timeStamp;
      const hit = options.findIndex((o) => o.label.toLowerCase().startsWith(t.text));
      if (hit >= 0) move(hit);
    } else if (e.key === "Enter" || e.key === " ") pick(active);
    else return; // Tab leaves the field, which closes the list
    e.preventDefault();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        onKeyUp={(e) => e.key === " " && e.preventDefault()} // Firefox would click again
        onBlur={() => setOpen(false)}
        className={cn("field flex cursor-pointer items-center justify-between gap-3 text-left hover:bg-surface-2 disabled:cursor-default disabled:opacity-50", open && "!border-ball !bg-surface-2", className)}
      >
        <span className="truncate">{options[selected]?.label}</span>
        <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 text-muted transition-transform duration-200", open && "rotate-180 text-ball")} />
      </button>
      {open && (
        <div
          ref={list}
          id={id}
          role="listbox"
          aria-label={label ?? "Options"}
          popover="manual"
          onMouseDown={(e) => e.preventDefault()} // keep focus on the button
          onClick={(e) => e.preventDefault()} // a surrounding <label> would reopen the list
          className="select-menu"
        >
          {options.map((o, i) => (
            <div
              key={String(o.value)}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === selected}
              onPointerMove={() => i !== active && setActive(i)}
              onClick={() => pick(i)}
              className={cn("flex min-h-10 cursor-pointer items-center justify-between gap-4 whitespace-nowrap rounded-md px-3 pointer-coarse:min-h-11", i === active && "bg-white/8", i === selected ? "text-ball" : "text-cream")}
            >
              {o.label}
              {i === selected && <Check aria-hidden className="h-4 w-4 shrink-0" />}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
