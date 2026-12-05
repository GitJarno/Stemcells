// Stemcells' look on the phone, as on the Mac (`look.ts`, the one place it's written), for the
// phone's own theme in dark: upstream's shared `packages/shared/src/mobileTheme.ts` hands its
// palette and its variables here (a seam). The light theme and the named themes stay T3's. The
// phone's theme generator runs this under Node, so every import names its file.
import { STEMCELLS_OVER_T3_DARK } from "./look.ts";

/**
 * The ink ladder, as shares of the foreground over the slate: a reply's words (upstream's chat
 * body on the web, `text-foreground/90`) and the interface's own words (`--sc-soft`).
 */
export const INK = { reply: 0.9, interface: 0.83 } as const;

/**
 * T3's dark palette with Stemcells' roles over it. The phone draws no frame round its slate:
 * its chrome is its sheets and pages, which T3 paints in the canvas, so they stay the slate.
 */
export function overT3Dark<Colors extends object>(colors: Colors): Colors {
  return { ...colors, ...STEMCELLS_OVER_T3_DARK, chrome: STEMCELLS_OVER_T3_DARK.canvas };
}

/**
 * The Mac's hairlines and inks: rules at full strength (T3's phone fades them to 70 % and 55 %,
 * which the slate swallows), a reply's words a step under its bold and headings, and the
 * interface's words a tier above the muted ones. Only the phone's own theme in dark.
 */
export function withStemcellsInk<Variables extends Readonly<Record<string, string>>>(
  ownDark: boolean,
  variables: Variables,
): Variables {
  if (!ownDark) return variables;
  const ink = variables["--color-foreground"] ?? "#ffffff";
  const slate = variables["--color-screen"] ?? STEMCELLS_OVER_T3_DARK.canvas;
  const border = variables["--color-border"] ?? STEMCELLS_OVER_T3_DARK.border;
  return {
    ...variables,
    "--color-border-subtle": border,
    "--color-separator": border,
    "--color-md-body": over(ink, INK.reply, slate),
    "--color-foreground-secondary": over(ink, INK.interface, slate),
  };
}

/** `ink` at `share` over `ground`, opaque: native text and the theme's contrast checks read hex. */
function over(ink: string, share: number, ground: string): string {
  const channel = (color: string, index: number) =>
    Number.parseInt(color.slice(1 + index * 2, 3 + index * 2), 16);
  const mixed = [0, 1, 2].map((index) =>
    Math.round(channel(ink, index) * share + channel(ground, index) * (1 - share)),
  );
  return `#${mixed.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}
