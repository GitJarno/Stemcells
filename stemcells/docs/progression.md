# Progression

How Stemcells makes Cells' work feel rewarding, legible and alive across the Mac and the phone. Read this before adding a feat, a progression metric, a Colony stage, a reward or a celebration notice.

## The world: Conduit & Living Colonies

Stemcells is a pet-class creative fantasy: you are a conduit conducting a living swarm of hyper-capable Cells that branch out, work on their own, and beam finished work back into the world. Progression belongs to that same living world—not a monochrome settings table.

Each provider you fly with cultivates its own **Colony**, a living habitat that grows visually as your Cells ship real work:

`Spore (1) → Sprout (2) → Cluster (3) → Nest (4) → Grove (5) → Reef (6) → Spire (7) → Atrium (8) → Sanctuary (9) → Apex (10+)`

- **Distinct habitat forms.** Every provider grows its own morphogenetic silhouette in its own colour (crystalline prism lattice, warm ember coral, verdant circuit trellis, cyan tidepool, plasma bloom), with its dominant model recorded as a **Strain** inside the Colony.
- **Switching restarts the fun.** Moving from a mature Lv. 9 Colony to a fresh provider starts the fast early-game growth curve (`Spore → Grove`) all over again without erasing older Colonies.

## Core game-theory laws

1. **White Hat only.** Celebrate competence (autonomy, precision, shipping), ownership (Colonies that visibly evolve) and curiosity (emergent surprises). Never use guilt, decaying counters, punitive daily streaks or busywork quotas. Time away loses nothing.
2. **Never build an achievement desert.** A single 10× lifetime ladder (`10 → 100 → 1,000 → 10,000`) goes silent for months. Layer four tempos so every active session and week stays alive without cheapening rare honors:
   - **Moment** (Tier 1, 1–3×/day): crisp session commendations (zero-ask flight, one-shot answer, pocket close, cross-surface relay, second wind after a limit) that feed XP into the active Colony.
   - **Weekly Cycle** (Tier 2, resets Monday with zero penalty): fresh weekly energy milestones (API-equivalent value, token burn), weekly Autonomy Grade (`S / A / B`) and the **Weekly Bloom** crown for the leading Colony.
   - **Colony Growth** (Tier 3, days → months): visual Colony stage upgrades and **Bloom Overtake** when a rising provider takes the weekly lead, plus infinite Paragon stages past Lv. 10 (`Apex II`, `Apex III`…).
   - **Mastery & Secrets** (weeks → years): √-spaced lifetime ladders (`1, 5, 15, 40, 100, 250, 500, 1k…`) and unannounced variable-ratio honors (~15–20%).
3. **Measure craft, not chores.** Classify every signal before adding it:
   - **Core loop** (milestones + Colony XP): autonomy (zero-ask settles), steering precision (answer → immediate settle), shipping (merges), dual-surface command (Mac ↔ phone/Duo handoffs), compute harnessed (spend/tokens paired with outcomes).
   - **Friction reframed** (_Hades_ principle): hitting a plan limit becomes **Overdrive**; auto-resuming after reset and landing Done becomes **Second Wind**.
   - **Housekeeping** (quiet readout + at most one-time honor, never a grind ladder): disk cleanup, offloading folders, cache clearing. Never reward busywork.
4. **Anti-grind economy.** Raw energy (tokens and API-equivalent value) can supply at most **50%** of a Colony's XP once past Lv. 1; the other half must come from real **Yield & Autonomy** (clean landings, merges, zero-ask settles, bullseye steers). Never reward failed runs or wasted prompts.
5. **Persistent rewards.** An outfit on one ephemeral Cell vanishes when that Cell sleeps. Anchor lasting unlocks to persistent spaces: Colony visual evolution, Strain plaques, Weekly Bloom crowns and Colony-pinned looks.
6. **Goal-Gradient visibility.** Motivation accelerates between **60% and 95%** completion. Hero surfaces always show the 3 nearest achievable goals across all horizons—never a 12% bar on a 10,000-count lifetime counter.
7. **Visual over prose, and model-level deltas.** Represent autonomy, energy, surface split and Colony evolution visually (evolving silhouettes, radial rings, split tracks, diverging delta bars) instead of paragraphs of text. Track Energy, Yield and Autonomy per **model strain** as well as per provider Colony so people can visually compare how they work with one model versus another (zero-ask settle rate, answer-to-settle precision, solo endurance, asks per Cell, cost per settle).

## Notification choreography

Celebration notices travel on the **same native transport** as every other notice, elevated by living content inside:

- **One native shell.** On iOS and the unfolded Duo, render inside `GlassSurface` (`borderRadius: 28`), with swipe-to-dismiss and hinge-safe column insets (`useNativeLayoutMetrics`) matching `Toast`. Never render an opaque multi-button card, and never straddle the Duo hinge.
- **Three weight tiers:**
  - **Tier 1 · Moment:** compact pill, single light haptic, `3.8 s` dwell.
  - **Tier 2 · Milestone / Weekly:** single-pass 1 px rarity/provider rim sheen, dual-pulse haptic, `5.0 s` dwell.
  - **Tier 3 · Colony Stage / Bloom Overtake / Legendary:** soft provider-tinted emblem well + stage chip, double-beat haptic, `6.0 s` dwell.
- **The responsible Cell delivers it.** When a Cell triggered the moment, show it in the leading emblem well with a brief celebratory hop (`^ ^`, obeying Reduce Motion), then settle still. Keep copy to two crisp lines (eyebrow + title + who/why) and one trailing chip; tap anywhere on the pill to open Collection.
- **Motion discipline.** Follow `stemcells/docs/motion.md`: `transform` and `opacity` only, single-pass sheen that stops, zero idle GPU loops, full Reduce Motion support.
- **Never swallow earned moments.** Never suppress notices merely because another Cell waits on input; place them clear of composers and ask cards. Consolidate multiple offline milestones into one _"While you were away"_ arrival pill rather than absorbing them silently into a cold-open baseline.

## Data & fork rules

- Follow `stemcells/docs/fork.md`: derive progression read-only from upstream's projections and `~/.stemcells/ledger.sqlite`. Never add upstream migrations, columns or outbound telemetry.
- Keep all progression math pure in `stemcells/ledger/` (Hermes-safe: no `Intl`, no `toSorted`) and copy in `stemcells/words/`, shared identically across Mac, web and phone.
- Before shipping any progression change, verify:
  1. Does an active user feel a genuine, earned beat every session and every week?
  2. Could it incentivize wasting tokens, spamming messages or grinding chores? (If yes, remove or gate on Yield.)
  3. Does it fit Mac, folded phone and unfolded Duo without crossing the hinge?
  4. Does it draw zero frames once its entrance finishes?
