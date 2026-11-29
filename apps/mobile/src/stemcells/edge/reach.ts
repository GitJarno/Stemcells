// A row that scrolls sideways runs on to the edge that holds it, a card's, the composer's or the
// screen's: what passes the margin slides under that edge, never under a line in the padding no
// one can see. At rest its items sit where the padding put them, and a row that fits holds still.

/** A sideways scroll view's props that carry it `reach` past its box, its content left in place. */
export function reaching(reach: number) {
  return {
    alwaysBounceHorizontal: false,
    style: { flexGrow: 0, marginHorizontal: -reach },
    contentContainerStyle: { paddingHorizontal: reach },
  } as const;
}
