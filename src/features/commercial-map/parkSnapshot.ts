import raw from "./parkSnapshot.generated.json?raw";
import type { deriveParkDetails } from "./parkDetails";
import type { derivePavement } from "./pavement";
import type { deriveUrbanPavement } from "./urbanPavement";
import type { getRegisteredParkWoodland } from "./parkPlanting";
import type { selectParkLotTrees } from "./parkLotPlanting";

type Snapshot = {
  format: number;
  sha256: string;
  base: ReturnType<typeof derivePavement>;
  details: ReturnType<typeof deriveParkDetails>;
  woodland: ReturnType<typeof getRegisteredParkWoodland>;
  urban: ReturnType<typeof deriveUrbanPavement>;
  lotTrees: ReturnType<typeof selectParkLotTrees>;
};

// Bundled with the lazy renderer. No API state, HTTP race or persistent user cache.
// The generation test checks the complete payload against the source functions.
export function readParkSnapshot(text: string): Snapshot | undefined {
  try {
    const park: Snapshot = JSON.parse(text);
    if (
      park.format === 1 &&
      park.sha256?.length === 64 &&
      park.base?.walkCells?.length &&
      park.details?.concrete?.length &&
      park.urban?.asphalt?.length &&
      park.woodland?.length &&
      park.lotTrees?.length
    )
      return park;
  } catch {
    /* Fall through to the source generators. */
  }
  return undefined;
}
export const parkSnapshot = readParkSnapshot(raw);
