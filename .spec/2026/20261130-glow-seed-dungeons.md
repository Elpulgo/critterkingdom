# M8: three Glow Seed mini-dungeons and The Sleepy Tree's ending

**Ticket:** N/A
**Branch:** spec/m8-glow-seed-dungeons
**Author:** Oscar Larsson
**Created:** 2026-11-30
**Status:** approved 2026-11-30; in progress (afk).

## Goal

"The Sleepy Tree" plays start to finish: three new mini-dungeons (Bramble Thicket, Shell Grotto, Big Tree Roots), each ending in a boss whose first befriending gives a Glow Seed, and a hand-in to Mayor Owl that wakes the Big Tree with a reward.

## Constraints

- PLAN pillars: never stuck, no game over, telegraphs of at least 0.6 s, grumpy-never-scary, one puzzle idea per room, Little Explorer and Peaceful respected, no fights inside the village map.
- Reuse what exists: rooms with `locks_doors`, sunflower checkpoint, push block, flower switch, mushrooms, step tiles, pots, key doors, `bramble` and `shallow_water` gates, `count_held`, `Session.Befriend` rewards, the berry ending.
- Bosses are code (PLAN 2.7), stats of normal enemies are data in `enemies.json`. Art is Inkscape SVG exported by `make art`, following ART-BIBLE (palette, 8 px outlines, part names, manifests and lint rows). Audio is synthesised in `tools/audio/synth` (`make audio`).
- Every new map passes `maps_lint_test.go`; every new data file passes the content lint (`internal/content`).
- Glow Cave and the Grub must behave exactly as today; existing Grub tests change by refactor only (no assertion changes).

## Scope

**In:** boss seam in `internal/world`; Woods map content and the Snippers handout; Rolling Pinecone and Buzzy Bee enemies; three dungeon maps and three bosses with art, portraits, sounds and rewards; a new Pebble Beach map (path to its dungeon only); the Big Tree in the village with the Roots entrance; Sleepy Tree hand-in, Big Tree wake, reward; PLAN.md "Now" notes and decision-log rows per PR.
**Out:** the "You got…" reward banner and backpack items page (other branch); wearing hats (own spec); Sparkle Wand; new wild critters (owl, fox kit, mushroom sprite, crab, seal pup); new music loops; saving befriended bosses (#46); Follow the Bounce.

## Approach

PR 0 turns the hard-coded Grub in `world.Scene` (`grumblingGrub` const, `boss{grub *entity.Grub}`, `drawGrub`, the single sprite in `assets/world_art.go`) into a small boss interface plus a registry by boss id, with no behaviour change. Each dungeon PR then adds one enemy (where needed), one boss script in `internal/combat` stepped on the scene clock like `GrubScript`, its `entity` wrapper, its map, art and a `bossRewards` row in `cmd/game/main.go`. Progression is Zelda-style: Snippers in the Woods open the Thicket; its boss gives the Splash Boots, which open both Pebble Beach (Grotto) and the shallow brook in front of the Big Tree's roots, so the last two can be played in either order.

## Decisions

| # | Question | Decision | Rationale |
|---|----------|----------|-----------|
| 1 | How many new dungeons? | Three (PLAN M8 says "two more"; the quest needs four seeds). PLAN M8 is corrected in PR 1. | The quest file already demands four seeds, one per mini-dungeon. |
| 2 | Boss code shape | One interface (pos, stars, hungry, friend, Hit, Feed, Update, Hazards, Box, HurtBox) + registry of constructors (fighting, hungry, friend) and draw funcs by id. Every boss keeps the Grub rules: one star per vulnerable hit, hungry at zero, berry ending, Peaceful starts hungry, Little Explorer slows movement only. | Feeding, aim cone, petal regrowth and the star HUD stay generic; new bosses only add a script. |
| 3 | Seed hand-in | Step 2 of `sleepy_tree.json` changes from `talk` to `deliver` 4 `glow_seed` to `mayor_owl`, with a hand-in node on `step: 1`. Intentional behaviour change; existing tests that only start the quest are unaffected. | Seeds are spent into the tree; reuses Fix the Bridge's deliver pattern. |
| 4 | Big Tree wake | New map object `quest_prop` with `quest` and two sprites (`sprite_before`, `sprite_after`), drawn "after" while the quest is done. | Gates already read quest state; nothing today swaps a prop's picture. |
| 5 | Dungeon size | Four rooms each (Glow Cave has five): entrance, a locking room, a puzzle room, checkpoint passage, boss room. | Shorter than the first dungeon, one sitting each. |
| 6 | Which dungeons? (user) | Bramble Thicket (Woods), Shell Grotto (Pebble Beach), Big Tree Roots (under the Big Tree, village). The Buzzy Hive is dropped. | The last dungeon sits under the tree the quest is about. |
| 7 | Bosses (user) | Bristlecone (dizzy after bumping a wall), Cranky Crab (tired after scuttling), Queen Grumblebee in the Roots: a bee nest tangled in the roots, rests on a root knot to be vulnerable, always within stick reach. Names are placeholders. | As proposed; the queen fits a nest in the roots. |
| 8 | Roots entrance and gate | A hollow between the Big Tree's roots, beside Mayor Owl in the village, behind a `shallow_water` brook (Splash Boots). Consistent with "Boots open both remaining dungeons". The village stays fight-free; enemies live only on the `tree_roots` map. | No new gate type; the child sees the entrance from the start, a visible goal. |
| 9 | Roots enemies and tiles | Keep Buzzy Bee (the queen's grumpy workers) plus Rolling Pinecone; new `tileset_roots.svg` (earth floor x3, root wall) replaces the hive tileset. Not dark. | Bees fit the nest; the pinecone fits a tree; Grotto and Glow Cave are already dark. |
| 10 | Rewards (user) | Bristlecone: `glow_seed` + `splash_boots`; Cranky Crab and Queen Grumblebee: `glow_seed` + `big_petal` each (petals reach the cap of 5). | Gate item first, then health. |
| 11 | Quest reward (user) | Sticker `tree_waker` + item `leaf_crown` (a hat, held only, like the Glow Hat); the Big Tree wakes with confetti and a happy Mayor Owl line. | Quest reward already takes one sticker and one item. |
| 12 | Woods critters, hat wearing, music (user) | Not in this work: Woods critters are a separate M8 item, hat wearing gets its own spec, dungeons reuse the `cave` loop and bosses the `boss` loop. | Keep this spec to what the route needs. |
| 13 | Boss snack (user) | All bosses eat a berry (`bossSnack`). | One rule for children to learn. |
| 14 | Art and audio export in the sandbox (user) | The sandbox has no Inkscape or ffmpeg. Write the SVG sources and synth definitions as specified, and commit simple placeholder exports (PNG + part JSON, OGG) at the paths and sizes `make art` / `make audio` would produce, so the game loads and every test passes. The user re-runs `make art` and `make audio` on a Mac to replace them. A missing real export is not a reason to mark a task incomplete; a missing SVG source or placeholder is. | Lets the loop run unattended; real exports are one command later. |
| 15 | `GrubSize` (32) vs ART-BIBLE's boss box (48) | The Grub keeps `combat.GrubSize` at 32; its behaviour and box are unchanged. The boss box is per-boss, not a shared constant: each boss's `Box`/`HurtBox` are methods of its own type behind the new `bossActor` interface, sized from that boss's own combat package constant. A later boss (Bristlecone, task 4) is free to use 48, as ART-BIBLE calls for, by sizing its own box the same way the Grub does, without touching the Grub or the registry. | Keeps the Grub's behaviour exactly as today while letting every later boss pick the ART-BIBLE size. |

## Tasks

PR 0 (boss seam)
- [x] 1. Boss interface and registry in `internal/world`; Grub registered under `grumbling_grub`; creature art loaded for every registered boss sprite; unknown boss id still a load error.
  - Test: none new — refactor; existing `scene_boss_test.go`, `cmd/game/boss_test.go`, Glow Cave tests must pass unchanged.

PR 1 (Woods + Bramble Thicket)
- [ ] 2. Woods map content: path from the bridge, Thistle Beasts in the open, `snippers` item (no quest), brambles in front of the Thicket warp, a `shallow_water` crossing toward Pebble Beach; PLAN M8 dungeon count fixed. (blocked by: 1)
  - Test: the Thicket warp is unreachable without the Snippers and reachable after pawing the brambles (integration, real map via `internal/assets`).
- [ ] 3. Rolling Pinecone enemy (`roll` behaviour: telegraph, roll in a line, dizzy; hits land only while dizzy). (blocked by: 1)
  - Test: rolls only after a wind-up of at least 0.6 s and stops dizzy at a wall or after its max roll (unit, fake clock).
  - Test: a hit outside the dizzy window does nothing; two hits while dizzy defeat it (unit).
- [ ] 4. Bramble Thicket map (shady, not dark), Bristlecone boss (roll at you, bump a wall, dizzy = vulnerable, shed pinecone hazards), rewards per Decision 10. (blocked by: 2, 3)
  - Test: boss script — one star per hit only while dizzy, hungry at zero stars, Peaceful starts hungry (unit, fake clock).
  - Test: Thicket structure — four rooms, one locks until cleared and reopens, the puzzle opens the way to the checkpoint, boss in the last room out of notice range of the doorway (integration, real map).
  - Test: first befriending gives a Glow Seed and the Splash Boots, a second one nothing (integration, `cmd/game` like `boss_test.go`).

PR 2 (Pebble Beach + Shell Grotto)
- [ ] 5. Pebble Beach map (existing sand and sand/water tiles) reached from the Woods crossing; Grotto entrance. (blocked by: 4)
  - Test: none — warps and spawns covered by the existing map lint.
- [ ] 6. Shell Grotto (dark, step tiles + shallow-water room), Cranky Crab boss (sideways scuttle charge, slow bubble spit, tired = vulnerable), rewards per Decision 10. Enemies reuse Sulky Slime and Grumpy Mushroom. (blocked by: 5)
  - Test: boss script as task 4 (unit). Grotto structure as task 4 (integration). Reward gives seed + Big Petal and raises max petals by one (integration).

PR 3 (Big Tree Roots)
- [ ] 7. Buzzy Bee enemy (`fly_wave` behaviour, 1 hp). (blocked by: 1)
  - Test: moves in a lazy wave toward the critter and never hurts before its telegraph (unit, fake clock).
- [ ] 8. Big Tree (sleepy art, plain prop) beside Mayor Owl in the village, Roots warp behind a `shallow_water` brook; `tree_roots` map (push block + key-under-pot rooms, Buzzy Bees and Rolling Pinecones), Queen Grumblebee boss (wavy flight, honey-blob spit reusing the Grub's blob rules, rests on a root knot = vulnerable), rewards per Decision 10. (blocked by: 4, 7)
  - Test: the Roots warp is unreachable from the village spawns without the Splash Boots and reachable with them (integration, real map).
  - Test: boss script as task 4 (unit). Roots structure as task 4 (integration). Reward as task 6.

PR 4 (ending)
- [ ] 9. Sleepy Tree ending: `deliver` step, Mayor Owl hand-in and done nodes (sv + en), the Big Tree becomes a `quest_prop`, quest reward per Decision 11, PLAN M6/M8 "Now" notes. (blocked by: 6, 8)
  - Test: playthrough — four seeds delivered to Mayor Owl finishes the quest, removes the seeds and grants `tree_waker` and `leaf_crown`; three seeds leave it on the deliver step (integration, `playthrough_test.go`).
  - Test: the Big Tree shows its awake sprite only once the quest is done, also after a save and load (integration).

## Art and audio per PR

| PR | New SVGs (`assets-src/sprites/...`, tiles in `assets-src/tiles/`) | Audio |
|---|---|---|
| 1 | `enemies/rolling_pinecone.svg` (24), `enemies/bristlecone.svg` boss (48), `portraits/bristlecone_{neutral,happy,sad}.svg`, `ui` icons for `snippers`, `boots` | `bristlecone_grumble` sfx |
| 2 | `enemies/cranky_crab.svg` (48), 3 crab portraits; optional shallow-water tiles in `tileset_outdoor.svg` (today a code placeholder) | `crab_grumble` sfx |
| 3 | `enemies/buzzy_bee.svg` (16 or 24), `enemies/queen_grumblebee.svg` (48, nest and roots as parts), 3 queen portraits, `tiles/tileset_roots.svg` (4 tiles like the cave sheet), `props/big_tree_sleepy.svg` (48 by 64) | `queen_grumble` sfx |
| 4 | `props/big_tree_awake.svg` (48 by 64), sticker `stickers/tree_waker.svg`, `ui` icon `leaf_crown` | none (reuses `quest_done`) |

Each drawing needs its manifest row (`assets-src/art_test.go`, `ui_art_test.go`) and its ART-BIBLE table row.

## Validation: 1. Boss interface and registry

- `internal/world/bosses.go` adds a `bossActor` interface and a `bossKinds`
  map registry keyed by boss id (`grumbling_grub` registered to the Grub),
  and `scene.go` routes all boss handling through it — this part is done.
- Unknown boss id still errors in `spawnBosses` — done.
- **Creature art is not loaded from the registry.** `internal/assets/world_art.go`
  still hard-codes `sprites := []string{"enemies/grumbling_grub"}` instead of
  deriving the boss sprite list from `bossKinds`. `bossKinds` is also
  unexported with no accessor for `internal/assets` to consume. Today this
  happens to work because the registry only has one entry, but the registry
  does not actually drive art loading — a later boss PR (tasks 4/6/8) that
  registers a new boss id in `bossKinds` without separately remembering to
  add its sprite to this hard-coded slice in `world_art.go` would spawn a
  "missing boss artwork" load error despite being correctly registered. Add
  an exported way for `internal/world` to list registered boss sprites (e.g.
  a `BossSpriteIDs()` func or an exported `BossSprite` map) and have
  `LoadWorldArt` build its `sprites` slice from that instead of the literal
  string.

## Unknowns

- Befriended bosses are not saved (#46): after a reload a beaten boss fights again and gives nothing. Seeds are safe (inventory is saved); confirm in the playtest whether the re-fight confuses children.
- Whether a flying Buzzy Bee slides along walls like other enemies (simplest) or crosses them; decide while building task 7.
