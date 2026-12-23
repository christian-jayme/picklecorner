"use client";

import { createContext, use, type ReactNode } from "react";
import type { Catalogue } from "./catalogue";
import { useStore } from "./store";

const CatalogueContext = createContext<Catalogue | null>(null);

export function CatalogueProvider({ value, children }: { value: Catalogue | null; children: ReactNode }) {
  return <CatalogueContext value={value}>{children}</CatalogueContext>;
}

/** Prices and offers: the saved ones, or this browser's own in the demo. */
export function useCatalogue(): Catalogue {
  const saved = use(CatalogueContext);
  const demo = useStore();
  return saved ?? demo;
}
