/**
 * Disk words every surface says the same: the size format, and the cleanup Cell's ask, which
 * the web and the phone put in a new Cell on any machine. One copy, so a Cell started from the
 * phone is asked what one from the desktop is; its measurement comes from the machine it runs
 * on (`stemcells_disk_report`), not the client that opened it.
 */

/** "107 GB", "940 MB", "1.2 TB": decimal units, as Finder counts. */
export function diskBytes(bytes: number): string {
  const value = Math.max(0, bytes);
  const format = (scaled: number, unit: string) => {
    const text = scaled.toFixed(scaled < 10 ? 1 : 0);
    return `${text.endsWith(".0") ? text.slice(0, -2) : text} ${unit}`;
  };
  // Where a figure would round to "1000 GB", it's already "1 TB".
  if (value >= 999.5e9) return format(value / 1e12, "TB");
  if (value >= 999.5e6) return format(value / 1e9, "GB");
  if (value >= 999.5e3) return format(value / 1e6, "MB");
  if (value >= 999.5) return format(value / 1e3, "KB");
  return `${Math.trunc(value)} bytes`;
}

/** What a cleanup Cell does, as a person reads it before starting one. */
export const CLEANUP_PROMISE =
  "A Cell lists what can go as Low, Medium and High risk, and removes only what you name: “delete L1, L3 and M5”.";

/**
 * The cleanup Cell's first message: start from the machine's own
 * measurement, look further read-only; one list in three tiers whose IDs
 * (L1, M2, H1) the person answers with; remove only the IDs they name. High
 * is theirs to weigh, so it is listed, never chosen.
 */
export const CLEANUP_ASK = `Free space on the machine you run on: find what can go, show me in three tiers, and remove only what I name.

First call the stemcells_disk_report tool: it returns what Stemcells measured on this machine (including per-folder caches, temporary folders, Xcode build data, simulator runtimes, local snapshots, and whether each worktree belongs to an active, asleep, or orphaned Cell), with how to read it. If it says it is still measuring, call it again. If you don't have the tool, measure yourself. Either way, look only read-only (df, du, git status, git log, lsof; no deletions, no moves), and note the free space now with df. Where to look:
- Build output and dependency folders (.build, DerivedData, node_modules, target, dist, .next and the like) in checkouts nobody is working in.
- Git worktrees whose branch is merged or fully pushed (prioritize orphaned and asleep Cells' worktrees; never touch an active Cell's worktree).
- Caches: ~/Library/Caches on a Mac, ~/.cache on Linux, package and toolchain caches (npm, pnpm, pip, uv, Homebrew, Cargo, Gradle, Playwright's browsers), Xcode archives, device support, simulators and runtimes nothing uses, toolchain versions nothing uses.
- Temporary files in $TMPDIR and /tmp, old logs and crash reports, the Trash.
- Apps I don't seem to use, and the largest folders in Documents, Desktop, Downloads, Music, Movies, Pictures and ~/Library/Application Support: their names and sizes only, never a file's contents. Never read Mail, Messages, a Photos library, iCloud Drive, ~/Library/Containers or other volumes.
- Local snapshots (tmutil listlocalsnapshots /) and purgeable space hold space macOS frees by itself: say so if they're large, don't list them.

Then one list in three tiers, largest first within each, every item with an ID I can answer with: L1, L2 … for Low, M1 … for Medium, H1 … for High. Each line: what it is and where, its size (measured, or say it's an estimate), and how it comes back.
- Low: nothing of mine is lost. It comes back by itself or with one command: caches, logs, build output, dependency folders.
- Medium: nothing personal, but it comes back only with time, a download or a rebuild, or not at all by my choice: merged/orphaned worktrees, simulators, simulator runtimes, Xcode archives, apps, installers in Downloads, the Trash.
- High: mine, or possibly the only copy: documents, media, backups, apps' data and databases, everything else in Downloads. List it so I can decide, and say if you know of another copy.
Simulators, Xcode build data, and Xcode archives can move to another drive instead: call stemcells_disk_moves, and when it names a drive with room, say so on that item ("or move M2 to <drive>").
Open with each tier's total, counting shared space once. End with "Not touched" and why: the system, keychains and credentials, settings, the state of Stemcells and of T3 (~/.stemcells, ~/.t3), checkouts with uncommitted or unpushed work (someone may be working in them), anything a running process uses, and anything you couldn't check.

Delete nothing until I reply with IDs ("delete L1, L3 and M5", or "all L"). Then remove exactly those. If I say "move M2", move it with stemcells_disk_move instead and read stemcells_disk_moves until it ends. Right before removing each, check it again: still there, unchanged, nothing using it, and for a checkout no uncommitted or unpushed work; skip any that changed and say why. Use the owner's command where there is one (git worktree remove without --force, pnpm store prune, xcrun simctl delete, xcrun simctl runtime delete, brew cleanup), otherwise rm -rf on one full path: never a wildcard, never sudo (give me the command to run myself instead). End with the space that came back, from df before and after: sizes overstate what deleting an APFS clone or a hard-linked copy returns.`;

/** Focused cleanup ask when starting from one finding category on Settings › Disk. */
export function focusedCleanupAsk(title: string): string {
  return `Focus first on freeing space from ${title} on this machine. Start by calling stemcells_disk_report (and stemcells_disk_moves if it can move to another drive), inspect only ${title} read-only, list concrete items with L/M/H IDs and exact sizes, and wait for me to name which IDs to remove or move before changing anything. Use the owner's command where there is one (git worktree remove without --force, xcrun simctl runtime delete, pnpm store prune, brew cleanup), re-check each item right before removing, and end with df before and after.`;
}

/** Local snapshots note when macOS APFS snapshots may hold deleted blocks. */
export const DISK_SNAPSHOTS = {
  note: (count: number) =>
    count === 1
      ? "1 macOS local snapshot may hold recently deleted space until macOS reclaims it."
      : `${count} macOS local snapshots may hold recently deleted space until macOS reclaims it.`,
} as const;

/** What a drive's headline says, by how much room it has left (`diskPressure`, and `FULL_BELOW`). */
export const DISK_STATUS = {
  calm: "Room to fly",
  soon: "Getting tight",
  now: "Almost full",
  full: "Full",
} as const;

/** A drive besides the startup one: Stemcells knows how full it is, and reads it only when asked. */
export const DRIVE_INSIDE = {
  closedTitle: "Stemcells hasn't looked inside",
  closedNote:
    "It only knows how full this drive is. Look inside lists its folders by size, two levels down. No file is opened, and macOS may ask first.",
  open: "Look inside",
  close: "Stop looking inside",
  failed: "Couldn't change that for this drive",
  deniedTitle: "macOS kept Stemcells out",
  denied: (machine: string) =>
    `Allow Stemcells to read removable volumes on ${machine}, in System Settings › Privacy & Security › Files and Folders, then look again.`,
  again: "Look again",
  footnote:
    "Folder names and sizes only, two levels down. No file is opened, and no Cell is told what's here.",
} as const;

/** How little free space warns: the phone's disk card and Settings › Disk choose it. */
export const DISK_WARN = {
  title: "Warn me under",
  note: "Under this much free space the disk turns amber, and red under half of it. The phone shows it on its home.",
  menuTitle: "Warn me when free space is under",
  label: "When to warn about free space",
  failed: "Couldn't change when to warn",
} as const;

/** Auto-preparing a read-only cleanup Cell when free space crosses under the warn threshold. */
export const DISK_AUTO_PREPARE = {
  title: "Prepare cleanup automatically",
  note: "Starts a read-only cleanup Cell in the background when free space drops under your threshold.",
  menuTitle: "Prepare cleanup automatically",
  menuSubtitle: "Starts a cleanup Cell below threshold",
  failed: "Couldn't change automatic cleanup",
} as const;

/** The phone's disk notice, swiped away until the disk has news (`stemcells/disk/notice.ts`). */
export const DISK_NOTICE = {
  hide: "Dismiss",
  hideLabel: "Dismiss the disk notice",
  hidden: "Disk notice hidden",
  until: "Hidden from the phone's home until free space halves or the disk fills",
  show: "Show the disk notice",
  showAgain: "Show again",
  hideFailed: "Couldn't dismiss the disk notice",
  showFailed: "Couldn't show the disk notice",
} as const;

/** A Cell's stopped turn while its machine's disk is full, and once there's room again. */
export const DISK_FULL = {
  title: "The disk is full",
  note: "Cells stop when there's no room left to write. Free some space, then send again.",
  action: "Free space",
  freedTitle: "The disk was full",
  freedNote: "There's room again. Send again to carry on.",
} as const;

/** A folder the Mac rebuilds, kept on another drive (`apps/server/src/stemcells/disk/StemcellsMoves.ts`). */
export const DISK_MOVE = {
  section: "On other drives",
  moveTo: (drive: string) => `Move to ${drive}`,
  moveToMenu: "Move to…",
  moveNote:
    "Moves it whole and leaves a link here, so Xcode and every Cell find it where they always did. New ones are made there too.",
  on: (drive: string) => `On ${drive}`,
  onNote: "Xcode and every Cell find it through a link here.",
  away: (drive: string) =>
    `${drive} isn't connected. Plug it in to use what's there, or start fresh here.`,
  back: "Move back",
  fresh: "Start fresh here",
  freshConfirm: (title: string, drive: string) =>
    `${title} on ${drive} stay there. This Mac starts again with an empty folder, which Xcode fills as needed.`,
  moving: (title: string, drive: string) => `Moving ${title} to ${drive}`,
  movingBack: (title: string, drive: string) => `Moving ${title} back from ${drive}`,
  copied: (done: string, total: string) => `${done} of ${total} copied`,
  measuring: "Measuring it",
  checking: "Checking the copy",
  switching: "Switching over",
  permission:
    "Waiting for macOS: if it asks whether the simulator may use the drive, allow it on the Mac's screen.",
  finishing: "Clearing the old copy",
  moved: (title: string, drive: string) => `${title} moved to ${drive}`,
  movedBack: (title: string) => `${title}: back on this Mac`,
  failed: (title: string) => `${title} didn't move`,
  unreachable: "Couldn't reach the machine",
  couldNot: "Couldn't move it",
} as const;

/** Keeping new worktrees on an external drive (`apps/server/src/stemcells/disk/StemcellsWorktreeDrive.ts`). */
export const DISK_WORKTREES = {
  section: "Worktree drive",
  title: "New worktrees",
  thisMac: "This Mac",
  onDrive: (drive: string) => `On ${drive}`,
  pickDrive: (drive: string) => `New worktrees on ${drive}`,
  pickDriveMenu: "New worktrees on…",
  backToMac: "Use this Mac",
  onMacNote:
    "New worktrees are created on this Mac. Choose a connected APFS drive to keep them off the startup disk.",
  onDriveNote: (drive: string) =>
    `New worktrees are created on ${drive} with a co-located checkout cache and pnpm store. Existing worktrees stay where they are.`,
  disconnectedNote: (drive: string) =>
    `${drive} isn't connected. New worktrees use this Mac until you plug it in; existing worktrees on it wait for the drive.`,
  customNote: (path: string) => `New worktrees are created in ${path}.`,
  customDisconnectedNote:
    "The external worktree drive isn't connected. New worktrees use this Mac until you plug it in.",
  slowLinkNote:
    "Connected at USB 2.0 speed (480 Mb/s). Use a 10 Gbps USB-C or Thunderbolt data cable for fast builds and installs.",
  spaceInPathNote:
    "This drive's name has a space in it, which some build tools mishandle. Renaming it without spaces avoids path issues.",
  switched: (drive: string) => `New worktrees will go on ${drive}`,
  switchedBack: "New worktrees will go on this Mac",
  failed: "Couldn't change where new worktrees go",
  unreachable: "Couldn't reach the machine",
} as const;

/** Offloading chat attachments to an external drive (`apps/server/src/stemcells/disk/StemcellsAttachmentOffload.ts`). */
export const DISK_ATTACHMENTS = {
  section: "Attachments",
  title: "Chat attachments",
  offloadTo: (drive: string) => `Offload to ${drive}`,
  offloadMore: (drive: string) => `Offload new to ${drive}`,
  offloadMenu: "Offload to…",
  bringBack: "Bring back",
  bringBackConfirm: (drive: string) =>
    `Copies offloaded attachments from ${drive} back to this Mac, then removes the copies on ${drive}.`,
  localNote: (files: number, size: string) =>
    `${size} across ${files === 1 ? "1 file" : `${files.toLocaleString("en-US")} files`} on this Mac. Offloading copies them to an external drive, verifies each file, and keeps new uploads working locally even when unplugged.`,
  offloadedNote: (drive: string, offloadedSize: string, localSize: string | null) =>
    localSize === null
      ? `${offloadedSize} kept on ${drive}. Attachments open automatically while ${drive} is connected; new uploads stay on this Mac.`
      : `${offloadedSize} kept on ${drive}, ${localSize} newer on this Mac. Offload again anytime to move newer files too.`,
  disconnectedNote: (drive: string, localSize: string | null) =>
    localSize === null
      ? `${drive} isn't connected. New uploads save on this Mac; plug ${drive} in to open offloaded attachments or bring them back.`
      : `${drive} isn't connected (${localSize} newer on this Mac). Plug ${drive} in to open offloaded attachments or move newer ones.`,
  offloading: (drive: string) => `Offloading attachments to ${drive}`,
  bringingBack: (drive: string) => `Bringing attachments back from ${drive}`,
  progress: (doneSize: string, totalSize: string, doneFiles: number, totalFiles: number) =>
    `${doneSize} of ${totalSize} (${doneFiles.toLocaleString("en-US")} of ${totalFiles.toLocaleString("en-US")} files)`,
  measuring: "Measuring attachments",
  finishing: "Finishing up",
  offloadedDone: (drive: string, size: string) => `Offloaded ${size} of attachments to ${drive}`,
  broughtBackDone: (size: string) => `Brought ${size} of attachments back to this Mac`,
  failed: "Couldn't transfer attachments",
  unreachable: "Couldn't reach the machine",
} as const;
