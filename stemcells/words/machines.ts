/**
 * The Machines face and its list, and a chat's own ring: one copy for the Mac and the
 * phone.
 */

export const MACHINES = "Machines";
export const ALL_MACHINES = "All machines";
/** Under the phone's list, where a tick narrows the home. */
export const MACHINES_NARROW = "Tap a machine to see only its Cells.";
export const FREE_UP_SPACE = "Free up space";
export const PHONES = "Phones";

/** A machine the phone can't reach now, where no charge of its was heard to say instead. */
export const NOT_CONNECTED = "Not connected";
export const CONNECTING = "Connecting…";

/** What a drive has left, beside its bar: `amount` as `diskBytes` writes it. */
export const driveLeft = (amount: string): string => `${amount} left`;
/** A machine's one disk, where its server names no drives. */
export const MACHINE_DISK = "Disk";

/** VoiceOver on the Machines face: the home narrowed, the dot on its corner, and what a tap does. */
export const machinesPicked = (names: ReadonlyArray<string>): string =>
  `${MACHINES}: ${names.join(", ")}`;
export const DRIVE_LOW = "A drive is running low";
export const MACHINES_HINT = "Shows every machine, its battery and its drives";

/** A chat's ring opens on the Cell before the plans. */
export const THIS_CELL = "This Cell";
export const CONTEXT = "Context";
export const contextFull = (percent: number): string => `${percent}% full`;
export const CONTEXT_TIDIES = "Tidies itself when full";

/** The foot of the Mac's list: the way to every drive's own page. */
export const DISK_SETTINGS = "Settings › Disk";
