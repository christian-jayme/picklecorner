"use client";

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Spinner } from "./loaders";

type Variant = "ball" | "ghost" | "outline" | "ink" | "page";

const styles: Record<Variant, string> = {
  ball: "bg-ball text-ink hover:bg-[#55b5ff]",
  ghost: "text-cream hover:bg-white/5",
  outline: "border border-line-strong text-cream hover:bg-white/5",
  ink: "bg-ink text-cream hover:bg-surface-3",
  page: "bg-(--page-fg) text-(--page-bg) hover:opacity-85",
};
const base =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium tracking-[-0.01em] transition-[background-color,opacity,transform] duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40";
const sizes = { sm: "h-9 px-3.5 text-sm", md: "h-11 px-5 text-[15px]", lg: "h-12 px-6 text-base" };

interface Look {
  variant?: Variant;
  size?: keyof typeof sizes;
}

export function Button({ variant = "ball", size = "md", loading, className, children, disabled, ...props }: ComponentProps<"button"> & Look & { loading?: boolean }) {
  return (
    <button className={cn(base, styles[variant], sizes[size], className)} disabled={loading || disabled} {...props}>
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function LinkButton({ href, variant = "ball", size = "md", className, children }: Look & { href: string; className?: string; children: ReactNode }) {
  return <Link href={href} className={cn(base, styles[variant], sizes[size], className)}>{children}</Link>;
}
