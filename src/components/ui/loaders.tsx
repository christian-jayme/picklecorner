"use client";

import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/** A court plan that draws itself, line by line. */
export function CourtLoader({ label }: { label?: string }) {
  const lines = ["M1 1H89V41H1Z", "M31 1V41", "M59 1V41", "M1 21H31", "M59 21H89"];
  return (
    <div className="flex flex-col items-center gap-5" role="status">
      <svg viewBox="0 0 90 42" className="w-28" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
        {lines.map((d, i) => (
          <motion.path key={d} d={d} initial={{ pathLength: 0 }} animate={{ pathLength: [0, 1, 1, 0] }} transition={{ duration: 2.4, times: [0, 0.4, 0.75, 1], delay: i * 0.12, repeat: Infinity, ease: "easeInOut" }} />
        ))}
        <path d="M45 -1V43" stroke="var(--color-ball)" strokeWidth="1.6" />
      </svg>
      <span className={cn("text-[15px] text-muted", !label && "sr-only")}>{label ?? "Loading"}</span>
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn("h-4 w-4 animate-spin", className)} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-md", className)} />;
}
