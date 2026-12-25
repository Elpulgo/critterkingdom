# v2 parity checklist: everything v1 does, and whether v2 does it too

[v2](../v2/README.md) may replace v1 once a child can do in it all that they can do in
v1. This list has a row for every map, character, quest and item of the game, and for
everything the [README](../README.md) says that v1 does. It was written from v1's docs,
data and tests, not by playing.

- **v1** says what v1 does.
- **v2 now** starts with one of four statuses:
  - **works**: v2 does it too. Where it looks or feels a little different, the row says how.
  - **missing**: v2 does not do it, or only a part of it. The row names the
    [task](#the-tasks) that adds it.
  - **differs (accepted)**: v2 does it in another way, and it was decided that this is fine.
    The row says what v2 does instead and what is lost. A difference found later is
    **missing** until that is decided for it too.
  - **waiting for #143**: it needs sound, which v2 does not have.
- **How it is checked** names the test in `v2/` that guards it, or says "by hand".
- **Checked on the tablet** is for the person who plays both versions. Nobody has yet.

[`parityChecklist.test.ts`](../v2/tools/content/parityChecklist.test.ts) fails when a map,
character, quest or item of the game has no row under its own heading.

## Maps

Every map can be opened and walked in v2. A row that names a task misses some of its look,
or the rooms that lock.

| Map | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| `village` | The start: four villagers, a pond, the Big Tree, and ways to the house, the meadow and the tree roots | missing: task 6 (the Big Tree never wakes up) | `tools/content/shippedMaps.test.ts`, `src/app/travelPlay.test.ts` |  |
| `house` | A bed, a table, a shelf, a rug and four places for stickers on the wall | missing: task 2, task 3, task 5, task 7, task 21 (the furniture and the empty places for stickers are invisible, but the bed and the places work) | `tools/content/shippedMaps.test.ts`, `src/app/travelPlay.test.ts` |  |
| `meadow` | The Beaver Woodcutter, five enemies, a pond, and the closed ways to the glow cave and the woods | missing: task 7 (it looks like the village) | `tools/content/shippedMaps.test.ts`, `src/app/travelPlay.test.ts`, `tools/content/meadowGates.test.ts` |  |
| `woods` | The snippers, two thistle beasts, a bramble, shallow water and wild critters | works | `tools/content/shippedMaps.test.ts`, `src/app/travelPlay.test.ts` |  |
| `bramble_thicket` | Four rooms, a block puzzle, a checkpoint and the Bristlecone | missing: task 7, task 8, task 9, task 20 | `tools/content/shippedMaps.test.ts`, `src/app/travelPlay.test.ts` |  |
| `pebble_beach` | A sign, wild critters of the beach and the way to the shell grotto | missing: task 2, task 5, task 7 (the sand is drawn as grass, and the sign and the rocks are invisible) | `tools/content/shippedMaps.test.ts`, `src/app/travelPlay.test.ts` |  |
| `shell_grotto` | Dark. Four rooms, a step tile puzzle, a checkpoint and the Cranky Crab | missing: task 3, task 7, task 8, task 9, task 20 | `tools/content/shippedMaps.test.ts`, `src/app/travelPlay.test.ts` |  |
| `tree_roots` | Four rooms, a block puzzle, a key door, a checkpoint and Queen Grumblebee | missing: task 3, task 7, task 20 | `tools/content/shippedMaps.test.ts`, `src/app/travelPlay.test.ts` |  |
| `glow_cave` | Dark. Five rooms, a block, a heart in a pot, a checkpoint and the Grumbling Grub | missing: task 3, task 7, task 8, task 9, task 20 | `tools/content/shippedMaps.test.ts`, `src/app/travelPlay.test.ts` |  |
| `grubroom` | A room with only the Grumbling Grub, for trying the fight | missing: task 3, task 7 | `tools/content/shippedMaps.test.ts`, `src/app/fightPlay.test.ts` |  |
| `bristleconeroom` | A room with only the Bristlecone, for trying the fight | missing: task 3, task 7 | `tools/content/shippedMaps.test.ts`, `src/app/fightPlay.test.ts` |  |
| `crabroom` | A room with only the Cranky Crab, for trying the fight | missing: task 3, task 7 | `tools/content/shippedMaps.test.ts`, `src/app/fightPlay.test.ts` |  |
| `queenroom` | A room with only Queen Grumblebee, for trying the fight | missing: task 3, task 7 | `tools/content/shippedMaps.test.ts`, `src/app/fightPlay.test.ts` |  |
| `testroom` | A test map: three enemies, two pots and a Big Petal | works | `tools/content/shippedMaps.test.ts` |  |
| `dark_test` | A test map: a dark room | works | `tools/content/shippedMaps.test.ts` |  |
| `gate_test` | A test map: the snippers and a bramble, the splash boots and shallow water | works | `tools/content/shippedMaps.test.ts` |  |
| `puzzle_test` | A test map: one room for each kind of puzzle | works | `tools/content/shippedMaps.test.ts` |  |

## Villagers

| Villager | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| `baker_badger` | In the village. Gives Berry Pie and Slimes in the Berry Patch | works | `src/app/talkContent.test.ts`, `tools/content/shippedModels.test.ts` |  |
| `grandma_hedgehog` | In the village. Gives The Missing Hat | works | `src/rules/session/talkRules.test.ts`, `tools/content/shippedModels.test.ts` |  |
| `mayor_owl` | In the village. Gives The Sleepy Tree | works | `src/app/talk.test.ts`, `src/rules/session/talkRules.test.ts`, `tools/content/shippedModels.test.ts` |  |
| `pip_mouse` | In the village. Gives Scared Little Mouse | works | `src/app/talkContent.test.ts`, `tools/content/shippedModels.test.ts` |  |
| `beaver_woodcutter` | In the meadow. Gives Fix the Bridge | works | `src/app/questPlay.test.ts`, `tools/content/shippedModels.test.ts` |  |

## Quests

| Quest | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| `berry_pie` | Pick five berries and talk to Baker Badger. Gives a cookie and a sticker | works | `src/rules/session/session.test.ts`, by hand |  |
| `fix_bridge` | Bring three planks to the Beaver Woodcutter, who opens the way to the woods | works | `src/app/questPlay.test.ts`, `tools/content/meadowGates.test.ts` |  |
| `missing_hat` | Find Grandma's hat in the meadow and bring it back. Gives a cookie and a sticker | works | `src/rules/session/session.test.ts`, `src/rules/session/talkRules.test.ts`, by hand |  |
| `scared_mouse` | Befriend a firefly and visit Pip Mouse with it at night. Gives a cookie and a sticker | works | `src/app/befriendPlay.test.ts` (up to the firefly), by hand |  |
| `slimes_in_the_berry_patch` | Defeat three sulky slimes and talk to Baker Badger. Gives a cookie and a sticker | works | `src/app/fightPlay.test.ts` (up to the last talk), by hand |  |
| `sleepy_tree` | The main quest: bring Mayor Owl a glow seed from each of the four bosses. The Big Tree wakes up. Gives the leaf crown and a sticker | missing: task 6 (the tree stays asleep) | `src/app/fightPlay.test.ts`, `src/rules/session/talkRules.test.ts`, by hand until task 18 plays it to the end |  |

## Items

| Item | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| `berry` | Lies in the meadow and is dropped by enemies. For Berry Pie, and for feeding a boss | works | `src/rules/session/session.test.ts`, `src/app/fightPlay.test.ts` |  |
| `cookie` | A quest reward | works | `src/rules/session/session.test.ts` |  |
| `nut` | A snack that some wild critters like. It is only offered in Snack Time | works | `src/rules/critter/snackTime.test.ts` |  |
| `key` | Opens one key door and is used up | works | `src/app/actors.test.ts`, `src/app/sessionPieces.test.ts` |  |
| `plank` | Three lie in the meadow, for Fix the Bridge | works | `src/app/questPlay.test.ts` |  |
| `grandmas_hat` | Lies in the meadow, for Grandma. It is a hat to wear until it is handed over | works | `src/app/backpack.test.ts`, `src/render/models/hats.test.ts` |  |
| `glow_seed` | One from each boss, for The Sleepy Tree | works | `src/app/fightPlay.test.ts` |  |
| `glow_hat` | A hat from the Grumbling Grub | works | `src/app/fightPlay.test.ts`, `src/render/models/hats.test.ts` |  |
| `leaf_crown` | A hat from The Sleepy Tree | works | `src/render/models/hats.test.ts` |  |
| `big_petal` | Makes room for one petal more. From the Cranky Crab and Queen Grumblebee | works | `src/app/fightPlay.test.ts` |  |
| `snippers` | Cut brambles, and are not used up. They lie in the woods | works | `src/app/actors.test.ts` |  |
| `splash_boots` | Open shallow water. From the Bristlecone | works | `src/app/actors.test.ts`, `src/app/fightPlay.test.ts` |  |
| `lantern` | Opens the glow cave, but nothing in the game gives it | works. Nothing gives it here either | `tools/content/meadowGates.test.ts` |  |

## Weapons

| Weapon | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| `stick` | What every critter has from the start | works | `src/rules/combat/weapons.test.ts`, `src/app/fight.test.ts` |  |
| `sturdy_stick` | From the Grumbling Grub. Hits harder than the stick | works | `src/app/fight.test.ts`, `src/app/fightPlay.test.ts` |  |
| `sparkle_wand` | From the Cranky Crab. Shoots a slow sparkle that hits the first enemy or boss it meets | works | `src/app/fight.test.ts`, `src/rules/combat/sparkle.test.ts` |  |
| The weapon in use | Always the one won last | works. A weapon won is in use at once, and the player can also choose one in the backpack | `src/app/backpack.test.ts`, `src/app/fightPlay.test.ts` |  |

## Enemies

That they sleep in Peaceful mode has a row under [Settings](#settings).

| Enemy | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| `sulky_slime` | Hops at the critter | works | `src/rules/combat/hop.test.ts`, `src/app/fight.test.ts` |  |
| `thistle_beast` | Shakes, and charges in a straight line | works | `src/rules/combat/charge.test.ts`, `src/app/actors.test.ts` |  |
| `grumpy_mushroom` | Stands still and puffs spores | works | `src/rules/combat/puff.test.ts`, `src/app/actors.test.ts` |  |
| `rolling_pinecone` | Rolls in a straight line, and can only be hit while it is dizzy | works | `src/rules/combat/roll.test.ts`, `src/app/actors.test.ts` |  |
| `buzzy_bee` | Sways through the air at the critter | works | `src/rules/combat/flywave.test.ts` |  |

## Bosses

| Boss | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| `grumbling_grub` | In the glow cave. Rolls, spits glow-blobs and sulks. Gives a glow seed, the glow hat and the sturdy stick | works | `src/rules/combat/grub.test.ts`, `src/app/fightPlay.test.ts` |  |
| `bristlecone` | In the bramble thicket. Rolls and sheds pinecones. Gives a glow seed and the splash boots | works | `src/rules/combat/bristlecone.test.ts`, `src/app/fightPlay.test.ts` |  |
| `cranky_crab` | In the shell grotto. Scuttles and spits bubbles. Gives a glow seed, a Big Petal and the sparkle wand | works | `src/rules/combat/crankyCrab.test.ts`, `src/app/fightPlay.test.ts` |  |
| `queen_grumblebee` | In the tree roots. Flies and spits honey. Gives a glow seed and a Big Petal | works | `src/rules/combat/queenGrumblebee.test.ts`, `src/app/fightPlay.test.ts` |  |

## Wild critter species

Each one shows up in its place, likes one snack and has a sticker. How they are befriended
is under [Wild critters](#wild-critters).

| Wild critter | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| `firefly` | At the pond, only at night. Likes berries | works | `src/app/befriendPlay.test.ts`, `tools/content/shippedModels.test.ts` |  |
| `frog` | At the pond. Likes cookies | works | `tools/content/shippedModels.test.ts`, by hand |  |
| `dragonfly` | At the pond. Likes cookies | works | `tools/content/shippedModels.test.ts`, by hand |  |
| `snail` | In the meadow. Likes berries | works | `tools/content/shippedModels.test.ts`, by hand |  |
| `bird` | In the meadow. Likes berries | works | `tools/content/shippedModels.test.ts`, by hand |  |
| `squirrel` | In the meadow, rare. Likes cookies | works | `tools/content/shippedModels.test.ts`, by hand |  |
| `butterfly` | In the meadow. Likes berries | works | `tools/content/shippedModels.test.ts`, by hand |  |
| `ladybug` | In the meadow. Likes nuts | works | `tools/content/shippedModels.test.ts`, by hand |  |
| `caterpillar` | In the woods. Likes berries | works | `tools/content/shippedModels.test.ts`, by hand |  |
| `fawn` | In the woods, rare. Likes nuts | works | `tools/content/shippedModels.test.ts`, by hand |  |
| `raccoon` | In the woods. Likes cookies | works | `tools/content/shippedModels.test.ts`, by hand |  |
| `turtle` | On the beach. Likes berries | works | `tools/content/shippedModels.test.ts`, by hand |  |
| `seal` | On the beach, rare. Likes cookies | works | `tools/content/shippedModels.test.ts`, by hand |  |
| `bat` | In the glow cave. Likes berries | works | `tools/content/shippedModels.test.ts`, by hand |  |
| `mole` | In the glow cave. Likes nuts | works | `tools/content/shippedModels.test.ts`, by hand |  |

## Playable critters

Each one has four coats to choose from.

| Playable critter | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| `fox` | The first choice, and the critter of a game without a title | works | `src/render/models/roster.test.ts`, `src/render/models/characterModel.test.ts` |  |
| `bunny` | A bunny | missing: task 16 (it does not move for a swing, a hit or a nap) | `tools/content/shippedModels.test.ts`, `src/render/models/roster.test.ts` |  |
| `hedgehog` | A hedgehog | missing: task 16 (it does not move for a swing, a hit or a nap) | `tools/content/shippedModels.test.ts`, `src/render/models/roster.test.ts` |  |
| `horse` | A horse | missing: task 16 (it does not move for a swing, a hit or a nap) | `tools/content/shippedModels.test.ts`, `src/render/models/roster.test.ts` |  |
| `pony` | A pony | missing: task 16 (it does not move for a swing, a hit or a nap) | `tools/content/shippedModels.test.ts`, `src/render/models/roster.test.ts` |  |
| `doll_dancer` | A dancing doll | missing: task 16 (it does not move for a swing, a hit or a nap) | `tools/content/shippedModels.test.ts`, `src/render/models/roster.test.ts` |  |
| `doll_explorer` | An exploring doll | missing: task 16 (it does not move for a swing, a hit or a nap) | `tools/content/shippedModels.test.ts`, `src/render/models/roster.test.ts` |  |
| `doll_star` | A star doll | missing: task 16 (it does not move for a swing, a hit or a nap) | `tools/content/shippedModels.test.ts`, `src/render/models/roster.test.ts` |  |
| `emberpup` | A fire puppy | missing: task 16 (it does not move for a swing, a hit or a nap) | `tools/content/shippedModels.test.ts`, `src/render/models/roster.test.ts` |  |
| `leafling` | A leaf critter | missing: task 16 (it does not move for a swing, a hit or a nap) | `tools/content/shippedModels.test.ts`, `src/render/models/roster.test.ts` |  |
| `puddlefin` | A water critter | missing: task 16 (it does not move for a swing, a hit or a nap) | `tools/content/shippedModels.test.ts`, `src/render/models/roster.test.ts` |  |
| `zapbug` | A lightning bug | missing: task 16 (it does not move for a swing, a hit or a nap) | `tools/content/shippedModels.test.ts`, `src/render/models/roster.test.ts` |  |

## Controls

### Walking and buttons

| What | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| Tap to walk | The critter walks where the player taps or clicks, around what is in the way | works | `src/rules/world/pointerWalk.test.ts`, `src/app/input/input.test.ts` |  |
| Hold and lead | The critter follows a finger or a mouse button that is held | works | `src/rules/world/pointerWalk.test.ts`, `src/rules/input/pointers.test.ts` |  |
| Tap something solid | It walks as near as it can get | works | `src/rules/world/pointerWalk.test.ts` |  |
| Tap a villager | It walks up and talks | works | `src/app/actors.test.ts` |  |
| Tap an enemy | It walks up and swings until the enemy is defeated | works | `src/app/actors.test.ts` |  |
| The touch pad | Drag on the left half of the screen, when it is chosen in the settings or with `?pad=1` | works | `src/rules/input/pointers.test.ts`, `src/app/settings.test.ts` |  |
| Paw and backpack buttons | At the bottom right and the top right | works. The paw button is there from the start, not only after the first touch | `src/ui/hud.test.ts` |  |
| Keyboard | Arrows or WASD walk, Space, Enter or E is paw, Esc or Tab opens the backpack | works | `src/rules/input/keyboard.test.ts`, `src/app/input/input.test.ts` |  |
| Gamepad | The stick or d-pad walks, A is paw, Start or Y opens the backpack | works | `src/rules/input/gamepad.test.ts`, `src/app/input/input.test.ts` |  |
| The gear button | Opens the settings | works | `src/ui/hud.test.ts`, by hand |  |
| The debug overlay | F3 shows and hides it in a debug build | works. `?debug` in the address shows it for the whole run, instead of a key | `src/app/settings.test.ts` |  |

### Menus without a finger or a mouse

In v2 these screens are parts of the web page: a finger, a mouse, or Tab with Enter or Space
works in all of them. The mini-games and conversations do work as in v1.

| What | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| Title | Move steps a highlight through the buttons and Paw presses it, with keys or a gamepad. Esc, Tab, Start and Y go one screen back | differs (accepted). It takes a finger, a mouse, or Tab with Enter or Space, and the arrow on the screen goes back. The arrow keys, Esc and a gamepad do nothing, so a child with only a gamepad cannot get past the title | by hand |  |
| Backpack and sticker picker | Move and Paw choose, with keys or a gamepad. The menu buttons close | differs (accepted). They take a finger, a mouse, or Tab with Enter or Space, and Esc closes them. The arrow keys and a gamepad do nothing, so a gamepad can open the backpack but not close it | by hand |  |
| Conversations, celebrations and mini-games | Move and Paw choose, with keys or a gamepad | works | `src/rules/ui/dialogueBox.test.ts`, `src/rules/minigame/snackRound.test.ts`, `src/rules/minigame/bounceRound.test.ts` |  |

### Title and new critter

| What | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| Title by tap or click | Continue, the three slots, a new critter and the flags for the language | works | `src/ui/titleView.test.ts`, `src/rules/title/title.test.ts` |  |
| A new critter | Choose one of twelve critters, one of its four coats and a name | works | `src/app/titleFlow.test.ts`, `src/rules/title/title.test.ts` |  |
| Type a name | At most 12 letters, and an empty name becomes Pip | works. The name is typed on the screen itself, not in a box of the browser | `src/rules/avatar/avatar.test.ts`, by hand |  |

### Paw

| What | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| What paw does first | A villager, an item or a wild critter in front comes before a puzzle piece, a sticker place, the bed and a swing | works | `src/app/actors.test.ts` |  |
| Talk | To the villager in front | works | `src/app/actors.test.ts`, `src/app/talk.test.ts` |  |
| Pick up | The item in front. Walking onto it works too | works | `src/app/actors.test.ts` |  |
| Push a block | One cell with paw, or by walking into it for 0.3 seconds | works | `src/app/actors.test.ts`, `src/rules/world/puzzle.test.ts` |  |
| Light mushrooms | In the order of the painting | works | `src/app/actors.test.ts`, `src/rules/world/puzzle.test.ts` |  |
| Step tiles | Walk onto them in order | works | `src/app/actors.test.ts`, `src/rules/world/puzzle.test.ts` |  |
| Key door | Paw opens it for one key | works | `src/app/actors.test.ts`, `src/rules/world/puzzle.test.ts` |  |
| Lift a pot | What it hid lies on its cell | works | `src/app/actors.test.ts`, `src/rules/world/pots.test.ts` |  |
| Carry and throw a pot | The critter carries the pot over its head, and the next paw throws it. It breaks where it lands | missing: task 11 (a lifted pot disappears) | by hand |  |
| Put up a sticker | Paw at a place on the wall opens the sticker picker | works | `src/app/decorate.test.ts`, `src/ui/stickerPickerView.test.ts` |  |
| The empty place on the wall | A faint dashed square shows where a sticker can go | missing: task 21 (an empty place shows nothing) | by hand |  |
| Sleep in the bed | Day becomes night, and night becomes day | works | `src/app/actors.test.ts`, `src/app/befriendPlay.test.ts` |  |
| The fade between day and night | The night comes and goes softly in 0.4 seconds | missing: task 15 (it is sudden) | by hand |  |
| Swing | Turns to the nearest enemy a little ahead, and never hits a villager | works | `src/app/actors.test.ts`, `src/app/fight.test.ts` |  |
| Pet the companion | Paw at the companion gives hearts | missing: task 12 (paw swings instead) | by hand |  |

### Hits and sparkles

| What | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| A hit | The enemy flashes white with a pop of dots, and everything waits a moment | works | `src/app/fight.test.ts`, `src/render/world/effects.test.ts` |  |
| A defeat | The enemy poofs into flowers and hearts and runs off smiling | works | `src/app/fight.test.ts`, `src/render/world/effects.test.ts` |  |
| A lost petal | The critter blinks white | works | `src/render/models/characterModel.test.ts`, `src/app/fight.test.ts` |  |
| Nothing scary | No red flash, no shaking and no flashing screen | works | by hand |  |
| Picking up | A ring of sparkles for an item, little hearts for a heart | works | `src/render/world/effects.test.ts`, by hand |  |
| A fed boss | Hearts and sparkles | works | `src/app/fightPlay.test.ts`, by hand |  |
| A befriended wild critter | Hearts and sparkles as the mini-game closes | works. One heart shows over the critter for a second, without sparkles | `src/app/befriend.test.ts` |  |
| Going to another map | The old picture dissolves into the new one in 0.4 seconds | works. The picture fades to cream and back, 0.2 seconds each way | `src/rules/world/transition.test.ts`, `src/app/travel.test.ts` |  |

### Backpack and quest tracker

| What | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| Items | No page shows them, only the hats | works. v2 shows everything that the critter carries, with a count | `src/app/backpack.test.ts`, `src/ui/backpackView.test.ts` |  |
| The quest page | A row for each quest that was started, also a finished one, with a check on each step done | differs (accepted). There is no quest page. The tracker on the screen shows the next step of each quest under way, and finished quests are not listed anywhere | `src/rules/ui/tracker.test.ts` |  |
| The hats page | A page of its own for choosing a hat | differs (accepted). The hats are among the other things in the backpack, and a tap puts one on or takes it off | `src/app/backpack.test.ts` |  |
| The Sticker Book | A page with every wild critter, where a companion is chosen | works | `src/ui/stickerBookView.test.ts`, `src/app/stickerBook.test.ts` |  |
| Closing | With the close button or a tap outside | works | `src/ui/backpackView.test.ts` |  |
| The quest tracker | The next step of each quest under way, with a count such as 2/5 | works | `src/rules/ui/tracker.test.ts`, `src/ui/hud.test.ts` |  |
| Bringing things to a villager | Handed over in one go, and only when the critter has all of them | works | `src/rules/session/session.test.ts` |  |
| The celebration | Confetti, the happy giver and the reward. A tap or paw goes on | works | `src/app/celebrate.test.ts`, `src/ui/celebrationView.test.ts` |  |

## Settings

| What | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| Four picture buttons | Sound, reading aloud, controls and Peaceful mode. One that is off is grey with a red slash | works | `src/ui/settingsView.test.ts` |  |
| The sound button | Turns music and sound effects off and on | waiting for #143. The choice is kept, but there is no sound to turn off | by hand |  |
| The read-aloud button | Only keeps the choice (#44) | waiting for #143. It only keeps the choice too | `src/ui/settingsView.test.ts` |  |
| The controls button | Switches between tapping and the touch pad at once | works | `src/app/liveSettings.test.ts` |  |
| Peaceful mode | All enemies sleep at once, also on later maps, and a fighting boss turns hungry. Turned off, the enemies wake up | missing: task 10 (the choice is kept, but does nothing) | by hand |  |
| Peaceful in the address | `?peaceful=1` turns it on for one run | differs (accepted). The address cannot turn it on. The Peaceful button above does the same once task 10 is done, but its choice is kept on the device and not for one run only | by hand |  |
| Move and Paw | Move steps a highlight through the buttons and Paw switches, with keys or a gamepad | differs (accepted). It takes a finger, a mouse, or Tab with Enter or Space. The arrow keys and a gamepad do nothing | by hand |  |
| Closing | With the red cross, a tap outside, Esc, Tab, Start or Y | differs (accepted). The cross, a tap outside and Esc work. Tab goes to the next button instead, and Start and Y do nothing, so a gamepad cannot close it | `src/ui/settingsView.test.ts` |  |
| Kept on the device | Stored at every change, for all three slots | works | `src/app/liveSettings.test.ts`, `src/rules/settings/preferences.test.ts` |  |
| A choice that cannot be read or stored | The defaults are used, and a new choice lasts until the game closes | works | `src/app/liveSettings.test.ts`, `src/rules/settings/preferences.test.ts` |  |

## Age presets

| What | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| Who is playing? | A slot asks once, the world waits, and it cannot be closed without a pick | works | `src/app/preset.test.ts`, `src/ui/presetPickerView.test.ts` |  |
| Move and Paw | Move steps left and right and Paw picks, with keys or a gamepad | differs (accepted). It takes a finger, a mouse, or Tab with Enter or Space. The arrow keys and a gamepad do nothing, so a child with only a gamepad cannot pick an age | by hand |  |
| Kept in the slot | Each slot has its own pick | works | `src/app/preset.test.ts` |  |
| In the address | `?preset=` skips the question and replaces the pick | works | `src/app/preset.test.ts` |  |
| Gentler enemies | Little Explorer has slower enemies and bosses, and leaves some enemies out | works | `src/app/fight.test.ts`, `src/app/fightPlay.test.ts`, `src/rules/combat/enemies.test.ts` |  |
| The helper arrow | On for Little Explorer and off for Explorer. `?arrow=` wins over both | works | `src/app/preset.test.ts`, `src/app/guideArrow.test.ts` |  |
| The arrow to another map | Points at the way out when the goal is on another map | missing: task 14 (the arrow is hidden then) | by hand |  |
| Tap to walk | Little Explorer always starts with tapping, not the touch pad | works | `src/app/preset.test.ts`, `src/rules/preset/preset.test.ts` |  |
| Hints | More for Little Explorer, but nothing reads this yet | works. Nothing reads it here either | `src/rules/preset/preset.test.ts` |  |

## Saving

| What | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| Three slots | Each slot is a game of its own | works | `src/rules/save/slots.test.ts`, `src/rules/title/title.test.ts` |  |
| Continue | Opens the slot played last, or else the first one with a game | works | `src/rules/title/title.test.ts` |  |
| A slot in the address | `?slot=2` picks the slot when the title is skipped | differs (accepted). The slot is picked on the title. With `?title=0` the game always opens the slot played last, and the address cannot name another | by hand |  |
| When it saves | After each quest step, when a quest is accepted, on a new sticker, on another map and when the age is picked | works | `src/rules/session/session.test.ts`, `src/app/travelPlay.test.ts`, `src/app/preset.test.ts` |  |
| What is saved | The map and place, quests, inventory, picked up items, solved puzzles, opened doors and the age preset | works | `src/rules/save/save.test.ts`, `src/rules/session/sessionState.test.ts`, `src/app/save/saving.test.ts` |  |
| What is not saved | The time of day, petals, enemies, wild critters and unsolved puzzles | works | by hand |  |
| A new critter | Is saved as soon as it has a name | works | `src/rules/title/title.test.ts`, `src/app/titleFlow.test.ts` |  |
| Language and last slot | Kept on the device | works | `src/rules/save/settings.test.ts`, `src/app/settingsScreen.test.ts` |  |
| A map in the address | `?map=` starts there with the quests and things of the slot | works | `src/app/save/saving.test.ts` |  |
| A slot that cannot be read | The title shows it, but it cannot be picked | works | `src/ui/titleView.test.ts`, `src/rules/title/title.test.ts` |  |
| A broken save | A copy is kept before a new game starts in the slot | works | `src/app/save/saving.test.ts`, `src/rules/save/playthrough.test.ts` |  |
| A save from a newer game | Is left alone | works | `src/app/save/saving.test.ts`, `src/rules/save/playthrough.test.ts` |  |
| Blocked storage | The game keeps its saves in memory until it closes | works | by hand |  |
| Games from v1 | v1 keeps its own saves | works. v2 goes on from a v1 save and leaves it as it was | `src/rules/save/v1Fallback.test.ts`, `src/app/save/localStorageStore.test.ts` |  |

## Wild critters

| What | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| Where they show up | In their zones, by day or by night. Some are rare and sparkle | works | `src/app/wildlife.test.ts`, `src/rules/critter/spawner.test.ts`, `src/rules/critter/conditions.test.ts` |  |
| Snack Time | Paw at a new critter offers three snacks, with three tries. The one it likes befriends it and gives its sticker | works | `src/rules/minigame/snackRound.test.ts`, `src/ui/snackView.test.ts`, `src/app/befriend.test.ts` |  |
| A wrong snack | The critter giggles. After three it hops off, and its place is filled again later | works | `src/rules/minigame/snackRound.test.ts`, `src/app/befriend.test.ts`, `src/rules/critter/spawner.test.ts` |  |
| Snacks are free | Nothing leaves the backpack | works | `src/app/befriend.test.ts`, by hand |  |
| Follow the Bounce | Paw at a befriended critter plays it: repeat three bounces of three flowers | works | `src/rules/minigame/bounceRound.test.ts`, `src/ui/bounceView.test.ts` |  |
| A wrong flower | The same order is shown again, as often as it takes | works | `src/rules/minigame/bounceRound.test.ts` |  |
| Leaving Follow the Bounce | Esc, Tab, Start or Y leaves, and nothing changes | works | `src/rules/minigame/bounceRound.test.ts`, `src/app/befriend.test.ts` |  |
| Winning again | Gives hearts only, and counts for a quest | works | `src/app/befriend.test.ts` |  |
| The world waits | Everything stands still behind a mini-game, and behind the backpack too | differs (accepted). Only the fight waits, behind every screen, so nothing can hurt the critter. Villagers and wild critters walk on. A walk that began before the backpack opened goes on, and the critter can pick things up on the way. If it ends at a villager or a wild critter, no conversation or mini-game opens | by hand |  |
| The companion follows | One befriended critter walks behind the player's | works | `src/app/companion.test.ts`, `src/rules/entity/follower.test.ts` |  |
| The companion in a fight | Nips the nearest enemy and cheers a win | missing: task 12 | by hand |  |
| The companion in the dark | A firefly lights up a dark map | missing: task 13 (it does open the way into the glow cave) | by hand |  |

## Petals, gates and rooms

| What | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| Petals and hearts | Three petals, a heart gives one back, and they grow back slowly outside a fight | works | `src/rules/combat/regrowth.test.ts`, `src/app/fight.test.ts`, `src/app/actors.test.ts` |  |
| The nap | Without petals the critter naps and wakes with all of them. Nothing is lost | works | `src/app/fight.test.ts`, `src/app/actors.test.ts` |  |
| Waking at a checkpoint | The critter wakes at the last checkpoint it touched | works | `src/app/fight.test.ts` |  |
| The checkpoint's sunflower | A big sunflower shows where a checkpoint is | missing: task 20 (the checkpoints work, but are invisible in the four dungeons) | by hand |  |
| Rooms that lock | The doors shut while enemies are left, and open when all are defeated | missing: task 8, task 9 (the doors stay open and are not drawn) | by hand |  |
| Feeding a boss | Paw at a boss without stars feeds it, and it becomes a friend | works | `src/app/fightPlay.test.ts`, `src/app/actors.test.ts` |  |
| Light and quest gates | A firefly or a lantern opens the glow cave, and Fix the Bridge opens the woods | works | `src/rules/world/gates.test.ts`, `tools/content/meadowGates.test.ts` |  |
| Brambles and shallow water | The snippers cut a bramble for good, and the splash boots open shallow water | works | `src/app/actors.test.ts` |  |
| Dark maps | Light around the critter and at lit mushrooms | works | `src/rules/world/lights.test.ts` |  |

## Sound

v2 is silent. All of this is in #143.

| What | v1 | v2 now | How it is checked | Checked on the tablet |
|---|---|---|---|---|
| Music | A track for each kind of place, and one for bosses | waiting for #143 | by hand |  |
| Sound effects | Pops, chimes, the wand, a soft "oof", taps on buttons, the notes of the flowers and the doors of rooms | waiting for #143 | by hand |  |
| The fanfare | Plays when a quest is finished | waiting for #143 | by hand |  |
| Voices | Villagers blip as they talk | waiting for #143 | by hand |  |
| Reading aloud | Not in v1 either, which only has the button for it (#44) | waiting for #143 | by hand |  |

## The tasks

The numbers in the rows above are the tasks of #145:

| Task | What it adds |
|---|---|
| 2 | Sand and indoor floor as ground of their own |
| 3 | Raised walls in rooms and caves |
| 5 | Models for the bed, the table, the shelf, the rug, the sign and the rocks of the beach |
| 6 | The Big Tree awake |
| 7 | A look of its own for every kind of place |
| 8 | Rooms that lock |
| 9 | The doors of those rooms |
| 10 | Peaceful mode |
| 11 | Carrying and throwing a pot |
| 12 | The companion's help in a fight, and petting it |
| 13 | The companion's light |
| 14 | The guide arrow to another map |
| 15 | The fade between day and night |
| 16 | Animations for every playable critter |
| 18 | A test that plays The Sleepy Tree from start to end |
| 20 | The sunflower at a checkpoint |
| 21 | The mark of an empty place for a sticker |
