# M8: three Glow Seed mini-dungeons and The Sleepy Tree's ending

**Ticket:** N/A
**Branch:** spec/m8-glow-seed-dungeons (one implementation branch per PR below)
**Author:** Oscar Larsson
**Created:** 2026-11-30
**Status:** DRAFT. Open design questions at the end need answers before task 1 starts.

## Goal

"The Sleepy Tree" plays start to finish: three new mini-dungeons (Bramble Thicket, Shell Grotto, Buzzy Hive), each ending in a boss whose first befriending gives a Glow Seed, and a hand-in to Mayor Owl that wakes the Big Tree with a reward.

## Constraints

- PLAN pillars: never stuck, no game over, telegraphs of at least 0.6 s, grumpy-never-scary, one puzzle idea per room, Little Explorer and Peaceful respected.
- Reuse what exists: rooms with `locks_doors`, sunflower checkpoint, push block, flower switch, mushrooms, step tiles, pots, key doors, `bramble` and `shallow_water` gates, `count_held`, `Session.Befriend` rewards, the berry ending.
- Bosses are code (PLAN 2.7), stats of normal enemies are data in `enemies.json`. Art is Inkscape SVG exported by `make art`, following ART-BIBLE (palette, 8 px outlines, part names, manifests and lint rows). Audio is synthesised in `tools/audio/synth` (`make audio`).
- Every new map passes `maps_lint_test.go`; every new data file passes the content lint (`internal/content`).
- Glow Cave and the Grub must behave exactly as today; existing Grub tests change by refactor only (no assertion changes).

## Scope

**In:** boss seam in `internal/world`; Woods map content and the Snippers handout; Rolling Pinecone and Buzzy Bee enemies; three dungeon maps and three bosses with art, portraits, sounds and rewards; a new Pebble Beach map (path to its dungeon only); Sleepy Tree hand-in, Big Tree prop, reward; PLAN.md "Now" notes and decision-log rows per PR.
**Out:** the "You got…" reward banner and backpack items page (other branch); wearing hats; Sparkle Wand; new wild critters (owl, fox kit, mushroom sprite, crab, seal pup); new music loops; saving befriended bosses (#46); Follow the Bounce.

## Approach

PR 0 turns the hard-coded Grub in `world.Scene` (`grumblingGrub` const, `boss{grub *entity.Grub}`, `drawGrub`, the single sprite in `assets/world_art.go`) into a small boss interface plus a registry by boss id, with no behaviour change. Each dungeon PR then adds one enemy (where needed), one boss script in `internal/combat` stepped on the scene clock like `GrubScript`, its `entity` wrapper, its map, art and a `bossRewards` row in `cmd/game/main.go`. Progression is Zelda-style: Snippers in the Woods open the Thicket; its boss gives the Splash Boots, which open both Pebble Beach (Grotto) and the stream to the Hive, so the last two can be played in either order.

## Decisions

| # | Question | Decision | Rationale |
|---|----------|----------|-----------|
| 1 | How many new dungeons? | Three (PLAN M8 says "two more"; the quest needs four seeds). PLAN M8 is corrected in PR 1. | The quest file already demands four seeds, one per mini-dungeon. |
| 2 | Boss code shape | One interface (pos, stars, hungry, friend, Hit, Feed, Update, Hazards, Box, HurtBox, BossStars) + registry of constructors (fighting, hungry, friend) and draw funcs by id. Every boss keeps the Grub rules: one star per vulnerable hit, hungry at zero, berry ending, Peaceful starts hungry, Little Explorer slows movement only. | Feeding, aim cone, petal regrowth and the star HUD stay generic; new bosses only add a script. |
| 3 | Seed hand-in | Step 2 of `sleepy_tree.json` changes from `talk` to `deliver` 4 `glow_seed` to `mayor_owl`, with a hand-in dialogue node on `step: 1`. Intentional behaviour change; existing tests that only start the quest are unaffected. | Seeds are spent into the tree; reuses Fix the Bridge's deliver pattern. |
| 4 | Big Tree wake | New map object `quest_prop` with `quest` and two sprites (`sprite_before`, `sprite_after`), drawn after while the quest is done. | Gates already read quest state; nothing today swaps a prop's picture. |
| 5 | Dungeon size | Four rooms each (Glow Cave has five): entrance, a locking room, a puzzle room, checkpoint passage, boss room. | Shorter than the first dungeon, one sitting each. |

## Tasks

PR 0 (boss seam)
- [ ] 1. Boss interface and registry in `internal/world`; Grub registered under `grumbling_grub`; creature art loaded for every registered boss sprite; unknown boss id still a load error.
  - Test: none new — refactor; existing `scene_boss_test.go`, `boss_test.go`, Glow Cave tests must pass unchanged.

PR 1 (Woods + Bramble Thicket)
- [ ] 2. Woods map content: path from the bridge, Thistle Beasts in the open, `snippers` item (no quest), brambles in front of the Thicket entrance warp, a stream of `shallow_water` in front of the Hive entrance; PLAN M8 dungeon count fixed. (blocked by: 1)
  - Test: in the Woods the Thicket warp is unreachable without the Snippers and reachable after pawing the brambles (integration, real map via `internal/assets`).
- [ ] 3. Rolling Pinecone enemy (`roll` behaviour: telegraph, roll in a line, dizzy; hits land only while dizzy). (blocked by: 1)
  - Test: rolls only after a wind-up of at least 0.6 s and stops dizzy at a wall or after its max roll (unit, fake clock).
  - Test: a hit outside the dizzy window does nothing; two hits while dizzy defeat it (unit).
- [ ] 4. Bramble Thicket map (shady, not dark), Bristlecone boss (roll at you, bump a wall, dizzy = vulnerable, shed pinecone hazards), rewards `glow_seed` + `splash_boots`. (blocked by: 2, 3)
  - Test: boss script — one star per hit only while dizzy, hungry at zero stars, Peaceful starts hungry (unit, fake clock).
  - Test: Thicket structure — four rooms, one locks until cleared and reopens, puzzle opens the way to the checkpoint, boss in the last room out of notice range of the doorway (integration, real map).
  - Test: first befriending gives a Glow Seed and the Splash Boots, a second one nothing (integration, `cmd/game` like `boss_test.go`).

PR 2 (Pebble Beach + Shell Grotto)
- [ ] 5. Pebble Beach map (sand and sand/water tiles that already exist) reached from the Woods over shallow water; Grotto entrance. (blocked by: 4)
  - Test: none — warps and spawns covered by the existing map lint.
- [ ] 6. Shell Grotto (dark, step tiles + shallow-water room), Cranky Crab boss (sideways scuttle charge, slow bubble spit, tired = vulnerable), rewards `glow_seed` + `big_petal`. Enemies reuse Sulky Slime and Grumpy Mushroom. (blocked by: 5)
  - Test: boss script as task 4 (unit). Grotto structure as task 4 (integration). Reward gives seed + Big Petal and raises max petals to 4 (integration).

PR 3 (Buzzy Hive)
- [ ] 7. Buzzy Bee enemy (`fly_wave` behaviour, 1 hp, ignores walls? see Unknowns). (blocked by: 1)
  - Test: moves in a lazy wave toward the critter and never hurts before its telegraph (unit, fake clock).
- [ ] 8. Buzzy Hive map (push block + key-under-pot rooms), Queen Grumblebee boss (wavy flight, honey-blob spit reusing the Grub's blob rules, lands on a flower to rest = vulnerable, always within stick reach), rewards `glow_seed` + `big_petal`. (blocked by: 2, 7)
  - Test: boss script as task 4 (unit). Hive structure as task 4 (integration). Reward as task 6.

PR 4 (ending)
- [ ] 9. Sleepy Tree ending: `deliver` step, Mayor Owl hand-in and done nodes (sv + en), `quest_prop` Big Tree beside Mayor Owl in the village, quest reward (see Q6), PLAN M6/M8 "Now" notes. (blocked by: 4, 6, 8)
  - Test: playthrough — four seeds delivered to Mayor Owl finishes the quest, removes the seeds and grants the reward; three seeds leave it on the deliver step (integration, `playthrough_test.go`).
  - Test: the Big Tree shows its awake sprite only once the quest is done, also after a save and load (integration).

## Art and audio per PR

| PR | New SVGs (`assets-src/sprites/...`) | Audio |
|---|---|---|
| 1 | `enemies/rolling_pinecone.svg` (24), `enemies/bristlecone.svg` boss (48), `portraits/bristlecone_{neutral,happy,sad}.svg`, `ui` icons for `snippers`, `boots` | `bristlecone_grumble` sfx |
| 2 | `enemies/cranky_crab.svg` (48), 3 crab portraits; optional shallow-water tiles in `tileset_outdoor.svg` (today a code placeholder) | `crab_grumble` sfx |
| 3 | `enemies/buzzy_bee.svg` (16 or 24), `enemies/queen_grumblebee.svg` (48), 3 queen portraits; `tileset_hive.svg` (4 honeycomb tiles like the cave sheet) | `queen_grumble` sfx |
| 4 | `props/big_tree_sleepy.svg`, `props/big_tree_awake.svg` (48 by 64), reward sticker `stickers/tree_waker.svg` | none (reuses `quest_done`) |

Each drawing needs its manifest row (`assets-src/art_test.go`, `ui_art_test.go`) and its ART-BIBLE table row. Dungeons play the `cave` loop and the bosses the `boss` loop.

## Unknowns

- Whether a flying Buzzy Bee should slide along walls like other enemies (simplest) or cross them; decide while building task 7.
- Befriended bosses are not saved (#46): after a reload a beaten boss fights again and gives nothing. Acceptable for now; confirm in the playtest.
- `GrubSize` is 32 in code while ART-BIBLE says the boss box is 48; pick one for the new bosses in task 1.

## Open design questions (recommended answer first)

1. Three dungeons and themes? Rec: Bramble Thicket (Woods), Shell Grotto (Pebble Beach), Buzzy Hive (Woods, across the stream). Alt: a final "Big Tree Roots" dungeon under the village instead of the Hive.
2. Boss concepts and names? Rec: Bristlecone (big pinecone; dizzy after bumping a wall), Cranky Crab (tired after scuttling), Queen Grumblebee (rests on a flower). Names are working titles.
3. Entrances and gating? Rec: Snippers lie in the Woods and cut the Thicket's brambles; the Thicket boss gives the Splash Boots, which open Pebble Beach and the Hive stream.
4. Does the Woods get its planned critters (owl, fox kit, mushroom sprite) now? Rec: no, separate M8 item; this spec only adds what the route needs.
5. Rewards besides the seed? Rec: Splash Boots, Big Petal, Big Petal (petals reach the cap of 5).
6. Sleepy Tree ending and reward? Rec: deliver four seeds to Mayor Owl, the Big Tree next to him wakes with confetti and a happy line, reward sticker `tree_waker` plus a `leaf_crown` hat item (held only, like the Glow Hat). Alt: the Sparkle Wand, which needs weapon rewards on quests and the whole wand mechanic.
7. Glow Hat (and Leaf Crown) wearing in this work? Rec: no, its own spec after the items page lands.
8. New enemies for beach and hive? Rec: Buzzy Bee (PLAN) for the Hive; reuse slime and mushroom in the Grotto, no new beach enemy.
9. Music? Rec: reuse `cave` and `boss`; woods and beach loops later.
10. Boss snack? Rec: all bosses eat a berry, as the Grub does.
