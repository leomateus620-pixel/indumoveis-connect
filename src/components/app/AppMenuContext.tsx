import { createContext, useContext } from "react";

/** Uses the workspace's existing drawer; pages never own a second Sheet. */
export const AppMenuContext = createContext<(() => void) | null>(null);

export function useOpenAppMenu() {
  return useContext(AppMenuContext);
}
