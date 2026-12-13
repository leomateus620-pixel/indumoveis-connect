import { createContext, useContext } from "react";
import type { CommercialLot } from "@/lib/commercial";

export type SaleModeContextValue = {
  canUse: boolean;
  active: boolean;
  selectedIds: ReadonlySet<string>;
  toggleMode(): void;
  startWithLot?(lot: CommercialLot): void;
  toggleLot(lot: CommercialLot): boolean;
  resumeSale(dealId: string, intent?: "attachment"): void;
};

export const SaleModeContext = createContext<SaleModeContextValue | null>(null);

export function useCommercialSaleMode() {
  return useContext(SaleModeContext);
}
