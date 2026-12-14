import { createContext } from "react";
import type { ParkPavilionSearch } from "@/features/pavilion-interior/connections";
export type ParkSearch = {
  status?: string;
  space?: string;
  deal?: string;
  pavilhao?: ParkPavilionSearch;
};
export const ParkSessionContext = createContext<{ userId?: string; returnSearch?: ParkSearch }>({});

declare module "@tanstack/react-router" {
  interface HistoryState {
    parkOrigin?: { userId: string; editionId: string; search: ParkSearch };
  }
}
