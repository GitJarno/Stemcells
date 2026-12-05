// Replaces the `expo-splash-screen` package for upstream's importer (`substitutes.cjs`). Upstream
// hides the launch screen once preferences and the cached Cells are read; the opening stands in
// for it with the same picture until the whole first screen is drawn (`opening/`), and hides the
// launch screen itself, so upstream's hide only says preferences and the cached Cells are read.
import { opening } from "../../opening/state";

export * from "expo-splash-screen";

const read = opening.hold("read");

export function hide(): void {
  opening.mark("read");
  read();
}

export async function hideAsync(): Promise<void> {
  hide();
}
