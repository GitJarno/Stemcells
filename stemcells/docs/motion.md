# Motion

One motion system for the Mac and the phone. Every transition is one of the
primitives below, on its token; a change cites the primitive it uses. A motion
says what happened (something came, went, moved, changed, or is working) and
then stops. Nothing moves for its own sake.

The tokens live in `apps/web/src/stemcells/tokens/stemcells.css`
(`--sc-motion-*` curves and lengths, `--sc-timing-*` plain times), read from
script by `tokens/motion.ts`. The timed primitives are plain numbers in
`motion/listMotion.ts`, which `listMotion.test.ts` holds to the tokens; the
phone runs those same numbers through Reanimated (`home/listMotion.ts`:
`ENTER`, `LEAVE`, `MOVE`).

The grounding: Apple's HIG on motion (brief and precise, optional, never
gratuitous, interruptible; springs that carry a gesture's velocity, WWDC
2018's "Designing Fluid Interfaces"), and Material's speed and easing
guidance (decelerate in, accelerate out, exits quicker than entrances, about
200 to 300 ms for a phone's small and medium changes).

## Primitives

| Primitive | Means                                                         | Curve                                   | Length                                 | Tokens and code                                                                       |
| --------- | ------------------------------------------------------------- | --------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------- |
| Enter     | Something new appears where it lands                          | ease out `(0, 0, .58, 1)`, opacity only | 200 ms                                 | `--sc-motion-fade`; `LIST_MOTION.enter`; phone `ENTER`                                |
| Leave     | Something goes, where it stood                                | ease in `(.42, 0, 1, 1)`, opacity only  | 140 ms                                 | `--sc-motion-leave`; `LIST_MOTION.leave`; phone `LEAVE`                               |
| Move      | Something changes place, or others make room                  | ease out `(0, 0, .58, 1)`, no overshoot | 350 ms                                 | `--sc-motion-recede`; `LIST_MOTION.move`; phone `MOVE`                                |
| Change    | A thing changes state in place: hover, press, colour, a count | ease out                                | 120 ms                                 | `--sc-motion-flick`; a content swap is a leave and an enter                           |
| Follow    | The view keeps the end of growing content                     | none: tracks the content each frame     | 0 ms                                   | LegendList `maintainScrollAtEnd`, `animated: false` (phone, `threadFeedEndFollow.ts`) |
| Beat      | Work in progress: one band of light crosses each lit surface  | `BEAT_CURVE` `(.3, .1, .7, .9)`         | 3200 ms pass, 1000 ms rest             | `--sc-timing-glow-pass`, `--sc-timing-glow-rest`; `motion/beat.ts`; phone `GLOW`      |
| Turn      | The stage changes: a page, a tab, Settled's night             | spring, critically damped               | `page` (response .5) settles in 735 ms | `--sc-motion-page-*`; `tabs/pageStrip.ts`; the phone's segment is UIKit's             |
| Spring    | Motion handed over from a gesture, or with momentum           | spring, response and damping            | from the spring                        | `settle`, `travel`, `unfold`, `keyboard`, `lift`, `land`, `nudge`; `tokens/spring.ts` |

Why each:

- **Enter** decelerates: it arrives quickly and settles, and the eye lands
  where it rests. It fades where it lands rather than sliding in: its place
  is the information, and a slide would claim it came from somewhere.
- **Leave** accelerates away and is quicker than an entrance. What goes needs
  less attention than what comes.
- **Move** is the one curve for every change of place, so a reorder, a fold
  and a flight read as the same kind of event. Longer than an enter because
  the eye follows a path, not a fade.
- **Change** is short enough to read as the control's own response.
- **Follow** is direct, like content under a finger: an eased scroll would
  lag the words it follows. When the person jumps to the end, that is a move.
- **Beat** glides, never lunges, on one wall clock, so every lit surface
  crosses in step.
- **Turn** and **Spring** keep the velocity of the hand that started them
  (Apple's fluid interfaces). Critically damped (1) unless an overshoot
  means something.

## Rules

- **Fixed lengths.** A primitive's length doesn't scale with distance, so the
  app keeps one rhythm. The exception is a flight across the screen, which
  scales by its length within a floor and a ceiling (`needs/stroll.ts`).
- **Interruptible.** A new target starts from where the motion is now, never
  from its start, and never waits in a queue. A touch takes over a spring at
  its velocity (`tokens/spring.ts`).
- **Reduce Motion.** Nothing travels. On the Mac every motion token becomes a
  200 ms ease-out fade (the `prefers-reduced-motion` block in
  `stemcells.css`) and `reducedMotion()` gates what script plays. On the
  phone Reanimated skips entrances and exits (`ReduceMotion.System`) and
  views check `useReducedMotion`. What tracks a finger still tracks it.
- **Nothing repaints while idle.** Motion animates `transform` and `opacity`
  only, as one animation that ends. A still screen draws no frames, save the
  new chat's scene below.
- **No continuous animation.** The beat and the new chat's scene are the only
  loops. The beat runs on the compositor; the scene is drawn by the ASCII
  motor on the GPU, at most 30 frames a second while calm, across the new chat's top
  with its headline on the scene's shore (`apps/web/src/stemcells/ascii/`,
  `stage.ts`; each app's `ascii/AsciiScene.tsx`): a koi pond for a project, a
  fire at night for a casual chat, one decoding into the other character by
  character (0.7 s) as the draft changes. The scene is a second loop on
  purpose, asked for: a living thing to meet when a chat begins. Both hold
  still out of sight, while the app is away, and under Reduce Motion
  (`motion/sight.ts`, the phone's `glow/Wave.tsx`; the scene draws one still
  frame and changes without decoding). On the Mac only the pane with the
  window's input plays its scene; the others hold a still frame.
- **Springs only for hand-offs.** A spring is for motion a gesture started
  or that carries momentum: the page strip after a swipe, a thrown window,
  the media viewer, the spawn's flights. An enter, a leave or a change is
  never a spring.
- **Upstream's motion stays upstream's** until it shows in a view of ours;
  then a substitute or an extension point puts it on a primitive, and until
  then it is listed below.
- **A new token needs a new meaning.** A motion with a meaning above takes
  that primitive's token.

## The opening

Opening the app is one moment on every surface (`stemcells/brand/opening.ts`
holds its geometry and timings for both).

- The first frame is the launch screen's: the phone's launch image and the
  page's first paint are "stem" alone at the middle, on the home's ground, so
  the app's first drawn frame continues it. A change to the word, its size or
  the phone's ground re-renders the launch art (`render-phone-art`) and needs
  a native build.
- "cells" slides out from under "stem" while the pair re-centres (a Move,
  300 ms), and the moment it has and the first screen is ready, the app
  blooms out of the word's middle as the word flies into the header's
  wordmark: one gesture, 450 ms on Move's curve. The bloom is a disc of the
  ground with a clear middle, centred on the word all along its flight, and
  four sheets of ground that follow its sides. It starts as wide as the word
  and rounds out, and its edge softens over a share of the disc, so the
  ground parts softly from the first frame instead of as a hole beside the
  word. Only transforms and opacity move, so it runs on the UI thread and the
  compositor and nothing repaints once it lands. With no wordmark in sight
  the word fades where it stands as the app opens; under Reduce Motion
  everything fades instead (an Enter's curve, 200 ms).
- The word carries its own ground: a soft halo at a steady margin round its
  letters, which shrinks with it and goes as it lands, so nothing of the app
  ever shows under the flying word.
- The first screen arrives in one piece. The ground the disc hasn't opened
  thins away between 30 and 80 % of the bloom, so the far corners, the
  header's buttons and the phone's bars have come before the word lands, and
  nothing arrives after it: a scene that opens with the app comes whole,
  without its arrival.
- The first screen is the one last kept, never the network's: each machine's
  Cells, the phone's readings and the Mac's Cells column come from what the
  last launch kept, and the live data comes in place after. Only a first
  launch with nothing kept waits for a machine, at most 800 ms from the first
  frame. What would move once shown locally (the rows' layout, the header's
  inset, the creatures) holds the word, by name, and the word goes after
  1.5 s whatever still holds it (on the Mac, from the app's mount). A fix for
  something that jumps after the opening is a hold, or making it ready sooner;
  never a delay. On iOS the `columns` hold, the last to go on a cold launch,
  waits for UIKit's first layout of the column headers; kept measurements
  can't stand in for it, since the word lands where that layout puts the
  native header.
- On the phone each step advances by frames shown, a held-back frame one step
  at most: the first screen mounts under it, and a busy frame must slow the
  word, not skip it. The decision to go is made outside React, and the home's
  other stages mount only once the word has landed.

## The send

The chat is where these meet, on both surfaces.

- A chat reads from the top. A short chat sits under the header, however it
  was reached: a new Cell sent from the home, a draft becoming its chat, a
  short chat reopened, Aski's chat, the chat beside the list on an unfolded
  Duo, the full-screen chat. Once its content is taller than the screen it
  follows its end: content grows downward until it reaches the composer,
  and from then on the view follows it, with no switch between the two.
  - The phone: upstream's feed asks its list to hold a short chat at its end,
    and a substitute turns that off for every chat
    (`upstream/substitutes/legendapp-list-keyboard.tsx`). While a chat fits
    its screen, the substitute also leaves out the spacer upstream pins a sent
    message to the top with, and the list's holding of its rows in place: the
    spacer is padding React lays a commit after the rows it measures, and the
    holding moved a short chat a frame and back as a reply's rows measured
    in. A chat taller than its screen keeps the spacer, and holds its rows
    only once the person scrolls back from its end: while it follows its end,
    the end is what holds still. The holding took a reply's new row at its
    kind's average size, often a whole reply, and scrolled to that end for a
    frame before the row measured, a few hundred points off.
  - The Mac: the timeline has always laid out from its top.
- A sent message stands at the top of its chat, under the bar, with the
  room for its reply below it, on both surfaces: the keyboard goes, the
  words fly there, and the reply grows into the room with the message
  standing still. Once the reply outgrows the room the chat follows its end
  as before. A message taller than half the feed shows its end, so the reply
  always has the other half.
  - The phone (`send/pin.ts`): the list's own spacer, which upstream keeps to
    a chat's first message, is put under every message sent from here. The
    composer says each send, and the next message of the person's own to come
    into the feed is pinned, whether or not anything flies (Reduce Motion, a
    file alone). The pin ends once the reply has used its room: the list
    draws every row from a pinned one on. The feed is the person's the moment
    they move it, by a drag, a jump to a message, or a scroll with no finger
    down (the status bar's tap, VoiceOver): the pin keeps its room and nothing
    puts the feed back. Four traps, each of which moved the feed or blanked
    it:
    - The scroll view reports its insets, the spacer among them, back to the
      list a frame or more after the list changed the spacer, and the list
      takes the larger for its end. Each new row of the reply sent the feed
      to an end that far too low, and back. The substitute caps a report at
      the spacer as it is now, and tells the list the moment it changes. With
      the keyboard up the inset is the keyboard's to say, except while a send
      takes it down.
    - What strays remain are undone on the UI thread, in the frame they
      happen (`send/PinHold.ts`), while no finger is on the feed and the
      keyboard is down, and only a scroll no further than the room just
      changed by: the list's own are a row's growth each. One further, or
      with the list at rest, is somebody's. A feed left resting off its
      place, by a row that measured as the keyboard went down, is brought
      there once. The hold measures the row itself: the list's own figure for
      it leaves out the content's padding.
    - The list sizes an undrawn row by its kind's average. A turn's new rows
      moved the average, so every undrawn row above was placed again, and the
      scroll caught up frames later: a blank flash. Rows that come in while a
      chat is open are kinds of their own.
    - Holding rows in place and following the end fight under the hold, so
      rows are held only once the person has scrolled the feed.
  - A message sent from further up the chat: its row is under the screen, so
    no row's render takes the send; the list's rows do
    (`upstream/sentRows.ts`). Within a screen of the end the feed glides
    there. From further, nothing on screen is on screen afterwards, and
    scrolling there passes the whole chat as rows not yet drawn: the feed
    dips out, is put a short run before its end unseen, and comes back
    scrolling that run as the words land (`send/farSend.ts`). The run is a
    real scroll because iOS brings back a bar it slid away for reading back
    only as the feed scrolls on. The dip is drawn on the feed's own rows
    (`send/FarSendVeil.ts`): a view around the list stands between the
    screen's scroll marker and its scroll view. A send that flies nothing
    dips nothing: its feed is put that run before its end and scrolls it.
- The send flies (`motion/sendFlight.ts`). What the person typed stands
  where it was typed from the tap, so the field never blinks, while the
  keyboard takes the composer down. Once the message is placed, it leaves:
  across on a quick flick, up on a softer spring (both measured from a
  reference send on a phone), so the words lean toward their side, then rise
  into place. The typed words give way to the message's own and its bubble
  fills in round them on the way, never growing (under words taller than a
  line it is there at once, as they cross the feed's own text); each picture flies from its
  tile in the tray to its tile in the message, a beat apart. The words show
  only through a window flying from the field to the message's words as they
  show: the lines the field showed as Send was pressed, never those it had
  scrolled away, and a long message lands at upstream's fold, its bubble at
  its folded size. While the feed brings the message up from behind the
  composer, no ghost sinks below where it left. The ghosts ride
  their landing: when the feed moves on its own (following its end, a row
  placed again), they move with it and fly only their own way. The message
  shows under them once they land, on Change, then they go. A send that makes
  no message here (queued, refused) lets its ghost go where it stands, on
  Leave; under Reduce Motion the message enters.
  - The Mac: the composer's send hands over (`send/flight.ts`); the ghost
    is a copy of the bubble, so it lands looking exactly as the message, and
    is copied again as the message folds, a frame after it shows.
  - The phone: probes over upstream's editor and tray give the start, the
    message's own words and pictures give the landing, and the feed hands
    the person's message to `Stemcells.sent` (`upstream/seams/ThreadFeed.ts`),
    whose entrance keeps it hidden until its ghosts land (`send/`). On Fabric
    a row measures where JS last committed its list's scroll, frames behind
    while the keyboard scrolls the feed, so the ghosts read the scroll from
    the list's own events (`send/feedScroll.ts`), and slide through a jump on
    UIKit's curve for the scroll it animates. A new feed keeps its rows hidden
    until it has placed them, so the ghosts land only once it says it shows
    them (`send/feedScrollRef.ts`). The editor keeps its caret in sight, so
    the typed words, laid out at its width, give the lines it showed
    (`send/fieldScroll.ts`). Upstream's list follows its end at once, for a
    streaming reply; while a send of its own flies, it glides there instead
    (`upstream/substitutes/legendapp-list-keyboard.tsx`).
- Each reply enters as it arrives: the phone's feed hands its entrances to
  `Stemcells.entering`, which returns the enter.
- Rows that stream in under the message add below it; nothing above them
  should move.
- An ask at the chat's end enters and leaves on the same primitives
  (`line/ChatAsk.tsx`).
- From a new chat on the Mac, sent words let the scene go. They fall
  into the pond, gather into a koi of the first word in the agent's colour,
  and the wave they make washes the pond away from where they landed; by the
  fire they rise into a line over it, catch from the middle out, and its heat
  lifts the scene off from the hearth, and they gather after into one new
  star, the chat's own, where it stands on every later visit. A way out is
  one front from one heart, never a scatter (`ascii/exits.ts`), and a scene
  comes in the same way, from its heart outwards. The scene says the screen
  may move on once the front has crossed it, 1.4 s after Send at most
  (`TAKEN`, `ascii/protocol.ts`); the chat takes the hero's place at once and
  the scene finishes leaving over it (`ascii/AsciiScene.tsx`, `leaves`). Out
  of sight, held, or under Reduce Motion, nothing waits and nothing moves.
  - The phone's draft hands over to its chat the moment the message is
    queued, while the chat still draws it from the queue (a draft that waits
    for its scene opens its chat after the queue has drained, on nothing),
    and its send flies as in any chat. Its stage goes on Leave as Send is
    pressed, while the words stand at the composer, so the chat takes over
    from a clear screen; a send that makes no message brings it back. The message carries the time it was
    sent, not the time the draft opened: the feed enters only a message made
    in the last 3 s, and only an entering message takes a send.
- The scene answers and never asks: a tap, a finger resting on it, a flick,
  and a few words as they are written (each `scene.ts`, spells). None is
  announced and none is needed, so the scene never teaches or labels them.

## Not yet on the system

Phone:

- A chat that follows its end can still step as a turn ends. A row above
  the reply goes as the turn settles, so the reply moves up an index; the
  list measures the two rows that change in separate frames, and the end
  follow tracks each (measured: 8 pt up, then 38 pt down over 0.5 s).
  Content placed at the top doesn't move. The feed's rows are upstream's
  (`ThreadFeed.tsx`) and the measuring is LegendList's, so a fix lands
  there or waits for an extension point.
- A send in a long chat scrolls to the end on UIKit's own animated scroll,
  not on `move`: `features/threads/ThreadDetailScreen.tsx:1427`, `:1502`
  (upstream's).
- A row's light: `glow/RowLight.tsx:19-20` (200 ms in, 400 ms out), and the
  band's end in `glow/Wave.tsx:68` (400 ms).
- A feat's arrival rises (`FadeInDown`, 200 ms) and leaves in 150 ms:
  `collection/FeatMoment.tsx:58-60`.
- The stages' switch: `home/StagePages.tsx:25` (200 ms, cubic out).
- The copy's flight: `home/CopyLayer.tsx:41` (cubic in-out, not `move`).
- The night: `home/nightfall.ts:6-8,25`.
- The turn's pipe, in Aski's button and the chat it turns: `aski/pipe.ts`
  (a 320 ms dive and a 460 ms rise, on curves of its own).
- The bloom rises in 250 ms where the Mac's glow arrives in 450 ms:
  `motion/listMotion.ts:18` against `--sc-timing-glow-arrive`.

Mac:

- The arrival ring: `tabs/workspace.css:238` with `tabs/arrival.ts:6`
  (900 ms, said twice).
- A caught word's bloom: `words/words.css:68` with `words/plugin.ts:20`
  (600 ms, said twice).
- Aski's button sinks and rises on curves of its own:
  `aski/askiButton.css:108,111`.
- A second curve for a change in place: `--sc-motion-icon-hover` (220 ms,
  ease in-out, `tokens/stemcells.css:15-16`) beside `flick`.
- A walk's curve: `needs/stroll.ts:75` (`(.2, .8, .2, 1)`, not `move`).
- The tabs' arrival wait: `tabs/glide.ts:15` (500 ms).
- The row bloom's ease-in-out: `rail/rowMotion.ts:67`.
