// Usage › Devices' rules and words, as the Mac reads them: each device's tone, the headline, each
// day's shares and every word the view shows. Imported here and nowhere else, so
// `cell/hermes.test.ts` reads them for calls the phone lacks.

export type { DevicesSummary, DeviceTotal } from "../../../../../stemcells/devices/devices.ts";
export {
  columnsOf,
  type DayColumn,
  type DeviceTone,
  headlineOf,
  tonesOf,
} from "../../../../../stemcells/devices/view.ts";
export {
  CHART_LABEL,
  COULD_NOT_READ,
  DEVICES_TAB,
  deviceCount,
  footnote,
  NOTHING_SENT,
  percentOf,
  sentLine,
} from "../../../../../stemcells/words/devices.ts";
