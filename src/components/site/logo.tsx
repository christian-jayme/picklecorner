import { useId } from "react";
import { cn } from "@/lib/utils";
import { LOGO, MARK } from "./logo-paths";

/** The cube is white on dark pages and navy on light ones. The landing page moves between them as it scrolls. */
const shade = (night: string, day: string) => ({ stopColor: `color-mix(in srgb, ${night} var(--page-night, 100%), ${day})` });

/** The PickleCorner logo. PICKLE follows the text colour. */
export function Logo({ layout = "wide", className }: { layout?: keyof typeof LOGO; className?: string }) {
  const id = useId();
  const { box, cube, words, light, blue } = LOGO[layout];
  const url = (name: string) => `url(#${id}${name})`;
  return (
    <svg viewBox={box} className={cn("w-auto shrink-0", layout === "wide" ? "h-11" : "h-44", className)} role="img" aria-label="PickleCorner">
      <defs>
        {Object.entries(MARK.shades).map(([name, { night, day }]) => (
          <linearGradient key={name} id={id + name} gradientUnits="userSpaceOnUse" x1="110" y1="10" x2="280" y2="190">
            <stop style={shade(night[0], day[0])} />
            <stop offset="1" style={shade(night[1], day[1])} />
          </linearGradient>
        ))}
        <linearGradient id={id + "blue"} x1="0" y1="0" x2="1" y2="0.4">
          <stop stopColor="#2aa4ff" />
          <stop offset="1" stopColor="#0a6bff" />
        </linearGradient>
        {/* Keeps a clear gap between the cube and the wave and ball in front of it */}
        <mask id={id + "gap"} maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="270">
          <path fill="#fff" d="M0 0h400v270H0z" />
          <path d={MARK.gap} stroke="#000" strokeWidth="13" />
          <circle cx="337" cy="156" r="44" />
        </mask>
      </defs>
      <g transform={cube}>
        <g mask={url("gap")}>
          {MARK.faces.map(({ side, d }) => <path key={side} d={d} fill={url(side)} stroke={url(side)} strokeWidth="0.6" />)}
        </g>
        <path d={MARK.waves} fill={url("blue")} />
        <path d={MARK.ball} fill={url("blue")} fillRule="evenodd" />
      </g>
      <g transform={words} fillRule="evenodd">
        <path d={light} fill="currentColor" />
        <path d={blue} fill={url("blue")} />
      </g>
    </svg>
  );
}
