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
| 16 | Bristlecone roll vs a wall it touches (user) | A Bristlecone roll counts as blocked when the axis the wall clamped carries the larger share of the wanted move (head-on, or a roll more than 45° into the wall), or when progress along the roll line falls below about half (corner or full stop). Otherwise it slides along the wall, still capped by `BristleconeRollMax`. Bristlecone-local; the Grub and Rolling Pinecone keep `cutShort`. | Lets it keep rolling at a critter in the doorway after it has parked against a wall, while a head-on bump still sheds on the bump tick. |
| 17 | Buzzy Bee vs walls | `fly_wave` does not implement `combat.Blockable`: a wall or the map's edge simply slides its move, the same generic treatment `entity.Enemy` already gives `hop_toward` and `puff`. | Simplest, and a small buzzing bee has no "charge" to cut short the way a roll or a charge does. |

## Tasks

PR 0 (boss seam)
- [x] 1. Boss interface and registry in `internal/world`; Grub registered under `grumbling_grub`; creature art loaded for every registered boss sprite; unknown boss id still a load error.
  - Test: none new — refactor; existing `scene_boss_test.go`, `cmd/game/boss_test.go`, Glow Cave tests must pass unchanged.

PR 1 (Woods + Bramble Thicket)
- [x] 2. Woods map content: path from the bridge, Thistle Beasts in the open, `snippers` item (no quest), brambles in front of the Thicket warp, a `shallow_water` crossing toward Pebble Beach; PLAN M8 dungeon count fixed. (blocked by: 1)
  - Test: the Thicket warp is unreachable without the Snippers and reachable after pawing the brambles (integration, real map via `internal/assets`).
- [x] 3. Rolling Pinecone enemy (`roll` behaviour: telegraph, roll in a line, dizzy; hits land only while dizzy). (blocked by: 1)
  - Test: rolls only after a wind-up of at least 0.6 s and stops dizzy at a wall or after its max roll (unit, fake clock).
  - Test: a hit outside the dizzy window does nothing; two hits while dizzy defeat it (unit).
- [x] 4. Bramble Thicket map (shady, not dark), Bristlecone boss (roll at you, bump a wall, dizzy = vulnerable, shed pinecone hazards), rewards per Decision 10. (blocked by: 2, 3)
  - Test: boss script — one star per hit only while dizzy, hungry at zero stars, Peaceful starts hungry (unit, fake clock).
  - Test: Thicket structure — four rooms, one locks until cleared and reopens, the puzzle opens the way to the checkpoint, boss in the last room out of notice range of the doorway (integration, real map).
  - Test: first befriending gives a Glow Seed and the Splash Boots, a second one nothing (integration, `cmd/game` like `boss_test.go`).

PR 2 (Pebble Beach + Shell Grotto)
- [x] 5. Pebble Beach map (existing sand and sand/water tiles) reached from the Woods crossing; Grotto entrance. (blocked by: 4)
  - Test: none — warps and spawns covered by the existing map lint.
- [x] 6. Shell Grotto (dark, step tiles + shallow-water room), Cranky Crab boss (sideways scuttle charge, slow bubble spit, tired = vulnerable), rewards per Decision 10. Enemies reuse Sulky Slime and Grumpy Mushroom. (blocked by: 5)
  - Test: boss script as task 4 (unit). Grotto structure as task 4 (integration). Reward gives seed + Big Petal and raises max petals by one (integration).

PR 3 (Big Tree Roots)
- [x] 7. Buzzy Bee enemy (`fly_wave` behaviour, 1 hp). (blocked by: 1)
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

## Unknowns

- Befriended bosses are not saved (#46): after a reload a beaten boss fights again and gives nothing. Seeds are safe (inventory is saved); confirm in the playtest whether the re-fight confuses children.

## Review feedback: 3. Rolling Pinecone enemy (`roll` behaviour: telegraph, roll in a line, dizzy; hits land only while dizzy).

- 🔴 `internal/entity/enemy.go` `Hit` (with `Sleep`/`Update`): a sleeping Rolling Pinecone can never be hit. `Sleep()` zeroes `e.action` but the roll's `reported` phase is frozen (Update returns before Step while asleep), so `Vulnerable()` stays false (Idle when spawned asleep under Peaceful, or Telegraph/Attack when Peaceful is toggled mid-roll). This breaks `Enemy.Sleep`'s contract ("it can still be hit and defeated") and can leave a locked room unclearable under Peaceful. Fix: skip the vulnerability gate while asleep (or make `e.action.Phase` the single source of truth, e.g. `Vulnerable(phase Phase) bool`, dropping `roll.reported`). Add a regression test: a pinecone put to sleep before it notices the critter (and ideally one put to sleep mid-roll) takes two hits and is defeated — e.g. table `TestEnemy_ASleepingEnemyCanStillBeDefeatedAndRunsOff` over `thistleDef()` and `pineconeDef()`; it must go red without the fix.

## Review feedback: 4. Bramble Thicket map (shady, not dark), Bristlecone boss (roll at you, bump a wall, dizzy = vulnerable, shed pinecone hazards), rewards per Decision 10.

- 🔴 `assets/maps/bramble_thicket.tmj` boss object 15 (world 664,120): the Bristlecone's 36 px feet box (x 646..682) overlaps the solid east column 42 (x ≥ 672), so `slideX` clamps every westward roll step to 0, `Blocked()` fires on the first roll tick, and it sheds its pinecones into the wall and goes dizzy on the spot — it never rolls at the critter. Widen `boss_room` (e.g. shrink the cols 28..33 passage) and place the marker so the feet box clears every solid cell while staying outside notice range of the doorway. Add a lint that each boss marker's feet box (not only its point) is on open ground, and a test on the real map that the Bristlecone's first roll moves it a meaningful distance (e.g. ≥ 40 px) before it sheds — it must go red on the current map.
- 🔴 `assets/maps/bramble_thicket.tmj`: all 264 collision cells are bare grass with no decor/above/prop — invisible walls (same must-fix the Woods had). Put `tree`/`bush` decor on every solid cell (and `tree_top` on `above` as the Woods does) so rooms and walls read visually. This also gives the "shady" feel; say in PLAN "Now" what "shady" means in this build.
- 🔴 (re-review) `internal/entity/bristlecone.go` `Update` (`cutShort`, `blockSlack = 1e-6`): once the Bristlecone has bumped a wall it sits flush against it, and any later roll with even a small into-wall component is clamped on that axis and counted as blocked after ~0.6 px — wind-up, instant shed, dizzy, repeat. On the real map the first roll parks it at (562,152) by the west wall; a critter retreating to the doorway (x < 562) then never sees it roll again. Count the roll as blocked only when progress *along the roll line* is cut (e.g. `made.Dot(dir) < wanted.Len()*0.5`), so it slides along a wall and bumps only when it truly stops. Bristlecone-local; the Grub must not change. Regression test (red today): a Bristlecone flush against a wall, aimed at a target a few px on the wall side, rolls ≥ 40 px before `BristleconeShed`.

## Validation: 4. Bramble Thicket map (shady, not dark), Bristlecone boss (roll at you, bump a wall, dizzy = vulnerable, shed pinecone hazards), rewards per Decision 10.

- Bullets 1 and 2 of the review still hold: all 264 solid cells carry decor gid 10 (tree, same as the Woods), `above` is empty, PLAN "shady" sentence matches, and the real-map first-roll test passes.
- Grub, Rolling Pinecone and the shared `cutShort`/`blockSlack` are unchanged. The new regression test uses real walls and goes red when `cutShort` is put back (0.6 px).
- 🔴 Bullet 3 (re-review) is only partly fixed. `bristleconeRollProgress = 0.9` means projected progress is `cos²θ`, so a roll only slides when it is within about 18° of the wall. Anything steeper is still blocked on the first tick, even though Slide passes about `cosθ` (≥ 0.7 at 45°) of the speed along the wall. The reviewer's real-map scenario still happens. After a roll toward (560,180), the Bristlecone parks flush on the west wall at (562,181). With the critter in the doorway or passage at (540,128), (528,128), (515,128) or (500,128), it does wind-up, instant shed and dizzy forever and never rolls again (checked with a throwaway probe against `assets.LoadMap("bramble_thicket")`). The regression test only covers a 3.4° angle, so it misses this.
- A flat fraction can't fix this. At 0.5 the doorway cases slide correctly, but `TestBristlecone_RollIntoAWallStopsAtTheWallShedsPineconesThenGoesDizzy` sheds one tick late, because the last partial step into a head-on wall still makes more than 50%. Use a rule that tells the two cases apart, for example: blocked when the axis the wall clamped carries the larger share of `wanted` (head-on or a roll more than 45° into the wall), or when the projected progress falls below about 0.5 (corner or full stop). A roll that slides along a wall is still capped by `BristleconeRollMax`.
- Add a test using the real map (or an equivalent wall with a doorway gap) where a Bristlecone flush against a wall rolls toward a target about 20 to 40° into it, such as (562,181) toward (528,128). It must roll ≥ 40 px before `BristleconeShed` and fail with the current 0.9 threshold.
- Re-check (Decision 16): resolved. `rollBlocked` blocks when the clamped axis carries the larger share of the wanted move, or when progress along the roll is below 0.5. Otherwise it slides. It is Bristlecone-local; `cutShort`/`blockSlack` are unchanged. On the real map, flush at (562,181), it rolls 51 to 52 px toward (540,128), (528,128) and (515,128). Toward (500,128), about 49.5 degrees into the wall, it still sheds at once. Decision 16 asks for that, and it is not a softlock because a dizzy Bristlecone can be hit. A head-on bump at (562,120) and a corner roll at (654,224) both shed on the bump tick. The new real-map test fails with the old 0.9 rule (0.5 px).

## Review feedback: Task 5

- 🔴 `assets/maps/pebble_beach.tmj`: the open Grotto gap at the east edge (collision cells (15,5) and (15,6)) is an invisible wall. The critter walks into the visible opening and stops dead at the map bound (`walkableArea` clamp, `internal/world/scene.go`). Until task 6 places the Grotto warp, make both cells solid with rock decor like the rest of the column; task 6 reopens them. Optionally add a lint that every open border cell is covered by a warp rectangle.
- 🟡 The `grotto_entrance` sign (cell 13,5) is walk-through and two cells from the gap. Set the collision cell under it, or move it onto the solid cliff shoulder at (15,4) or (15,7).
- 🟡 `docs/PLAN.md:641`: the M6 "Now" note still calls the beach a "Pebble Beach placeholder"; update it to match the M8 note.
- 🟢 The map's embedded tileset header (13/5/640) differs from its sibling maps (12/4/512). Grass `tuft` decor sits on sand. The music changed from "" to "meadow" without being mentioned.

## Validation: Task 5

- Map fixes check out against the decoded layers. The collision border is solid all the way round: row 0 is animated water (gid 3), and row 11 plus columns 0 and 15 carry rock decor (gid 9). That includes (15,5) and (15,6). No border cell is open. The only warp, `to_woods`, covers cells (7,10) and (8,10) inside the map, and the `from_woods` spawn at (8,8) reaches it over open sand. The `grotto_entrance` sign now has no gid and covers cell (15,4), which is solid with a rock under it. Props are drawn after decor, so the sign shows on the cliff. No solid cell is invisible. The tufts are gone, the tileset header is 13/4/512, and PLAN.md:641 now reads "Pebble Beach (M8)". The unit-test gate and test-integrity both pass.
- 🔴 `docs/PLAN.md` M8 "Now" note (the "Three mini-dungeons" line, about line 668) still says "a signposted gap in the eastern cliff marks where the Shell Grotto will open". The fix closed that gap, so the eastern cliff is now unbroken rock with the sign standing on it at (15,4). Reword it to match the map, for example: "a sign on the eastern cliff marks where the Shell Grotto will open". Task 6 can bring back the word "gap" when it reopens (15,5)/(15,6) with the warp.

## Validation: 6. Shell Grotto (dark, step tiles + shallow-water room), Cranky Crab boss (sideways scuttle charge, slow bubble spit, tired = vulnerable), rewards per Decision 10. Enemies reuse Sulky Slime and Grumpy Mushroom.

What checks out: `cmd/game/crab_test.go` (reward gives `glow_seed` + `big_petal` and raises `combat.StartPetals` by one, no second reward on a repeat befriending), `internal/combat/cranky_crab_test.go` and `internal/entity/cranky_crab_test.go` (phase script with a fake clock — scuttle/bubble/tired timings, one star per hit only while tired, hungry at zero stars, `NewHungryCrankyCrab` starts hungry under Peaceful exactly like the Grub/Bristlecone, feeding rules, a scuttle that stops at a wall and winds up a bubble spit, and an explicit room-confinement regression test showing a scuttle can never drift the Crab onto a different row even through a gap), and `internal/assets/shell_grotto_test.go` (four rooms, one locking room with the Sulky Slime and Grumpy Mushroom, the three-step puzzle gating the checkpoint and boss room, checkpoint placed last before the boss, boss room doorway kept outside `combat.CrabNoticeRange`, and a full play of the locking room with real `world.Scene`). `maps_lint_test.go`'s exhaustive warp table and `bossFeetBox` map were both extended additively (`cranky_crab: {20, 20}`, matching `entity.CrankyCrab`'s own `crabFeetHalfWidth`/`crabFeetHeight`); the Crab's feet box at (4960,1760) in `shell_grotto.tmj` sits on open ground, independently re-checked against the decoded collision layer. `pebble_beach.tmj`'s east border cells (15,5) and (15,6) are reopened (collision and decor both 0) and covered exactly by the new `to_grotto` warp rect (x 1920..2048, y 640..896 = cols 15, rows 5..6); every other border cell stays solid, so the border has no open cell without a warp. `docs/PLAN.md`'s M8 "Now" note is updated to describe the Grotto's four rooms, the step/shallow-water room and the Crab's reward. The unit-test gate and test-integrity guard both pass on HEAD.

Two things are not done:

- 🔴 Every one of `shell_grotto.tmj`'s 260 solid collision cells carries ground tile id 14 ("roof" — `assets-src/tiles/tileset_outdoor.svg`'s tile types are grass/path/water_1-3/tuft/flower/bush/rock/tree/tree_top/solid/floor/**wall**/**roof**/door, firstgid 1, so gid 15 = id 14 = `"roof"`), not id 13 ("wall", gid 14). `internal/world/scenery_images.go`'s `sceneryKey` has no case for biome `"grotto"` (the map's own biome, required by `shell_grotto_test.go`) on `"wall"`, so it falls through to the generic `"tile/outdoor/59"` — `cliff_face`, "the middle of the wall: rock face only" per `tileset_outdoor.svg`'s own comments — a fitting dark-grotto wall. `"roof"` has no `sceneryKey` case at all for any biome and always falls to `drawTileArt`'s generic placeholder, `drawRoof`, which paints red/pink roof shingles (`internal/world/art.go`). So every wall of the Shell Grotto currently renders as a pink house roof rather than a rock wall, unlike the Glow Cave, where every solid cell carries gid 14 ("wall") and renders as the actual cave wall tile (`tile/cave/3`) via the same `sceneryKey`. This is not a missing-export/ffmpeg-style gap (Decision 14) — the art (`tile/outdoor/59`) already exists and is already used elsewhere; it is a wrong `"type"` value baked into the embedded tileset of `shell_grotto.tmj`. Fix: change the walls' tile id from 14 (`roof`, gid 15) to 13 (`wall`, gid 14) throughout `shell_grotto.tmj`'s ground layer (the 260 cells that mirror the collision layer's solid cells) and re-check the result renders via `tile/outdoor/59` (`cliff_face`), not `drawRoof`.
- 🔴 The `crab_grumble` sfx (required by the "Art and audio per PR" table's PR 2 row, parallel to PR 1's `bristlecone_grumble`, which task 4 delivered) was dropped entirely: no `crabGrumble` render function was added to `tools/audio/synth/sfx.go`, no entry was added to its catalog or to `catalog_test.go`'s hard-coded sound list, and no `assets/audio/sfx/crab_grumble.ogg` was committed. Decision 14 is explicit that a missing *source* or *placeholder* — as opposed to a missing *real* export — is a reason to mark a task incomplete, and it asks for exactly this shape regardless of ffmpeg: "Write the SVG sources and synth definitions as specified, and commit simple placeholder exports … so the game loads and every test passes." The synth definition itself needs no ffmpeg (it is pure Go, like an SVG source needs no Inkscape); only the final OGG encode needs ffmpeg, and task 4 shipped a real placeholder OGG for `bristlecone_grumble` under the same sandbox constraint. "ffmpeg isn't available" excuses a missing *real* export, not skipping the deliverable outright. Fix: add the `crabGrumble` synth definition and catalog entry, update `catalog_test.go`'s want list to 23 sound effects including `sfx/crab_grumble.ogg`, and commit a placeholder `assets/audio/sfx/crab_grumble.ogg` (any valid, loadable placeholder, per Decision 14) for the user to replace with a real `make audio` export later.

Task 6 is not ticked. Both fixes are narrowly scoped (a tile-id edit in one `.tmj` and a new sfx definition plus placeholder asset) and do not require touching the Crab's combat script, its entity wrapper, or any of the tests above.

Re-check (58f103d):

- Resolved: all 260 solid cells of `shell_grotto.tmj` are now ground gid 14 (`wall`). With biome `grotto` they render through `sceneryKey` as `tile/outdoor/59` (`cliff_face`), and the new test `TestShellGrotto_EverySolidCellIsAWallNotARoofSoItRendersAsRockNotShingles` guards it.
- Resolved: `crabGrumble` is in `tools/audio/synth/sfx.go` and its catalog, `catalog_test.go` lists 23 sfx, and `assets/audio/sfx/crab_grumble.ogg` is committed. No game code plays `grub_grumble` or `bristlecone_grumble`. The spec only lists the grumble in the "Art and audio per PR" table and never says it is played, so not wiring it in is fine.
- 🔴 New, the same off-by-one as the walls: all 428 open floor cells of `shell_grotto.tmj` carry ground gid 3 (tile id 2, `water_1`, the animated sea tile). The Glow Cave floor uses gid 2 (`path`). `drawTileLayer` → `sceneryKey("water_1")` gives `tile/outdoor/6..8`, so the whole Grotto floor (entrance, locking room, passage, boss room) draws as animated open water, the same tile as Pebble Beach's sea row. The child walks on what looks like the sea, and the step room's `water_2`/`water_3` decor can't be told apart from the rest, so there is no distinct "shallow-water room" as the task asks. Fix: change the open floor's ground from gid 3 to a floor tile. Gid 2 (`path`) matches the Glow Cave. If the dirt `tile/outdoor/4` looks wrong in a grotto, add `"grotto"` to the cave branch of `sceneryKey`'s `path` case. Keep the water only in `step_room`. Add a check next to the wall test: every open cell outside `step_room` has a non-water ground type. It must fail on the current map.

Re-check (780ba2c): resolved. Ground layer is now 260 `wall` (gid 14), 332 `path` (gid 2) and 96 `water_1` (gid 3). Every water cell is inside `step_room` (cols 20..27, rows 2..13), and `water_2`/`water_3` decor sits on rows 3..12 there. The step room is fully walkable (collision 0) and its three step tiles sit on open water cells. With biome `grotto`, `path` renders as `tile/cave/0..2`, the same as the Glow Cave floor. Collision is only gid 12 (`solid`) and `above` is empty, so nothing else is mis-typed. The merged table test fails both ways: on the pre-fix map (332 open cells outside the step room flagged) and with the walls swapped back to `roof`. The unit-test gate and test-integrity both pass. Task 6 is ticked.

## Validation: 7. Buzzy Bee enemy (`fly_wave` behaviour, 1 hp).

Checks out. `internal/combat/flywave.go` adds the `fly_wave` behaviour (idle until `FlyWaveNoticeRange`, telegraph, one lazy sine-wave pass toward where the critter stood, hurting with `bodyHazard` only during `Attack`, then `Recover` before winding up again), wired into `NewBehaviour` and `EnemyDef.validate()` alongside `hop_toward`/`charge`/`puff`/`roll`. `internal/combat/flywave_test.go`'s `TestFlyWave_IdlesUntilNearThenFliesInALazyWaveAndNeverHurtsBeforeTheTelegraph` exercises `beeDef()` (speed 24, telegraph 0.6 s) with a fake clock: no hazard out of notice range or during the 0.6 s telegraph, a hazard on every `Attack` tick (including the final late step that lands exactly on the target line), and `Recover` with no move/hazard before a fresh wind-up. Hand-checked the quarter/half/three-quarter-cycle sway values independently (sin formula at speed 24, run 2 s, amplitude 8) — they match the test's literals, so the test isn't tautological. `behaviour_test.go`'s shared `TestBehaviour_NoHazardBeforeTheTelegraphHasRun` table and the rejection table both gained an additive `beeDef()`/`fly_wave` row; `test-integrity.sh` confirms nothing existing was weakened.

Decision 17 (fly_wave does not implement `Blockable`, slides on walls like `hop_toward`/`puff`) resolves the Unknown that named this task, and the Unknown bullet was removed from `## Unknowns` in the same commit.

Deferring the `enemies.json` entry, sprite and ART-BIBLE row to task 8 matches the Rolling Pinecone precedent exactly: task 3 (09388d4, 71f44f1) added only the `roll` behaviour and the `Vulnerable` hook, with `pineconeDef()` (`HP: 2`) living solely in `internal/combat/roll_test.go`; the `assets/data/enemies.json` entry (`"hp": 2`, sprite, drops) and the SVG/ART-BIBLE row landed in task 4 (d23feab), the map task. Task 7 follows the same shape: `beeDef()` (`HP: 1`) lives in `internal/combat/behaviour_test.go` for the unit test, and task 8's "Art and audio per PR" table row (`enemies/buzzy_bee.svg`) plus its map/registration work is where the real `enemies.json` row, sprite and ART-BIBLE row belong. The "1 hp" requirement is satisfied for this task's scope by the behaviour-level `EnemyDef` used in the test; it will be carried into the real content file in task 8.

`go test ./internal/combat/...` and `bash ~/.claude/hooks/run-unit-tests.sh --force` both pass; `test-integrity.sh` is clean. Task 7 is ticked.
