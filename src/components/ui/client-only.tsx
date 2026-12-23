"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { CourtLoader } from "./loaders";

const noop = () => () => {};

/** Renders children only in the browser, so "today" always means the visitor's today. */
export function ClientOnly({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  if (!mounted)
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <CourtLoader label="Warming up" />
      </div>
    );
  return children;
}
