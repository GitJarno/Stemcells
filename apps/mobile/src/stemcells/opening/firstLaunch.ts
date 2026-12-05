/**
 * Whether the home's first screen waits on the network: only while no saved machine has any Cells
 * kept or sent yet and one is still connecting, a first launch. With any kept, the home shows them
 * and the live list comes in place.
 */
export function firstLaunchWaits(catalog: {
  readonly hasConnectingEnvironment: boolean;
  readonly hasLoadedShellSnapshot: boolean;
}): boolean {
  return catalog.hasConnectingEnvironment && !catalog.hasLoadedShellSnapshot;
}
