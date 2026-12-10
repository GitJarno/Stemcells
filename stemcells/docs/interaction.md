# Interaction

How things move when the person moves them, or when work arrives: one
vocabulary of motion across the app. Each motion is a primitive of the
motion system (`motion.md`), on its token in
`apps/web/src/stemcells/tokens/stemcells.css`; nothing names a time of its
own.

## The spawn

Words become Cells: they pour into Aski, Aski divides into a small copy
of itself for each Cell, and each copy flies to where its Cell stands and
condenses into it. Three owners play one sequence: the words (`words/`),
Aski and its copies (`aski/`), and the Cell forming (`cell/`).

| Beat   | What moves                                                                                                                                                                                                                           | Owner       | Timing                                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | ------------------------------------------------------------------------------------------------------------------ |
| In     | Aski fades in and looks down at the composer; the sent words leave as letters and pour into Aski                                                                                                                                     | Aski, words | Aski on `fade`; letters `letter-stagger` apart, all within `letters-span`, each on `travel`                        |
| Around | The letters orbit Aski while it plans, its eyes riding the orbit; the panes open                                                                                                                                                     | words, Aski | one `orbit-turn` at least, clockwise from the top; panes on `settle`                                               |
| Out    | Aski divides: a copy buds out of it for each Cell, nearest first, and flies to the Cell's box, or to its tab's chip when the Cell landed off stage; Aski pulses once a copy (a row's squash, sprung back), its eyes on where it goes | Aski        | the first copy at once; copies `spawn-stagger` apart, at most 4 in flight, each on `travel`; each pulse on `flick` |
| Glyphs | Over the Cell's box, the copy condenses: `. : + # @`                                                                                                                                                                                 | words       | one glyph a `form-step`                                                                                            |
| Blocks | The glyphs become the Cell's outline in blocks: `░ ▒ ▓ █`                                                                                                                                                                            | Cell        | one block a `form-step`                                                                                            |
| Hop    | The Cell's own pixels, a crouch, and a hop onto its line                                                                                                                                                                             | Cell        | four `form-step`s, then its mood                                                                                   |

- **One Cell from a draft** plays only the last three beats, in its own
  pane, starting on Enter. A new chat's scene holds Aski as its gold koi
  (`ascii/AsciiScene.tsx`), so the Cell forms on its line from the glyphs.
  Where the scene can't run, Aski stands over the headline, where the
  spawn's Aski stands (`aski/AskiStanding.tsx`), and with one Cell waits
  there, a still of itself as the headline goes, until the Cell's line
  shows, then flies to it whole and becomes the Cell. With several Cells
  the spawn's Aski comes in either way.
- **A copy into a chip** shrinks away there: the Cell stands in its pane
  when the person goes to it.
- **From Aski's room**, each Cell Aski launches gets a copy from Aski to
  its row at the top of Active (A plan's Cells in Active, below), or to its tab's
  chip while Active is out of sight (`aski/copies.ts`).
- **On the phone**, a Cell forming in its card on the home gets a copy
  that buds off Aski's button (`home/copies.ts`). Where Aski's
  chat stands beside the home (an unfolded iPhone Duo, an iPad), the copy
  buds off the Aski heading that chat and flies over to the card, above
  both columns.
- **The hand-off** is one call, `formAt(threadId, at)` (`cell/forming.ts`),
  with `at` a `performance.now()` time: before `at` the Cell's box is the
  copy's, and from `at` the Cell plays its blocks and its hop. Call it as
  soon as the thread is known (a draft's, on Enter, as its line appears); a
  Cell already standing leaves its box until `at`. `cellBoxOf(threadId)` is
  where the box stands on the pane's composer line (null until it is
  drawn), for the glyphs to condense into; the blocks then fill the Cell's
  own outline in its body's colour.
- **Nothing waits on it.** The composer takes typing from the first frame,
  and the Cell's first message shows as it comes. A call that never comes
  leaves the Cell standing, and a hand-off is held to 3 s ahead at most, so
  the box is never empty longer.
- **Aski** is otherwise still. After the last copy its eyes go `^ ^`,
  and once the spawn is done it fades out on `fade`.
- **Reduce Motion** plays none of it: Aski doesn't appear, the panes
  appear and each Cell stands.
- `form-step` is one beat of the sprite clock (12 a second), so the glyphs,
  the blocks and the Cell's own frames keep one rhythm.

## The phone's stages

The stage pill stands under the header on an upright iPhone, and elsewhere at
the foot of the home, where a thumb rests, as the Mac keeps its stages at its
column's foot (`home/StagePill.tsx`, `home/pillPlace.ts`). A tap on a segment
turns the stage, and so does a drag along the pill. On the iPhone Duo the foot
is one bar: the pill, and Search Cells as a round button beside it. The
search's field opens in the bar's place, and closing it brings the stages back
(`home/footSearch.ts`). Where a search field stands under the pill, it rides
the keyboard with it. The pill leaves while a search is typed, when the list
is the search's: hits from every stage, Active before Settled, ending on a row
that hands the words to Aski.

- **The counts** always show. Where a stage's word would truncate, every
  stage reads its icon and count instead: a question mark, a bolt and a
  completion check, Settled's 0 too. One rule, by measured width, on the Mac's column
  and the Duo's bar alike (`rail/stageForm.ts`); the word still names it.
- **The night** behind the header says Settled, rest after work: the moon at
  its real phase, the stars, and now and then a shooting star. Input and
  Active have none. It
  falls and lifts as the stage turns, quickly and from wherever it stands.

## The column's rows

A Cell's row stands where the person last brought it forward and moves only
when they act.

- **Its light**, on the Mac and the phone alike: a flying Cell's row is a
  field in its provider's tone, and a band crosses it on the composer's beat
  (`glow-pass`, `glow-rest`), stepped beside another app and held off screen.
  Asking and landed rows are dark; their icon and time say the rest. A
  landing lets the pass under way finish, and the field fades.
- **The chat in front** has its row lit on the Mac, as the one the keys
  step from (below).
- **Moving** is one system on the Mac and the phone
  (`motion/listMotion.ts`): a row moves to its new slot, enters where it
  lands (fading in, its light blooming once the first time its stage is
  seen) or leaves by folding while the rest move up. Settle and Wake are a
  leave whose Cell hops into the other stage's count on the move's curve
  (`rail/Hops.tsx`, the phone's `home/hops.ts`).
- **Reduce Motion**: no band, nothing glides or flies; rows stand in place
  and an entering row's light still blooms.

## One chat and Panes

The Mac has two layouts, switched by Panes in the column's foot
(`tabs/oneChat.ts`). **One chat**, the default, is T3's own: the column
picks the chat, and a chat opened anywhere takes the place of the one in
front; nothing opens a tab or splits, and a Cell started elsewhere waits in
the column. Two fingers swipe left and right in the chat to move through
the open stage's Cells on the same compositor-driven strip (`tabs/oneChatStrip.ts`),
with neighboring chats kept mounted off stage; ⌘W settles the active thread
(after closing a focused terminal or open right-panel tab) and advances to
the next. **Panes** is tabs, with Cells side by side. One chat changes only
how a chat lands, so Panes comes back with its tabs as it left them.

The column answers keys in both, a key being a click on a row
(`rail/columnKeys.ts`): ⌥⌘↓ and ⌥⌘↑ open the open stage's next and previous
Cell (from outside the list, its first or last), ⌥⌘← and ⌥⌘→ turn the stage
as two fingers do, and ⌘1–⌘9 open its first nine (these two in the desktop
app, as a browser keeps them for its tabs). A held ⌥⌘↓ runs on down the
list, which scrolls to keep the row in sight.

A row under the pointer takes a letter for its act: S settles an awake Cell,
A wakes a settled one, and the act shows its letter while the letters are
live. They are live once the pointer has moved since the last key, and never
over words being written, so a letter typed with the pointer resting on the
column stays the writer's.

A right-click on a row, or the context-menu key on a focused one, opens the
Cell's menu, the one its header opens (`rail/rowMenu.tsx`): Pin, Settle and
Snooze stand at its top, as in the phone's long press. Rename edits the title
in the row itself, and a pinned row carries a faint pin by its state.

## A plan's Cells in Active

A Cell Aski's plan starts is a row like any other from its first frame: its
title, its state and its time, in the list's own spacing. It says nothing of
its Cell's name or model; the plan's card said those before Send. What marks
its birth is the Cell: a copy flies to its box from Aski and it condenses
there, glyphs, blocks, hop.

- **On the phone** the row is T3's own, entering as any row does: the rows
  under it move down, it fades in where it lands, its light blooms once. Its
  Cell forms the first time the row is seen within a minute of its start
  (`cell/forming.ts`), Cells that start together a stagger apart, each with
  its copy (`home/copies.ts`). Sent from Aski's chat on a narrow screen, they
  form as the person comes back to the home.
- **On the Mac** the row stands at Active's top, under the pins, a moment
  before the machine lists its Cell: the plan names its rows
  (`stemcells/aski/planned.ts`) and one director says when each lands
  (`stemcells/aski/arrivals.ts`), 150 ms apart, four forming at most. It is
  the column's own row, so the machine's takes it over with nothing to swap.
  It keeps its place for ten seconds, while its Cell's first states come and
  go, so rows that came together are not shuffled by a list ordered by
  latest change. A row the machine never lists folds away.
- **A Cell of a plan not yet sent** has no row: a plan's rows are tasks
  until the person's Send.
- **Reduce Motion**: rows fade in where they stand; nothing flies or forms.

## The work log

A run's tool calls are its means, not its results. While a Cell flies, the
chat shows what it says and thinks, a live line naming what it runs now
("Running python3"), and the images it looks at, which the person steers
by. Finished, successful commands, reads, searches and edits step aside; a
failed one stays. This is upstream's "Hide successful", which Stemcells sets
once per install on the Mac and the phone (`apps/web/src/stemcells/work/`,
`apps/mobile/src/stemcells/work/`), with one change of ours: what the agent
looked at stays. Settings › Appearance › Tool calls shows everything again.

## Aski's button

Aski is the other side of every chat. One button turns the chat in front
over to Aski, and back to where it came from.

- **Where it stands.** On the phone, over the composer at the lower right
  (the search field's, on the home). Where the bars run down the side (the
  iPhone Duo), just above the rail's tabs, the same button on every screen:
  never one of a header's buttons, whose group changes with each screen
  (New Cell on the home, Back in a chat) and goes as the screens change. On
  iOS it floats in a window of its own over the Duo's native columns, which
  would otherwise cover it. It hides while the keyboard is up.
- **What it shows** is where it goes: Aski from a Cell or the home, the
  Cell it came from (or a house) from Aski. A dot, still, while Aski has
  answered and the person hasn't looked.
- **The turn.** A tap squashes the button (`flick`), and Aski and the chat
  swap places through it, as down a pipe: the pane that changes fades out
  and the other fades in, while in the button what stood there sinks below
  its rim and what comes next rises. Reduce Motion: the chat just turns.
- **The chip.** From a Cell, Aski's composer gets that Cell's chip, only
  into a draft that holds nothing of the person's.
- **Held**, it opens a menu under the finger: New Aski, New Cell, and the
  next Cell that asks, when one waits.
- **A show** (Aski taking the person to a Cell, a Settings place or a
  stage) turns the device the person is talking from, as a tap would.

## The toss

A carried Cell let go with speed is thrown: it flies, bonks off its
chat's sides and top, lands on its line, and goes home. Two owners: the
carry engine moves it and judges its hits (`windows/throw.ts`, its world
`windows/throwWorld.ts`); the Cell draws it (`cell/toss.ts`). It flies as
the original's soft Cell: it never tumbles, an off-centre throw rolls its
face round, its body is springs a hit sets going, and its face is what the
body goes through.

- **In the hand**: a chat taken by its Cell hangs the Cell itself from
  the hand, held; its place on the composer's line stands empty until it
  is back. (Taken by the grip at its pane's top, a card of the chat is in
  the hand instead, and nothing is ever thrown.)
- **Letting go** with the hand inside its own pane, the Cell is thrown as
  fast as the hand went (its speed scaled by 0.55): a slow let-go sets it
  down, to land and walk home. Anywhere else nothing is thrown: over
  another pane, a chip, or a tab sprung open on the way, the chat drops
  there and the Cell goes home to its line in the chat's new place, or
  into the chip; elsewhere it goes home.
- **The flight** is the original's, model and numbers: the hand's speed
  over its last 0.12 s, cut to 1100 CSS px a second; a fall of 1400 CSS
  px a second²; a wall gives back 0.35, the top 0.38, the floor less the
  harder it lands, and a slide brakes on its grip. The world steps whole
  frames and the Cell glides between them, so a throw lands in the same
  place at 60 Hz, at 120 Hz and under load. Its arena is its chat's pane,
  from its top down to the line the Cell stands on at home: it never
  leaves its chat, caught and held included. All
  of it is in CSS px, so under the page's zoom the Cell, its world and the
  hand scale together, as the original's Cell did at its scale.
- **Caught** mid-air, down or on its way home, it hangs from the hand and
  is thrown again as fast as the hand lets go: a new flight. A press that
  is cancelled, or a hand lost, sets it down where it hangs, not thrown.
- **Esc** sends every Cell still in the air (not yet dizzy or down for
  good) straight home on `land`, when it is no one else's: a carry takes
  Esc first; so do a field with focus, and any layer open (upstream's own
  rule, `upstream/layers.ts`: a closed popover kept on the page doesn't
  count); and so does whoever marks it handled, find closing say. The
  composer's editor marks every Esc handled, so its mark is no claim. One
  Esc does one thing. Another tab on stage, its place gone, or its page
  left, and it is home at once.
- **The handshake** is the flight's facts each frame: `Toss` (held, its
  velocity, grounded, the roll, the flight's hits, its dizzy beat, its
  walk home). The flight runs the frame, one loop for both: it steps,
  moves the box, then `CellToss` draws the live Cell from the facts.
  `tossFrame(look, toss, now)` is the same as a pure function, and
  `BonkWord` says the word.
- **Held** hangs stretched, braced `> <` with an `o`. **In the air** it
  stretches along its speed and leans into it, the hat trailing: `^ ^`
  going up, `> <` and `o` coming down. **A wall** flattens it the other
  way and throws its crown off it; **the top** presses it down; **a
  landing** pancakes and rebounds. A hit braces its face; **sliding** it
  grins, tipped over its braking.
- **"BONK!"** on a real hit only, one word under the Cell, in from the
  edge it hit and clear of the body: it lands a touch large on `beat`,
  stands `knock-stand`, fades on `recede`. A tap says nothing; a wham is a
  touch larger and bolder.
- **Dizzy**, only after a big flight (one wham, or two bonks): `x x` and a
  wavy mouth for `dizzy`, three stars circling its head. Once it is down
  and its words have faded it stands `bearings` and **walks home** in its
  scoot, facing home, four box widths a second; a longer way than 3 s at
  that pace quickens it, the scoot's beat with it, so no walk home takes
  longer. Home, nothing of the flight runs.
- **Reduce Motion:** nothing is thrown. Let go in its own pane, the Cell
  fades where it is and is home, as any carry let go elsewhere.

## The poke

A press on a Cell that never becomes a carry is a poke: the Cell answers
it. The acting table decides with what (`cell/acting.ts`, the acts and
cues in `cell/art/moves/`).

- **Where**: the Cell over a composer (let go within 4 CSS px of the
  press), and the Cell in a chat's header on the phone. A tab's Cell is
  the tab's handle, and a click there opens the tab.
- **In the state it is in.** The answer never changes what the Cell says.
  At rest it hops, nods or salutes; at work it gives a thumb up or a nod
  and works on; waiting on the person it insists, its `! !` still on its
  face; just landed it celebrates again in `^ ^`; asleep it stirs and
  sleeps on; failed it winces and stays `x x`.
- **A flurry climbs.** Pokes within a second and a half of each other
  count up, at rest only: an answer, a bigger one, a spin, and from the
  fifth the daze: stars round its head while it wobbles, then it shakes
  them off. A dazed Cell hears nothing until it has.
- **In the air it lands first**: a poke that comes mid-jump is answered
  from the landing, six frames on at most.
- **Every picture of the Cell** plays the answer in step: its tab's mark
  and the Cell over its composer.
- **It watches the hand.** A resting Cell over a composer looks toward
  the pointer while it is within 240 CSS px and has moved in the last six
  seconds, a step each way; with the pointer on it, straight ahead. While
  it watches it doesn't fidget.
- **Reduce Motion**: a poke plays nothing, and the Cell watches nothing.

## The stroke

The hand going back and forth over a Cell soothes it: three turns, each
after a run of five px, within a second and a half (`cell/stroke.ts`, one
rule for a pointer and a finger).

- **Where**: the Cell over a composer, with no button down; the Cell in a
  chat's header on the phone, under a finger that rubs it.
- **In the state it is in.** At rest or at work it shuts its eyes and
  leans into the hand; just landed it does so in `^ ^`; asleep it sighs
  and sleeps on. A Cell that waits on the person, has failed, or whose
  line is down is not soothed: nothing plays.
- **An act already playing plays out.** A stroke never cuts in.
- **Reduce Motion**: a stroke plays nothing.

## The collection

What the Cells' work earns, and a Cell the person dresses.

- **A feat's moment.** A feat earned while the app is open shows one card,
  at the top of the window on the Mac and above the bottom bar on the phone,
  never over a composer: the feat, the Cell whose fact did it, what it unlocked, and
  a button that puts the piece on that Cell. The Cell holds a cup up. The
  card takes no focus, leaves after fourteen seconds unless the hand is on
  it, and never shows while a Cell waits on the person. What the ledger
  awards for the past gets no card: it is marked new in Settings ›
  Collection.
- **The feats** (Settings › Collection, Feats). A summary first: the feats
  earned, the rank, a bar a segment, the day so far. Then the three rungs
  nearest earned, then a row a ladder. A tap on a row opens its rungs.
  Nothing here moves on its own.
- **A Cell of its own** (Settings › Collection, Cells). One Cell stands on
  the stage, alive, beside the marks its own life earned and what each of
  the others takes. A tap on a piece puts it on, in place of whatever held
  its slot, and again takes it off; "Its own look" takes everything off. A
  tap on an act plays it on the stage. The choice is kept on the Cell's
  machine and every picture of the Cell wears it, on every device.
- **A deed** is what the hand did: a Cell poked until it saw stars,
  thrown, or stroked. The first of each is told to the machine and earns a
  secret feat.
- **The same on the Mac and the phone**: the same sections, words and
  rules. A thrown Cell is the Mac's alone: the phone has no toss.
