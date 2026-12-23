import type { ReactNode } from "react";
import { getCatalogue } from "@/lib/catalogue";
import { CatalogueProvider } from "@/lib/use-catalogue";

/** Gives everything inside it the saved prices. Public pages leave out switched-off ones. */
export async function WithCatalogue({ all = false, children }: { all?: boolean; children: ReactNode }) {
  const c = await getCatalogue();
  const value = c && !all ? { ...c, rates: c.rates.filter((r) => r.active), promotions: c.promotions.filter((p) => p.active) } : c;
  return <CatalogueProvider value={value}>{children}</CatalogueProvider>;
}
