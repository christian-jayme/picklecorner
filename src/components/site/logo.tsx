import { useId } from "react";
import { cn } from "@/lib/utils";
import { LOGO } from "./logo-paths";

/** The PickleCorner logo. The white part follows the text colour, so it stays readable on light backgrounds. */
export function Logo({ layout = "wide", className }: { layout?: keyof typeof LOGO; className?: string }) {
  const id = useId();
  const { box, light, blue } = LOGO[layout];
  return (
    <svg viewBox={box} className={cn("w-auto shrink-0", layout === "wide" ? "h-11" : "h-44", className)} fillRule="evenodd" role="img" aria-label="PickleCorner">
      <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#22a8ff" />
        <stop offset="1" stopColor="#0a6bff" />
      </linearGradient>
      <path d={light} fill="currentColor" />
      <path d={blue} fill={`url(#${id})`} />
    </svg>
  );
}
