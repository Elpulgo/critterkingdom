# Critter Kingdom: Project Plan

Status: draft v0.5, 2026-12-24. Changes since v0.4: the move to
[v2](../v2/README.md), a 3D rebuild for the browser, is recorded in sections 0,
4.1 and 9. Sections 1 to 8 and the appendices are still the plan of v1. v0.4,
of 2026-11-27, made the art smooth instead of pixel art, after comparing the
two with the same placeholder art. Sections 0, 4, 5, 6, 7 and 8 follow from
that, and section 9 says why. v0.3 marked M0 as implemented and made sections
4.2 to 4.5, 6.6 and Appendix B describe the code as built; the tablet playtest
and the first deploy are still open. v0.2 added real-time fights (section 2.7)
and milestone M5.

How to use it: each milestone in section 5 is meant to become its own spec and
branch. Tick the boxes as work lands. When a decision changes, update the
decision log in section 9 instead of rewriting history.

## 0. In one paragraph

Critter Kingdom is a cozy 2D top-down adventure for children aged 5 to 9. You
play a small critter (a fox, bunny, hedgehog, horse, pony, doll or little
monster) in a kingdom of talking animals.
You explore a storybook world, chat with villagers, take on small quests,
befriend wild critters and collect them in a sticker book, bonk grumpy critters
with your stick, and solve gentle puzzles in tiny dungeons. The first version,
v1, is the one this plan describes. It is written in Go with Ebitengine,
compiled to WebAssembly and played in the browser on a tablet or laptop. No
accounts, no ads, no purchases, no chat with strangers.

[v2](../v2/README.md) is the 3D rebuild of the game, in TypeScript with
three.js and for the browser only. It lives beside v1 in `v2/`. It has every
map, quest, villager, enemy, boss and wild critter of v1, but no sound yet
(#143). [V2-PARITY.md](V2-PARITY.md) compares the two, row by row, and still has
to be checked by playing both on a tablet. [Section 9](#9-decision-log) says why
v2 was made and when it replaces v1.

## 1. Vision

### 1.1 What we borrow

| Inspiration | What we take | How it becomes kid-sized |
|---|---|---|
| Zelda (Link's Awakening, A Link to the Past) | Top-down exploration, items that open new areas, small dungeons with puzzles, real-time stick fights and bosses, villagers to talk to | One puzzle idea per room. Every enemy telegraphs its attack. No game over: at zero petals you nap and wake at the door. |
| Pokémon Go | Creatures hidden in the world, finding them in their habitats, a collection to fill, rarity, "only comes out at night" | No GPS. Critters live in the game world. Befriend by picking the right snack, not by throwing balls. The collection is a sticker book. |
| Kitaria Fables | Cast of cute animal villagers, village-and-quests loop, cozy tone, action combat with cute animals, co-op | Quests take 3 to 8 minutes and are shown with pictures. Fights are short and forgiving. Co-op is a later stretch goal. |

### 1.2 Design pillars for ages 5 to 9

1. **Never stuck, never punished.** No game over, no timers, nothing is ever lost. A stuck player always has a visible hint.
2. **Readable without reading.** Every quest step has an icon. Every speaker has a portrait with an expression. Every line can be read aloud. Text is short (max two lines) and large.
3. **One stick, one button.** Move and "paw" (interact or swing). Menus are big picture buttons. Nothing needs double-tap, long-press or button combos.
4. **Brave, not brutal.** You can fight grumpy critters with your stick, and they poof into flowers and run off smiling. Nobody bleeds, nobody dies, and helping and befriending are still how you win.
5. **Small loops, frequent smiles.** Something rewarding happens every minute. A quest fits in one sitting.
6. **Safe by design.** Offline-first, no accounts, no network needed, saves live on the device.
7. **Playtest with real kids** at the end of every milestone. Watch, don't explain.

### 1.3 Deliberately out of scope for v1

Real-world GPS play, online multiplayer, chat, accounts, monetisation, farming
and crafting systems, inventory-management puzzles, twitch combat (parries,
combos, dodge rolls), 3D.

## 2. The game

### 2.1 World

A small kingdom seen from above. The hub village **Acorn Hollow** has five or
six villagers and your own little house. Around it, biomes unlock over time:

| Biome | Unlocked by | Critters | Hook |
|---|---|---|---|
| Sunny Meadow | start | bird, snail, squirrel | tutorial quests, berry bushes, first slimes at the edges |
| Lily Pond | start | frog, firefly (night only) | first companion with an ability |
| Whispering Woods | "Fix the Bridge" quest | owl, fox kit, mushroom sprite | brambles need the Snippers, thistle beasts |
| Glow Cave | firefly companion or lantern | glow-worm, friendly bat | first mini-dungeon, five rooms, first boss |
| Pebble Beach | Splash Boots | crab, seal pup | later content |

Each biome is one or two maps of roughly 40 by 30 tiles, with two or three
critters, one or two quests and one secret.

Time of day is **not** a real-time clock. It changes when you sleep in your bed
(or through quest events). The firefly only comes out at night? Go home,
sleep, and it is night. Kids understand this, and it keeps the game
deterministic.

### 2.2 Your critter

- Pick one of twelve playable characters (a fox, a bunny, a hedgehog, two
  horses, three dolls and four little monsters) and a colour. Pick a name
  from a list of presets, or type one (pre-readers cannot type).
- Three save slots, so siblings each have their own critter.
- Your stick. Later a Sturdy Stick and a Sparkle Wand. The newest one is
  always used, so there is no weapon menu.
- Cosmetic rewards: hats, scarves, stickers for your house wall.
- A **companion**: one befriended critter follows you. You can pet it
  (hearts). A few companions have an ability used by puzzles and quests: the
  firefly lights dark places, the bird points at hidden things, the frog
  fetches from shallow water. Companions also help in fights (see 2.7).

*Now:* hats are cosmetic: wearing one changes no ability, gate, light or
fight. Grandma's Hat, the Glow Hat and the Leaf Crown are hats (`"hat": true`
in `items.json`). The backpack's third tab, Hats, after Quests and Stickers,
shows the hats the critter holds (an empty page when it holds none); tapping
one puts it on the critter's head, the worn one is marked, and tapping it
again takes it off. One hat is worn at a time, and it is drawn over the
critter's head in the world, following it as it bobs and walks. The worn hat
is saved with the inventory (`hat`), and when the last one leaves the
inventory it is taken off. Scarves are not built. Stickers go on the house
wall: see the *Now* note in section 2.5 and the M8 item "Hats and house
decoration".

### 2.3 Talking

- Walk near a villager and a "…" bubble appears above them. Press paw: a
  dialogue box with portrait, name and text that types out. Tap anywhere to
  continue; when choices are showing, the player picks one instead.
- Choices: at most two, as big buttons with icons (check and cross, or
  pictures).
- A speaker button (or auto mode) reads the line aloud using the browser's
  built-in speech voices. Zero asset cost, works in Swedish and English.
- Villagers have a few lines of daily chatter plus quest lines. They face you
  when talking and wander in small loops otherwise.

### 2.4 Quests

Step types, enough for everything in v1: **talk to**, **go to**, **collect
N**, **deliver X to Y**, **befriend critter**, **find hidden thing**
(companion gives hot/cold hints), **solve puzzle room**, **defeat N
grumpies**, **clear a room**.

Presentation:

- Quests come from talking to villagers. One main quest plus at most two side
  quests active at a time.
- HUD tracker: the current step as icon plus counter (berry 2/5).
- Helper arrow at the screen edge pointing to the target (on by default in
  "Little Explorer" mode).
- Quest page in the backpack: one row per quest, pictures and checkmarks.
- Completion: fanfare, confetti, happy portrait, reward (sticker, item, hat or
  key item).

Example quests for the vertical slice:

| Quest | Giver | Teaches |
|---|---|---|
| The Missing Hat | Grandma Hedgehog | walk, talk, pick up, return (the hat is on the scarecrow; *now* it lies in the meadow until a scarecrow prop exists) |
| Berry Pie | Baker Badger | collect five berries, counter UI |
| Slimes in the Berry Patch | Baker Badger | first fights: defeat three slimes at the meadow's edge |
| Scared Little Mouse | Pip the mouse | befriend the firefly at night, companion ability (light) |
| Fix the Bridge | Beaver Woodcutter | deliver three planks, area gating |
| The Sleepy Tree (main) | Mayor Owl | collect four Glow Seeds, one per mini-dungeon |

### 2.5 Wild critters and the Sticker Book (the Pokémon Go part)

- Each map has **spawn zones** per habitat with a weighted list of critters. A
  handful are present at once and respawn after a while. Rare ones sparkle.
- Some appear only under conditions: at night, after a quest, with a certain
  companion, or as the **daily visitor** (one special critter per real
  calendar day, a gentle reason to come back).
- Press paw near a critter of a species not yet befriended to start
  **Snack Time**: three big snack icons, and
  the sticker book hints what the critter likes. Wrong: it giggles, try again
  (three tries, then it hops off and comes back later). Right: hearts,
  befriended, sticker unlocked. No reflexes needed.
- A second mini-game, **Follow the Bounce**, a three-step Simon-says with
  coloured flowers, meets a critter whose species is already befriended.
  *Now:* pawing a wild critter whose species' sticker the critter already
  holds opens Follow the Bounce instead of Snack Time (bosses and the
  companion never open it). Three flowers stand in a row, red, yellow and
  blue, each with its own note (`bounce_low`, `bounce_mid`, `bounce_high`).
  The flowers bounce one after another in a three-step order drawn at random
  each round, and a flower may come up more than once; then the child taps
  them, or moves a highlight and presses paw, in the same order. A wrong
  flower only wobbles to the `wrong_snack` sound, and the same order is shown
  again: tries have no limit and no time limit, and a mistake costs nothing.
  Menu leaves at any time before the win, and leaving costs nothing either:
  the critter stays on the map and the inventory is unchanged. The win is
  hearts only: hearts and the `hearts` sound in the mini-game, then hearts
  and sparkles on the critter in the world; it gives no item and no sticker,
  but befriends the species again (`Session.Befriend` publishes
  `Befriended`), so a `befriend` quest step accepted after the first
  befriending still moves on. The flowers are code-drawn placeholder art in
  Endesga 32 colours, as Snack Time's snacks are.
- **Sticker Book**: a grid of silhouettes that fill in. Tap a sticker for its
  habitat icon, favourite snack and a fun fact read aloud. Progress "5/20".
- Any befriended critter can be chosen as companion.

*Now:* the Sticker Book is the second page of the backpack, opened with its
Stickers tab (the backpack still opens on its quest page). It lists the
critter species of `assets/critters.json` only, in that order, so its
progress in the header reads "n/15" for the fifteen species (see the M8 item
"Ten more critters"); quest and boss stickers (`hat_hero`,
`pie_helper`, `slime_calmer`, `mouse_friend`, `grumbling_grub`) are unlocked
and saved but not in the book yet. A befriended critter shows
its sticker; the others show a dark silhouette. Tapping a filled-in sticker
opens its detail view: the sticker, the name, the habitat icon and word, the
favourite snack's icon and name, and the fun fact. Tapping a silhouette opens
a hint with the habitat icon and word and the favourite snack's icon, with
"?" for the name and no fact. A back button or the menu button returns to
the grid. The detail view hands "name. fact" to the `ui.Speaker` seam, but
`cmd/game` passes no speaker, so nothing is read aloud until #44 wires its
voice into the sticker view's `ui.Speaker` (one line in `cmd/game`). A big
"Follow me" button in a befriended critter's detail view makes it the
companion (`Session.SetCompanion`, saved in the inventory), the same button
reads "Stay home" on the current companion and sends it home, and a heart
badge marks the companion's sticker. The companion walks the critter's own
trail 14 world pixels behind and ignores walls, since the critter walked
that trail; it starts at the critter's feet when chosen, after a map change,
a nap and a resumed save. The paw pets it only when nothing else is there to
act on (a villager, shown item, wild critter, hungry boss, puzzle piece,
wall slot or bed wins) and no live enemy or fighting boss stands in the aim
cone in front (then the paw swings): hearts burst above it to the `hearts`
sound, with no swing.
Tapping the companion on touch does not walk to it or pet it. Of the
abilities only the firefly's works: it lights dark maps (section 6.4). The bird's pointing at hidden things waits for a
follow-up item "Hidden things and the find quest step" (a hidden map object,
saved finds, a `HiddenFound` event and hot/cold hints), and the frog's
fetching is not built yet, though #30 has now brought the shallow water it
needs; only the constants
`critter.AbilityPoint` and `critter.AbilityFetch` exist. Nothing feeds the
spawner's companion condition yet, and no species uses it. Left for a human
on GitHub: a note on #44 about the `ui.Speaker` seam, a note on #30 about
the frog's fetching, and opening the "Hidden things and the find quest step"
item.

Stickers that have a drawing (the fifteen species and `tree_waker`) go on the
house wall: pawing one of the four slots on its back wall opens a sticker
picker, not the book. There an unlocked sticker is tapped to put it up, a
locked one is a dark silhouette that does nothing (no hint, no detail view),
and a "Take down" button empties a filled slot; the slot's sticker is saved
(see the M8 item "Hats and house decoration"). The hats the critter holds
are worn from the backpack's third tab, Hats (section 2.2).

### 2.6 Exploring and puzzles (the Zelda part)

- **Gating items** open regions in classic Zelda fashion: Snippers (cut
  brambles), Splash Boots (shallow water), lantern or firefly (dark), bridge
  planks (quest).
- **Puzzle pieces**, one idea per room: push a block onto a flower switch;
  light three mushrooms in the order a painting shows; find the key under a
  pot; step on tiles in order; bring a specific companion to wake a sleepy
  guardian.
- **Glow Cave** is the first mini-dungeon: five rooms, dark, two of them locked
  until the grumpies inside are cleared, a sunflower checkpoint, and the
  Grumbling Grub boss at the end. Reward: a Glow Seed, the Sturdy Stick and a
  hat.

### 2.7 Fights

Real-time action in the overworld, in the spirit of Zelda and Kitaria Fables,
tuned for small hands.

**How a fight works**

- The paw button swings your stick in the direction you face. Interacting has
  priority: if a villager, item or sign is in front of you, paw talks or picks
  up instead. Villagers can never be hit.
- Aim assist: when an enemy is within a short cone in front of you, the swing
  turns toward it. On touch, tapping an enemy walks you up to it and swings
  until it is gone.
- Enemies always telegraph. Every attack starts with a visible wind-up of at
  least 0.6 seconds (shaking, puffing up, a flash) before anything can hurt
  you. Projectiles are slow and big.
- Hitboxes are generous for you and forgiving for them: your swing is wider
  than the stick looks, and an enemy's hurt-box is smaller than its sprite.
- Taking a hit: lose one petal, a short knockback, one second of blinking
  invulnerability, a soft "oof". No red flashes and no screen shake by
  default.
- Defeating an enemy: it poofs into flowers and hearts, sometimes drops a
  snack, and its grumpy face turns happy as it runs off. Nobody dies, nothing
  is scary.
- Nap rule: at zero petals you fall asleep and wake at the room or map
  entrance with full petals. Enemies in that room reset. Nothing is lost.

**Petals** are your health: three to start, up to five through Big Petal
rewards. Hearts dropped by enemies and pots restore one. Outside fights petals
regrow slowly (about one every 20 seconds), so nobody gets stuck weak.
*Now:* each enemy rolls its `drops` from `enemies.json` on the tick it is
defeated, and each puzzle pot without `holds` rolls the one shared table in
`assets/data/pots.json` when the critter lifts it; every entry is rolled on
its own, so one defeat can leave a heart and a berry. An enemy's drops lie at
its feet until the critter leaves the map (they stay through a nap); a pot's
lie on its cell and start over with the pot on entering the map or after a
nap, as a pot's `holds` does. Drops are picked up by walking over them. A
heart heals one petal on touch and is used up even at full petals; any other
drop goes into the inventory and counts toward collect steps, like a berry
picked up from the map. A pot with `holds` hides exactly that and rolls
nothing. Petals regrow one per 20 seconds of game time
outside a fight; in a fight or a nap the time so far is held, and time spent
at full petals is not banked. The critter is in a fight while a boss on the
map shows its star row, while its feet are in a room whose doors are locked,
while an awake, undefeated enemy's feet are within 96 px of its own, and for
5 seconds after it last lost a petal. The maximum is three plus the number of
`big_petal` key items in the inventory, up to five, so it comes back from a
save without a new saved field; collecting a Big Petal raises it at once, and
the new petal starts empty. The HUD shows one full or empty petal per
maximum petal in a row at the top-left, also during a nap. Not yet: the only
Big Petal lies on `testroom` and no quest rewards one; pots stand only on
`testroom` and `puzzle_test`; the current petal count is not saved, so a loaded game starts with full petals; the Grub drops nothing.

**Enemies for v1** (grumpy, never monstrous; each has exactly one trick):

| Enemy | Where | Trick | Hits to defeat |
|---|---|---|---|
| Sulky Slime | meadow edges, cave | hops toward you slowly | 1 |
| Thistle Beast | woods, cave | shakes, then charges in a straight line; step sideways | 2 |
| Grumpy Mushroom | cave | stands still, puffs a slow spore cloud in four directions; hit it between puffs | 1 |
| Buzzy Bee (M8) | meadow, woods | flies in a lazy wave | 1 |
| Rolling Pinecone (M8) | woods | rolls at you, then stops dizzy; hit it while dizzy | 2 |

**Boss: the Grumbling Grub**, at the end of Glow Cave. Three telegraphed
phases (roll across the room, spit slow glow-blobs, sulk when tired). It only
takes hits while sulking. Its health is a row of five big stars, not a number.
When beaten, it turns out it was only hungry: you give it a berry, it becomes a
friend and a sticker. *Now:* the Grub is built and stands in the last room
of `glow_cave` and in the boss test room `grubroom` (`make run ARGS='-map
grubroom'`), where it plays to the bouncy `boss` music loop; the cave keeps
its `cave` loop throughout. Each hit while it sulks takes exactly one star, whatever the weapon, and
ends the sulk, so the next roll winds up and the fight takes five sulks; hits
outside the sulk do nothing. The stick's swing hits it through
`entity.Grub.Hit` when the swing box touches its hurt-box, but aim assist and
tapping to fight do not target it yet. At zero stars it sits hungry, and a
paw press next to it feeds and befriends it. Feeding calls the
`world.WithBossFed` hook, where `cmd/game` takes one berry from the session's
inventory with `Session.Spend` when the player has one; without a berry the
Grub is befriended anyway, so nobody gets stuck. The sticker is then reported
as a befriended event to the `world.WithBossBefriended` sink, where `cmd/game`
calls `Session.Befriend` with the sticker and the boss's rewards and plays
the befriend sound. The first time, while the sticker is new, `Befriend`
unlocks it and hands over the Grub's rewards (a Glow Seed, the Glow Hat and
the Sturdy Stick) together at one save point, and the `chest` sound follows;
befriending it again, after a reload for example, finds the sticker already
unlocked and gives nothing. The sticker is not in the sticker book, which lists
the critter species only (section 2.5), and it has no drawing yet, so it
cannot go on the house wall either. The Grub itself is remembered as a
friend only while the game runs (saving is #46).

**Weapons**: the Stick (start), then the Sturdy Stick (Glow Cave reward, two
damage), then the Sparkle Wand (M8, shoots a slow sparkle for enemies that are
hard to reach). The newest one is always used. *Now:* the Sturdy Stick comes
from the Grub and the Sparkle Wand from the Cranky Crab, each the first time
the boss is befriended, through `Session.Befriend`, which grants it like
`Session.GrantWeapon`: a weapon not owned yet is added, and one already owned
changes nothing. The weapon in use is the newest one owned in the order
Stick, Sturdy Stick, Sparkle Wand (`combat.WeaponInUse`), whatever order the
bosses were befriended in, so no reward ever swaps back to an older weapon.
On each swing the scene asks `world.WithSwingDamage`, where `cmd/game`
answers with `combat.WeaponDamage` of the weapon in use: 1 for the Stick,
2 for the Sturdy Stick, 2 for the Sparkle Wand, and 1 for no weapon or an id
it does not know, so the Sturdy Stick calms a Thistle Beast with one swing.
The scene also asks `world.WithSparkle`, where `cmd/game` answers with
`combat.ShootsSparkle` of the weapon in use, true only for the Sparkle Wand.
A wand swing hits nothing with its own swing box: it plays the `wand` sound
instead of `swing`, shows the wand in the critter's paw, and shoots a sparkle
(the `hit_spark` effect, pulsing) from the swing's origin along the swing,
aim assist included. The sparkle flies slowly, 90 px a second, and stops
after 96 px (over twice the stick's reach), at a solid wall cell or the map
edge, or at the first undefeated enemy or fighting boss it touches; it flies
past defeated enemies, hungry bosses and friends. It hits what it touches
like a swing, for the wand's damage, with the same pop, poof, drops and
sounds; it is gone after that touch even when the hit does not land, and a
sparkle gone without a hit leaves a pop. Any number can fly at once, one per
swing; a map change or a nap clears them. A boss still loses exactly one
star per hit while it is vulnerable, whatever the weapon, so the Grub loses
one per sulking hit, from the stick's swing box or a sparkle. Tapping an
enemy still walks the critter up to it before the paw swings.

**Companion in fights**: your companion follows a step behind, cannot be hurt,
and helps on its own: it nips at nearby enemies for small damage every few
seconds, and its ability still applies (the firefly lights the room). It
cheers when you win. *Now:* the four tuning values are named constants in
`internal/combat/nip.go`: `NipDamage` 1 (hit point per nip), `NipInterval`
3 s, `NipRadius` 40 px (from the companion's feet to an enemy's hurt-box
centre, the radius included) and `CheerRadius` 80 px (twice `NipRadius`). A
pure `combat.Nipper` on the scene's clock picks the nearest awake enemy
within `NipRadius`; the first nip comes 3 s after an enemy comes near, then
one every 3 s while one stays near, and the wait starts over when none is
near, on entering a map, on waking from a nap and when a companion is
chosen. No nip lands while the critter naps. A nip is a real hit through
`entity.Enemy.Hit`, with the pop and `hit_pop` sound, a poof on the last hit
point and no hitstop, so it can defeat an enemy and clear a room. As design
choices the companion does not nip bosses (any hit on the sulking Grub takes
a whole star and ends the sulk, which is the child's moment), and it leaves
enemies asleep in Peaceful mode alone until they wake. It cannot be hurt
because it has no health and no hurt-box: no enemy or boss hazard acts on
it. It cheers (a sparkle burst above it, the `sparkle` sound and a hop of at
most 6 px for 1 s) at three moments: when a room is cleared, when a boss is
befriended, and when the last nearby open-field enemy is defeated, that is
an enemy in no room within `CheerRadius` of the critter with no other awake
enemy left within that radius. Playtests that find it too strong should
raise `NipInterval`, not reach for fractional hit points.

**Where fights happen**: never inside the village. A few slimes at the
meadow's edges, more in the woods, and rooms in the cave. Some cave rooms lock
their doors until cleared (classic Zelda), always with a sunflower checkpoint
before the boss.

**Age presets**: Little Explorer gives enemies one hit point, one petal of
damage, slower speed and fewer per room. Explorer uses the values above.
Peaceful mode puts every enemy to sleep for kids who just want to explore.
*Now:* for the Grub, Little Explorer only slows its roll and its glow-blobs;
its five stars, its damage and every telegraph and sulk time stay the same. In
Peaceful mode the Grub starts already hungry, with no star row, and one paw
press befriends it.

**Data and code**: enemy stats, speed, telegraph time, drops and which
behaviour they use live in `enemies.json`; the drop table of a pot without
`holds` lives in `pots.json`; what each boss gives when first befriended
(items and a weapon) lives in `bosses.json`; and which item lets the critter
light a gate, cut a bramble, wade or grow a petal is its `ability` in
`items.json`. The behaviours themselves (hop
toward, charge, stationary puff, roll, fly in a wave), each boss and each
item ability are code. [CONTENT.md](CONTENT.md) lists file by file how to add
content and what still needs code.
*Now:* the Grumbling Grub is code, not an `enemies.json` entry: its phase
script (roll wind-up, roll, spit wind-up, spit, sulk, then round again) is a
clock-driven state machine in `internal/combat/grub.go`, and maps place it with
a `boss` object (property `boss`: `grumbling_grub`) in the objects layer.

### 2.8 Session shape and saving

- Autosave at every quest step, map change and new sticker. The title screen
  has a huge "Continue" button.
- Natural stopping points every 3 to 8 minutes (quest done, sticker earned).
- Saves live in the browser (localStorage) and as a file on desktop builds.
  Later: export and import a save as a short "magic word" so it can move
  between devices.

## 3. Controls

| Input | Move | Paw (interact or swing) | Backpack | Notes |
|---|---|---|---|---|
| Touch (default) | **Tap where to walk** (pathfinding). Tap a critter, villager or item to walk there and interact; tap an enemy to walk there and swing. Optional floating joystick. | Big paw-print button bottom-right (or just tap the thing) | Big backpack button top-right | Point-and-click is the easiest thing a 5-year-old can do |
| Keyboard | Arrows or WASD | Space, Enter or E | Esc or Tab | |
| Gamepad | Left stick or d-pad | A (bottom face button) | Start or Y | Standard layout via Ebitengine |
| Mouse | Click to walk | Click the thing | Click the backpack | |

Rules: eight-direction movement, four-direction facing. No run button (walk
speed is brisk). The paw button interacts when something is in front of you
and swings the stick otherwise; villagers can never be hit. There is no dodge
or block button; enemies telegraph instead. Dialogue advances with any tap or
paw, except when it shows choices. Everything the player can interact with shows a bubble when they are
near. Touch targets are at least 64 CSS pixels (about 1 cm on a tablet).

## 4. Technical plan

### 4.1 Engine choice: Ebitengine compiled to WebAssembly

This choice holds for v1 only. v2 is built with TypeScript and three.js, and
the [decision log in section 9](#9-decision-log) says why.

Ebitengine is the mature 2D game library for Go. One codebase gives you a
browser build (WASM) plus Windows, macOS and Linux, and later Android and iOS
through `ebitenmobile`. It covers rendering, sprites, input (keyboard, mouse,
touch, gamepad), audio (ogg, mp3, wav) and text. The current release is v2.10
(September 2026). It requires Go 1.25 or later, and since v2.10 desktop builds
on macOS and Linux are pure Go, so no C compiler is needed anywhere.

Alternatives considered:

| Option | Verdict |
|---|---|
| Go server for game logic plus a TypeScript client (Phaser or PixiJS) | Two languages, a network round-trip for every input, hosting cost. Only worth it for a multiplayer-first game. Not now. |
| Go plus a hand-written canvas renderer through `syscall/js` | Reinventing Ebitengine. No. |
| Godot (drop the Go requirement) | Best 2D tooling, but you would write GDScript or C#. Listed for honesty. Ebitengine is a good and fun path. |

Trade-offs accepted with Ebitengine and WASM: binary size (10 to 20 MB
uncompressed, 3 to 6 MB with Brotli), no DOM UI (all UI is drawn in-game,
which is what we want anyway), single-threaded in the browser, and browser
audio that only starts after a tap.

### 4.2 Architecture

Keep it simple: structs and small interfaces, no ECS framework. Logic packages
never import Ebitengine, so they can be unit tested.

```
critterkingdom/
  cmd/game/            main.go: window setup, scene stack, build tags for js vs desktop
  internal/
    engine/            game loop glue, scene stack, camera, input abstraction (Move vector, Paw, Menu, Pointing),
                       touch controls (paw button, pad) until ui/ exists
    assets/            loaders over assets.FS, embedded or the mounted pack (images, part layouts, audio, fonts), caching
    world/             Tiled map loading, layers, collision grid, warps, triggers, y-sorting, A* pathfinding
    entity/            player, npc, critter, enemy, item, prop; animation controller
    combat/            hitboxes, petals and damage rules, invulnerability, knockback, aim assist,
                       enemy behaviour state machines, boss scripts                 [pure Go]
    dialogue/          data model + runner (conditions, choices, actions)   [pure Go]
    quest/             definitions, runtime state, event bus, step types    [pure Go]
    session/           one playthrough: quest log, inventory, picked-up map items, solved puzzles,
                       opened key doors, cut brambles, wall stickers, event bus; answers dialogue conditions and runs
                       dialogue actions                                     [pure Go]
    puzzle/            ordered-sequence solve rule for mushrooms and step tiles  [pure Go]
    critter/           species data, spawn zones, befriend rules            [pure Go]
    avatar/            playable species, coat colours, preset names, name rule  [pure Go]
    inventory/         items, stickers, companion, worn hat, weapons        [pure Go]
    save/              SaveGame struct, versioning, Store interface (localStorage on js, file on desktop)
    i18n/              string tables sv/en, T(key)
    tts/               read-aloud: speechSynthesis on js, no-op elsewhere
    title/             title scene: Continue, three slots, species, coat and name steps, language flags
    ui/                dialogue box, HUD, backpack (quests, sticker book, hats), sticker picker, virtual pad and paw button (from engine/), 9-slice, buttons
    minigame/          snack time, follow the bounce
    audio/             music and sfx manager, volume, unlock
    content/           content lint: validates all data cross-references    [test]
  assets/              exported game data, embedded or packed (see 6.6)
  assets-src/          Inkscape, Tiled and BeepBox sources (not embedded)
  web/                 index.html and loader.js (loading bar, tap-to-start), manifest.webmanifest, sw.js, icons/
  tools/               asset export helpers
  docs/                PLAN.md (this), later ART-BIBLE.md, CREDITS.md, PLAYTEST-LOG.md
```

Flow: a `Scene` stack (Boot, Title, World) where Dialogue, Backpack and
Minigame are pushed as overlays that pause the world underneath. The World
scene owns the map, entities, camera and systems: movement and collision,
interaction (nearest interactable in facing direction, or the tapped one),
combat (swings, hurt-boxes, enemy behaviours), animation, simple AI (idle,
wander, follow), triggers (warps, area enter, room doors) and the spawner.
Systems emit events (`ItemCollected`, `TalkedTo`, `EnteredArea`,
`Befriended`, `EnemyDefeated`, `RoomCleared`) and the quest system listens.
*Now:* the World scene reports map arrivals and item pickups through `Option`
sinks and the talker reports each talk; `internal/session` publishes them as
`EnteredArea`, `ItemCollected` and `TalkedTo` on a synchronous `quest.Bus`,
which the quest log listens on. A solved puzzle reaches the session the same
way and is published once as `PuzzleSolved`. A paw at a wild critter goes to
the `WithWildEncounter` sink, where `cmd/game` pushes the Snack Time overlay
from `internal/minigame`, or the Follow the Bounce overlay next to it when
the species' sticker is already held; the right snack calls
`Session.Befriend`, which unlocks the species' sticker and publishes
`Befriended`, and a Follow the Bounce win calls it again, which gives
nothing new but publishes `Befriended` once more. `Session.TalkTo`
stamps the current companion's species and the time of day on every
`TalkedTo`: `cmd/game` hands the scene's `TimeOfDay` to the session with
`Session.SetTimeOfDay`, and the time of day is not saved. A quest talk step
may name an optional `companion` and an optional `time` (`day` or `night`)
and then only moves on a talk with that companion and at that time. The
session also answers the `{"companion": id}` dialogue condition, which holds
while that species is the companion; `cmd/game` answers `{"time": ...}`
itself and passes every other condition to the session. Fights take the
same route as befriending: `cmd/game` connects the World scene's
`WithEnemyDefeated` and `WithRoomCleared` sinks to `Session.DefeatEnemy` and
`Session.ClearRoom`, which publish each defeated enemy as `EnemyDefeated` and
each cleared room as `RoomCleared`. The companion flows the
other way: the button on the sticker page of the backpack calls
`Session.SetCompanion` (or `Session.ClearCompanion`), and `cmd/game` then
hands the session's companion species to the World scene with
`Scene.SetCompanion`, as it also does when a playthrough starts with the
loaded session. The worn hat takes the same route: the backpack's Hats page
calls `Session.WearHat` (or `Session.TakeOffHat`), and `cmd/game` hands
`Session.Hat` to `Scene.SetHat`. A pawed wall slot goes to the
`WithWallSlots` sink, where `cmd/game` pushes the sticker picker from
`internal/ui`; a pick calls `Session.Decorate`, and the scene draws each
slot from `Session.Decoration`.
There is no Boot scene yet: the game starts on the Title scene
(`internal/title`), a modal base scene that keeps the touch controls away,
and once a slot is picked `cmd/game` starts its playthrough and swaps the
World scene, built with `world.WithCritter`, in with `engine.Stack.SetBase`;
`-title=false` (`?title=0` in the browser) starts straight in the World.

### 4.3 Key technical decisions

| Topic | Decision | Why |
|---|---|---|
| Resolution | The world is measured in world pixels and drawn straight onto the screen at full resolution, with the largest whole-number scale that still shows at least 240 by 180 world pixels. At that scale the world fills the screen, up to 480 by 240 world pixels: 320 by 180 on 16:9, 256 by 192 on a 2048 by 1536 iPad. Only screens beyond that cap get a border. UI and text are drawn at full screen resolution too. | Smooth, soft art plus crisp, large, readable text for early readers. The whole-number scale puts tile edges on whole screen pixels, so tiles meet without seams. No letterboxing on tablets, and no very wide or very tall screen sees too much of a map. |
| Tiles | 16 by 16 world pixel grid. Player and villagers drawn in a 32 by 32 box (big heads), small critters 16 or 24. | Tiles are fast to produce; characters stay cute and readable. Sizes are in world pixels, so maps, collision and the camera do not depend on how detailed the art is. |
| Art | Smooth shapes at full screen resolution, never scaled-up pixels. Placeholders are drawn in code. Real art is drawn in Inkscape and exported to PNG at 8 px per world pixel, which is 1:1 at scale 8 (a 2048 by 1536 iPad) and a little softer at other scales. Characters are sets of parts that the engine moves, turns and squashes (section 6.3). | Chosen over pixel art after comparing the two. Animating parts in code avoids drawing every frame, which is the slow part of smooth art. |
| Maps | Tiled, exported as JSON (`.tmj`), read by a small loader of our own (the format is plain JSON: layers, tile ids, objects with properties). `go-tiled` reads the TMX format if you would rather not write one. | Mature, free, terrain brushes, object layers for spawns, warps and triggers. LDtk is the alternative. |
| Content | Data-driven JSON: critters, enemies, quests, dialogue, strings, items (with their abilities and pickup images), pot drops and boss rewards; villagers are found from their art folders. Adding a quest means adding a file, not code; [CONTENT.md](CONTENT.md) says how to add each kind. | Fast iteration, testable, and later the kids' ideas go in as data. |
| Assets | `embed.FS` in the desktop build, `make serve` and the tests. The browser bundle from `make web` embeds nothing: the art, audio, maps, data and fonts are fetched as `assets.pack` beside `main.wasm` and mounted at start (section 4.4). PNGs are reduced to 256 colours (`make art`, `make artopt`) and music is encoded at `-q:a 0`. | Simplest first; optimise when measured. Smooth art at 8 px per world pixel takes more space than pixel art would. The size and memory pass of 2026-12-04 found the media held twice while inside the module, once in the module and once in Go's memory, so they moved out. |
| Save | A versioned JSON `SaveGame`; a `Store` interface with a localStorage implementation (js build tag) and a file implementation (desktop). Autosave. | Offline, no accounts. The version number allows migrations. |
| Languages | Swedish and English from day one. All text goes through `i18n.T(key)`. The font must include å, ä and ö. | Retrofitting i18n is painful; both are needed at home. |
| Read-aloud | Web Speech API (`speechSynthesis`) through `syscall/js`, with a settings toggle. | Free, instant, supports sv and en. Voice quality varies by device; recorded voices can replace it later. |
| Time | In-game time advances by sleeping, not by the real clock. Only the daily visitor uses the real date. | Deterministic, kid-controlled, testable. |
| Combat | Real-time action on the existing paw button (interact first, swing otherwise). Enemies telegraph for at least 0.6 s, hitboxes are generous, health is petals, zero petals means a nap, age presets scale enemies, Peaceful mode sleeps them. Behaviours are code, stats are data. | The Zelda and Kitaria feel, kept to one stick and one button, and never a game over. |
| UI framework | Hand-rolled: 9-slice panels, big buttons. | The UI is small and unusual (icons, huge targets). `ebitenui` exists if it grows. |
| Dependencies | Ebitengine, possibly `go-tiled`, stdlib for JSON. | Keep the dependency list short. |

### 4.4 Browser specifics

- `web/index.html`: full-screen canvas, a "Tap to start" overlay (unlocks
  audio, requests fullscreen on touch devices), `touch-action: none`, no pinch
  zoom, no text selection, a loading bar.
- `web/loader.js` downloads `main.wasm` and `assets.pack` side by side behind
  one progress bar over both sizes. The sizes come from the page, where
  `make web` writes them, or from `Content-Length` under wasmserve. Before
  the game runs, the loader hands the pack to it in
  `globalThis.critterKingdomAssets`. A 404 on `assets.pack`, which is what
  `make serve` gives because its build embeds the assets, starts the game
  without it; any other failed download shows "The game did not load. Tap
  to try again." The game starts on the tap. Ebitengine adds its own
  viewport tag at start, so the loader keeps ours in force.
- PWA: `manifest.webmanifest`, app icons in `web/icons/` and a service worker
  (`web/sw.js`), so the game can be added to the tablet home screen and works
  offline. The worker stores the whole bundle when it installs, `assets.pack`
  included (a 404 on the pack, as under `make serve`, does not stop it), and
  its cache is `critter-kingdom-v2`. It then answers
  network-first with a cache fallback: an online visit always gets the newest
  build, and the stored copy is used only when the network fails. It ignores
  requests under `v2/`, because v2 has a worker and a cache of its own
  ([v2/README.md](../v2/README.md#installing-and-offline-play)). `loader.js`
  registers it only where service workers exist (not on plain http over the
  LAN), and a failed registration never stops the game.
- Portrait on a phone: show a "turn your device" picture (iOS cannot lock
  orientation from a web page). The hint is CSS-only: a media query shows it
  on coarse-pointer screens up to 600 CSS px wide held in portrait, with no
  JavaScript, so it also covers the loading screen.
- Serve `.wasm` as `application/wasm` with Brotli or gzip. Cloudflare Pages,
  Netlify and GitHub Pages all work as free static hosts; verify compression.
- Build with `-trimpath -ldflags="-s -w"`. M0 measured 18.9 MB raw and
  4.4 MB with gzip -9.
  After M6 (2026-11-30) `main.wasm` measured 26.1 MB raw and 8.48 MB with
  gzip -9, and the whole of `build/web` 26.2 MB raw and 8.56 MB with Go's
  `compress/gzip` at best compression (what `make size` counts), with audio
  and art still embedded in `main.wasm`. Before the size and memory pass
  (2026-12-04, measured on 8b4065a) `main.wasm` was 28,140,047 bytes raw and
  9,843,815 with gzip -9; the art was 884 PNGs of 3,416,341 bytes, 45.0 MB
  once decoded to RGBA, and the four music loops 1,475,535 bytes. After it,
  `make web` gives `main.wasm` 22,277,961 bytes raw and 5,100,736 gzipped
  (5,055,483 with gzip -9), `assets.pack` 3,972,712 raw and 2,603,171
  gzipped (2,589,501 with gzip -9), and the whole of `build/web` 26,298,924
  bytes raw and 7,726,051 gzipped, 51.5% of the budget. With gzip -9,
  `main.wasm` plus `assets.pack` is 7,644,984 bytes, 2.2 MB less to download
  than `main.wasm` alone before. The 884 PNGs are now 1,814,016 bytes (the
  same 45.0 MB decoded) and the music loops 854,914 bytes. `make web` ends
  with `make size`, which gzips every file of `build/web` at the best
  compression and fails when the total passes the 15 MB budget (15,000,000
  bytes, set in `tools/size/budget`), so the CI job that runs `make web`
  fails over it too.
- What the size and memory pass changed:
  - **Art.** `make art` reduces every PNG it exports to at most 256 colours
    (a median cut, no dithering) and keeps the smallest of the palette and
    truecolour encodings at the best deflate, never anything larger than
    before (`tools/art/pngopt`). Size, shape and transparency never change.
    A PNG listed in `tools/art/lossless.txt` keeps every colour. `make artopt`
    does the same to the PNGs already in `assets/` (and, keeping every
    colour, `web/icons/`) without Inkscape, rewriting only those that get
    smaller.
  - **Music.** `make audio` renders the loops at Vorbis `-q:a 0` instead of
    the earlier quality 3, still mono at 44,100 Hz so nothing is resampled
    while playing. Sound effects and voices stay at `-q:a 4`.
  - **Media outside the module.** `make web` builds `main.wasm` with the
    `packassets` build tag, which embeds nothing, and `tools/pack` writes the
    fonts, maps, data, art, music and sound effects to `build/web/assets.pack`,
    an uncompressed zip (the host's compression handles it). At start
    `cmd/game` copies the pack from `globalThis.critterKingdomAssets` into
    Go, deletes the global and mounts it as `assets.FS` before anything
    loads; a missing pack, or bytes that are not one, stop the game with a
    message naming `assets.pack`. The desktop build, `make serve` and the
    tests build without the tag and keep the embedded files.
- Memory findings. The decoded world art (scenery, tiles and villagers,
  about 22 MB of RGBA) stayed reachable for the whole run through the world
  scene's options and was turned into GPU images again on every playthrough
  start. And the 8.4 MB of media sat inside the WebAssembly module, so the
  browser held it in the module and Go held it again in linear memory. Now
  `cmd/game` calls `world.PrepareWorldArt` once and starts every scene with
  `world.WithPreparedWorldArt`, so the decoded copy is released and a new
  playthrough draws from the same GPU images. The media are one copy of the
  pack, about 4 MB, kept in the Go heap for the whole run, because maps,
  playable critters and music load lazily. No GC limit (`GOGC`, a memory
  limit) is set: after these changes the live heap is small, and a limit
  trades frame time for memory with no device to measure on. Frame rate is
  guarded by the zero-allocation tests (M7) and was not measured in a
  browser.
- Levers not taken, with their measured or expected effect:
  - Export density 8 to 4 px per world pixel: the decoded art goes from
    45 to about 11 MB and the PNGs shrink with it, but the art is softer on
    a 2048 by 1536 screen, where scale 8 would draw it at 2 screen pixels
    per PNG pixel.
  - Portraits on demand: the portraits decode to 11 MB; loading them when a
    conversation opens would save that, at the cost of a pause before the
    dialogue shows.
  - Art per map: loading only the art a map uses would keep less decoded
    and on the GPU, at the cost of a loading pause at every warp.
  - `wasm-opt -Oz` on `main.wasm`: expected to cut a few percent more; not
    measured, because binaryen is not part of the Go-only build.
  - Brotli at the host: expected to be noticeably smaller than gzip for
    `main.wasm`; hosting is outside the repo and `make size` counts gzip.
  - Draw side, not measured: a part drawn with a hit flash goes through
    `colorm` (`internal/world/character_images.go`), a tinted draw that can
    break Ebitengine's batching; and art drawn smaller than 1:1 with
    `FilterLinear` (every scale below 8) makes Ebitengine build mipmaps,
    which costs GPU memory and draw time.
- Still for a human: compare a few critters and portraits against their
  drawings, and listen to the four music loops, on a tablet, since the
  256-colour art and the `-q:a 0` music were only checked by tests here.
  Read the memory with `make serve TAGS=debug` (its overlay's
  `heap … MB  sys … MB` line, see the README) on the village and the meadow;
  that build embeds the media in the module's static data, which neither
  `heap` nor `sys` counts, instead of mounting the pack in the Go heap, so
  both read about 4 MB lower than they would in the `make web` bundle.

### 4.5 Developer loop

- Daily work on desktop: `make run` (fast compile, debugger works). The
  `debug` build tag (`make run TAGS=debug`) adds an overlay, toggled with F3,
  with FPS, heap in use and memory obtained from the system in MB, heap
  allocations per drawn frame, screen and world sizes, the input state and
  the critter's position. The memory readings come from
  `runtime.ReadMemStats` once a second, only in `debug` builds, and the
  overlay's text refreshes once a second with them. Later it gains collision
  boxes and hitboxes. The `-map` flag (`make run ARGS='-map meadow'`) jumps
  straight to a map; it exists today in every desktop build, not only
  `debug` ones.
- Browser check: `make serve` runs wasmserve, pinned as a Go tool in
  `go.mod`, and serves http://localhost:8080/web/, rebuilding the game on
  every reload. Test on a real tablet over the LAN from milestone 0 onwards;
  `?pad=1` turns on the touch pad for that run, over the choice stored in
  the settings.
- CI (GitHub Actions): `make check`, desktop builds for Linux, Windows and
  macOS, `make web`, and on main a deploy of `build/web` to GitHub Pages.

### 4.6 Testing

Follow the house rules: real implementations, test business rules, no tests
for rendering or wiring.

- Unit tests in the pure packages: quest state machine (every step type,
  counters, rewards), dialogue runner (conditions, choices, actions),
  inventory, Snack Time rules, save round-trip and version migration, movement
  and collision maths, spawner weights with a seeded RNG, i18n fallback.
- Combat tests: petals never go below zero, the invulnerability window, the
  knockback direction, the aim-assist cone, hitbox overlap, enemy behaviour
  state machines stepped with a fake clock (telegraph, attack, recover), the
  boss phase script, room-clear door logic, age-preset scaling, drop tables
  with a seeded RNG.
- **Content lint test**: loads every real data file and asserts that every
  referenced NPC, item, critter, enemy, map, sprite and string key exists in
  both languages, every map has a spawn point, and every warp resolves. This
  test is what catches a typo in a quest file. The lint lives in the test-only
  package `internal/content`: it checks the quest, critter, enemy and villager
  references, loads every rig and exported part sheet with its images, and fails when an embedded
  `*.json` or `*.tmj` file is one it does not read, so a new data format needs
  a rule before it lands. The map rules (spawns, warps, map enemies, music)
  stay in `internal/assets/maps_lint_test.go`, and dialogue text keys are
  checked in `internal/assets/dialogues_test.go` and `strings_test.go`.
  The world-art loader also reads the sprite named by each shipped wild
  critter and enemy.
- Determinism: inject a clock and a seeded `rand.Rand`; no sleeps.

## 5. Roadmap: the steps

Estimates assume evenings and weekends, with placeholder art until the art
work in section 6 kicks in. Each milestone ends with a kid playtest.

### M0 Foundation: "Hello Critter" (1 to 2 weeks)

- [x] `go mod init`, the folder layout above, a Makefile (`run`, `web`, `test`, `check`)
- [x] GitHub Actions workflow in `.github/workflows/ci.yml`
- [x] Ebitengine window: a placeholder critter moves with keyboard, touch (tap-to-walk and pad), gamepad and mouse, through the input abstraction in `engine`
- [x] World drawn at full screen resolution with a whole-number scale, full-resolution text and an adaptive logical width
- [x] The same build served by wasmserve (`make serve`)
- [ ] Tested on an iPad or Android tablet
- [x] `web/index.html` with tap-to-start
- [ ] Deployed to a URL from CI
- [x] Debug overlay behind a build tag

**Done when** a child moves a square around on a tablet from a link.

### M1 A place to walk: "Acorn Hollow" (2 to 3 weeks)

- [x] Tiled JSON loading, layers, collision grid, animated tiles (water)
- [x] Camera follow and clamp; y-sorted props; "above" layer
- [x] Warps: village to meadow, village to house interior
- [x] Player critter as parts, with four-direction idle and walk animated in code; `make art` exports the parts from Inkscape (the code-drawn placeholder is fine until the drawing is ready)
- [x] A* tap-to-walk, joystick alternative
- [x] Audio manager: one music loop, footsteps, unlock on first tap

**Done when** you can walk around the village, enter a house and reach the meadow.

### M2 Talking: "Hello, neighbour" (2 weeks)

- [x] NPC entities: idle and wander, face the player, "…" bubble
- [x] Dialogue box: portrait, name, typewriter text, at most two big choice buttons
- [x] Dialogue data format, runner and tests
- [x] i18n with sv and en string tables; a font with å, ä and ö
- [ ] Read-aloud via speechSynthesis with a toggle

**Done when** three villagers chat in two languages and are read aloud.

### M3 Quests: "Can you help me?" (2 to 3 weeks)

- [x] Quest definitions, runtime state, event bus, tests for every step type
- [ ] World items (berries, hat), pickup, inventory with icons. *Now:* Grandma's hat and five berries lie in the meadow, and walking over or pawing one picks it up into the inventory; the backpack opens with its quest page, and an inventory page there that shows the carried items with icons is left
- [x] HUD tracker with icon and counter; helper arrow; quest page in the backpack. *Now:* the icons (berry, hat, footsteps, speech, cookie, sticker, backpack, checkmark, a star for unknown names) are placeholders drawn in code until the exported UI icons are loaded; the arrow knows targets for talk, deliver, go-to and collect steps only
- [x] Rewards and completion fanfare. *Now:* every quest (these two, Baker Badger's "Slimes in the Berry Patch" and M4's "Scared Little Mouse") rewards a cookie, which goes into the inventory, and a sticker id (`hat_hero`, `pie_helper`, `slime_calmer`, `mouse_friend`) that is unlocked and saved but not in the sticker book yet, which lists the critter species only; the portrait is the placeholder head with a happy face
- [x] Save and load with three slots, autosave, localStorage and file stores. *Now:* the title screen (M7) picks the slot: Continue resumes the slot played last and a filled slot resumes that slot; `-slot` or `?slot=` picks it only when the title is skipped with `-title=false` or `?title=0`, and with the title shown it is ignored with a log line

**Done when** "The Missing Hat" and "Berry Pie" play start to finish and survive a page reload.

### M4 Wild critters: "New friends" (2 to 3 weeks)

- [ ] Spawn zones with weights, conditions (night, flag, companion), respawn timers, daily visitor
- [x] Critter AI: idle, hop, notice the player
- [x] Snack Time mini-game
- [x] Sticker Book UI; companion follows (trail) and can be petted. *Now:* the book is the backpack's Stickers page and lists the critter species of `critters.json` only (five here, fifteen since the M8 item "Ten more critters"); the spoken fact waits for #44, and of the companion abilities only the firefly's light works (the bird's pointing waits for a "Hidden things and the find quest step" item, the frog's fetching for #30); see the "Now" note in section 2.5
- [x] Five critters with their parts and stickers; the "Scared Little Mouse" quest. *Now:* Pip the mouse stands in the village east of the pond, by day and by night, and offers the side quest `scared_mouse`: befriend the firefly, then talk to Pip again. That talk only counts at night with the firefly as the companion; by day, or without the firefly, Pip says what is missing. The reward is a cookie and the `mouse_friend` sticker, which is unlocked and saved but not in the sticker book, like the other quest stickers
- [x] Sleep in bed to change time of day; night tint

**Done when** all five critters can be befriended, show up in the book, and one follows you.

### M5 Fights: "Brave little critter" (2 to 3 weeks)

- [ ] `combat` package with tests: hitboxes, petals, damage, invulnerability, knockback, aim-assist cone
- [x] Player swing (three directions, mirrored), hurt and nap animations; paw logic (interact first, swing otherwise); tap-an-enemy on touch
- [ ] Enemy framework: `enemies.json`, behaviour state machines with telegraphs; Sulky Slime, Thistle Beast, Grumpy Mushroom
- [x] Drops (hearts, snacks), slow petal regrowth, Big Petal item
- [x] Companion assist: nips at enemies, cannot be hurt, cheers. *Now:* it nips the nearest awake enemy within 40 px of it for 1 hit point, the first nip 3 s after the enemy comes near, never bosses or enemies asleep in Peaceful mode; nothing can hurt it; it cheers when a room is cleared, a boss is befriended or the last nearby open-field enemy is defeated, with no screen shake or flash; the tuning constants are in `internal/combat/nip.go`; see the "Now" note on "Companion in fights" in section 2.7
- [ ] Age-preset scaling and Peaceful mode
- [x] Hit feedback: white flash, pop particles, poof into flowers, soft sounds, a tiny hitstop
- [x] Quest step types "defeat N" and "clear a room"; the "Slimes in the Berry Patch" quest at the meadow's edge. *Now:* Baker Badger offers the quest once Berry Pie is done, and calming the three Sulky Slimes at the meadow's north edge, then telling him, finishes it; no shipped quest uses a clear step yet, so a cleared room only counts for a quest that has one; the helper arrow has no target for defeat or clear steps, and the defeat step's stick icon shows the star until the UI icons are loaded

**Done when** a 7-year-old clears the meadow slimes and asks for more, and a 5-year-old on Little Explorer naps at most once.

### M6 Exploring and puzzles: "The Glow Cave" (3 to 4 weeks)

- [ ] Gating items: Snippers (brambles), Splash Boots (shallow water). *Now:* a `bramble` object blocks its cell until the critter paws it while carrying the Snippers, which are not used up, and a cut bramble stays cut for the playthrough and in the save; a `shallow_water` rectangle blocks its cells until the critter carries the Splash Boots, and opens on the tick they are picked up. The Snippers now lie in the open on the `woods` map, in front of a bramble that shuts the Bramble Thicket warp until it is cut; a `shallow_water` crossing toward Pebble Beach now sits on the `woods` map itself, and stays shut until the Thicket boss gives the Splash Boots (M8). The Snippers' icon is drawn but not yet exported (they show the fallback star), shallow water is a flat code-drawn placeholder with no tile art, and there is no hint or sound when the critter meets a gate without the item
- [x] Puzzle pieces: push block, flower switch, mushrooms in order, key and door, pots
- [x] Darkness with a light radius (firefly companion or lantern) using a light-mask image
- [ ] Rooms that lock until cleared; sunflower checkpoint
- [x] Boss: the Grumbling Grub with three telegraphed phases, star health bar, berry ending and sticker
- [x] Glow Cave map (five rooms), Glow Seed, Sturdy Stick, main quest skeleton; "Fix the Bridge" opens the Woods. *Now:* `glow_cave` is one dark map of five rooms (an entrance with a heart pot, a slime room that locks, a push-block room, a thistle and mushroom room that locks, and the Grub's room), with the sunflower checkpoint in the passage before the Grub. It opens from a gap in the meadow's east border behind a `light` gate, for a firefly companion or a held lantern. The Grub's first befriending gives a Glow Seed, the Glow Hat and the Sturdy Stick (see section 2.7). "The Sleepy Tree" is offered by Mayor Owl: collect four Glow Seeds, then talk to Mayor Owl again; a Glow Seed already held when the quest is accepted counts towards the four. "Fix the Bridge" is offered by the Beaver Woodcutter beside the broken bridge in the meadow's north border: collect the three planks lying nearby and hand them over by talking to the Beaver again, and the bridge's `quest` gate opens the way to `woods`. What is still a stub: "The Sleepy Tree" needs the other three Glow Seeds from the mini-dungeon bosses (M8) to finish; the Glow Hat is worn from the backpack's Hats page (section 2.2), but no backpack page lists the other carried items yet; the Grub's `grumbling_grub` sticker has no drawing yet, so it is not among the stickers with art that go on the house wall; the lantern item opens the cave but nothing gives it yet; and `woods` has a path, Thistle Beasts and the Snippers in front of a bramble gate to the Bramble Thicket (M8), plus a `shallow_water` crossing toward Pebble Beach (M8), but no quests of its own yet. Not yet tried with a 6-year-old (issue #7)

**Done when** a 6-year-old finishes the cave with at most one hint from an adult and beats the Grub within three tries.

### M7 Kid-proofing and polish: "Ready for the sofa" (2 to 3 weeks)

- [x] Title: three slots, species and colour picker, preset names, language flags. *Now:* Continue and a filled slot resume that slot's map, position, quests and inventory with its critter, through the same loading and autosave as `-title=false`; a new critter (species, coat, name) is written to its slot when its name is confirmed and starts on the start map, and the chosen language and last played slot go to the settings. A coat other than the species' first is the species' exported PNGs with the fur parts recoloured, and no one has checked every coat on screen yet. In the browser a typed name is asked with `window.prompt`; an in-game letter grid is a follow-up, and erasing a slot waits for Settings behind a parent gate (#47)
- [ ] "Little Explorer" (5 to 6) and "Explorer" (7 to 9) presets: arrows, hints, enemy scaling, pad or tap. *Now:* `internal/preset` says what each preset turns on; a picker asks on a slot's first start, the pick is saved per slot, and `-preset` or `?preset=` overrides and replaces it. Little Explorer turns on the helper arrow and tap-to-walk, Explorer leaves the controls alone; the hint level is recorded but no hint reads it yet. The picker comes up over the world, not on the title screen, and changing the preset in settings waits for #47
- [x] Settings: sound, read-aloud, controls, Peaceful mode. A gear button in
  the top-left corner opens four picture buttons; the choices are stored per
  device and come back after a reload. The read-aloud button is only a
  stored switch: it changes nothing until issue #44 lands.
- [x] Juice: sparkles, hearts, confetti, soft screen transitions; no harsh flashes. *Now:* an item picked up sparkles where it lay, a pot heart sends up hearts, and a fed boss and a wild critter befriended in Snack Time get hearts and sparkles; confetti falls on quest completion only; every warp and every sleep in a bed crossfades the world picture over 0.4 s (the HUD stays steady); nothing fills the screen with white or red, strobes or shakes, and the M5 white hit flash and hurt blink stay as they are, on the enemy or critter only
- [ ] Loading screen with progress; PWA manifest and offline; orientation hint
- [ ] Performance and size pass on a tablet (60 fps, under about 15 MB over the wire). *Now:* the size and the allocations are guarded automatically, the tablet readings are not. `make web`, and with it CI, fails when `build/web` gzips to more than 15 MB (8.56 MB after M6 and 7.73 MB after the size pass of 2026-12-04, which moved the art and audio into `assets.pack`; section 4.4); a lint test in `internal/content` fails when the embedded art would decode to more than 64 MB (29.1 MB after M6); and `testing.AllocsPerRun` tests hold tile image keys, character poses, a dark map's lights, and the scene's `Update` and draw order on the busiest play maps (the village, 42 actors in a tablet's view, and the meadow, the busiest with critters and enemies that move) at zero allocations per frame. Draw-only code that no test can reach was cleared by reading it, and the `debug` overlay's heap, system memory and allocations-per-frame line shows what is left on a device. Still to do: read 60 fps and memory under about 300 MB on an iPad with `make serve TAGS=debug` on the village and the meadow (see the README), and open an issue naming any room that falls short, with its readings
- [ ] Three playtests with target-age kids; fix the top five confusions; tune enemy numbers per preset from the notes
- [ ] `CREDITS.md`, licences checked

**Done when** a parent can send a link and a 5-year-old plays for 10 minutes unassisted.

### M8 Content expansion (ongoing)

Whispering Woods and Pebble Beach, nine more playable characters, ten more
critters, six more quests, three mini-dungeons with their own bosses, the full
"Sleepy Tree" main quest, Buzzy Bee and Rolling Pinecone, the Sparkle Wand,
hats and house decoration, the Follow the Bounce mini-game.

- [ ] Twelve playable characters: the fox, bunny and hedgehog, two horses, three dolls and four little monsters, all original characters drawn for this game. *Now:* the title's Species screen shows all twelve on one screen, in the order fox, bunny, hedgehog, `horse`, `pony`, `doll_star` (Star), `doll_dancer` (Dancer, a ballerina), `doll_explorer` (Explorer), `emberpup` (fire), `puddlefin` (water), `leafling` (leaf) and `zapbug` (spark), as a grid (six by two on a phone) that the arrows and gamepad steer by rows. Each has an SVG with three views, a rig with an idle and a walk, en and sv names, and four coats: its own, then the shared grey, pink and yellow. A horse's or monster's coat recolours its body, a doll's her outfit; manes, hair, skin, eyes and the monsters' flame, fin, leaf and spark markings keep their drawn colours. Saves need no change: the species and coat are stored as ids, and a test loads every species in every coat from a save. What is still a stub: the nine new characters' part PNGs and part sheets are placeholders made without Inkscape, so a human still runs `make art` and checks them (ART-BIBLE "Playable critters"), and no one has yet tried the twelve small previews on the tablet; if they are too small to tell apart, a four by three grid is the follow-up
- [ ] Ten more critters. *Now:* `assets/critters.json` lists fifteen species: the five of M4, then `butterfly` (uncommon, berry) and `ladybug` (common, nut) in the meadow, `dragonfly` (uncommon, cookie) at the pond, `caterpillar` (common, berry), `fawn` (rare, nut) and `raccoon` (uncommon, cookie) in the new `woods` habitat, `turtle` (common, berry) and `seal` (rare, cookie) in `beach`, and `bat` (common, berry) and `mole` (uncommon, nut) in `cave`, each with an en and sv name and fact, a parts drawing and a sticker. The three new habitats have their words in both string tables and code-drawn icons, and one spawn zone each: `woods_west` on `woods`, `beach_west` on `pebble_beach` and `cave_entrance` in the Glow Cave's entrance room. The new species come out by day and by night and have no companion ability; the butterfly, dragonfly and bat flap their `wing` part in the shared idle. Snack Time, Follow the Bounce, the Sticker Book ("n/15"), the companion choice and the house wall's sticker picker pick them up from the data with no code of their own, and the map lint now looks for a species' habitat on all five maps with zones (village, meadow, woods, pebble_beach and glow_cave). What is still a stub: the ten species' part PNGs, part sheets and sticker PNGs are placeholders made without Inkscape, so a human still runs `make art` and checks them (ART-BIBLE "Wild critters"); the Sticker Book and sticker picker have no paging, so on a 320 by 180 CSS pixel screen they show only the stickers that fit (the phone and tablet sizes the layout tests check, 568 by 320 and 1024 by 768 CSS pixels, show all of them); and section 2.1's biome table still lists critters that are not among the fifteen (the owl, fox kit, mushroom sprite, glow-worm and crab)
- [ ] Three mini-dungeons with their own bosses. *Now:* the Bramble Thicket is a shady, not dark, four-room map off the Woods (entrance, a room that locks until its two Rolling Pinecones are defeated, a push-block room, and the Bristlecone's room), with a mossy stump checkpoint in the passage before the boss and the push-block puzzle gating the way there. "Shady" in this build means every solid wall carries a visible tree (decor), the same as the Woods, unlike the Grotto and Glow Cave's `dark` flag, which dims the whole room instead; there is no colour tint yet, placeholder art per Decision 14. The Bristlecone rolls at the critter, sheds a pinecone hazard when it bumps a wall, and is only vulnerable while dizzy from the bump; befriending it for the first time gives a Glow Seed and the Splash Boots, which open the `shallow_water` crossing toward Pebble Beach (M6). Pebble Beach is now a single sandy cove off that crossing: rocky cliffs (decor) ring a sea-facing edge of open water, and a signposted gap in the eastern cliff warps into the Shell Grotto. The Grotto is a dark, four-room dungeon (an entrance, a room that locks until its Sulky Slime and Grumpy Mushroom are both defeated, a step-tile puzzle room over a shallow-water floor, and the Cranky Crab's room), with a shell checkpoint in the passage before the boss and the step tiles gating the way there. The Crab scuttles sideways along the bottom row toward the critter's side, spits three slow bubbles, and is only vulnerable while tired after each spit; befriending it for the first time gives a Glow Seed, a Big Petal, which raises the critter's maximum petals by one, and the Sparkle Wand (see section 2.7). Beside Mayor Owl in the village stands the Big Tree, a `quest_prop` showing its sleepy sprite until the Sleepy Tree quest is done; behind a `shallow_water` brook its Roots warp opens once the critter holds the Splash Boots, into the Big Tree Roots: a four-room dungeon off the village (entrance, a push-block room, a key-under-pot room, and the Queen Grumblebee's room) peopled with Buzzy Bees and Rolling Pinecones. The Queen flies a wavy pass at the critter, puffs her cheeks and spits three honey-blobs (the Grub's blob rules reused), and is only vulnerable while she rests on her root knot after each spit; befriending her for the first time gives a Glow Seed and a Big Petal, filling the critter's five-petal maximum exactly. With all four bosses befriended and their Glow Seeds handed to Mayor Owl, "The Sleepy Tree" finishes: the Big Tree swaps to its awake sprite for good, and the reward is the `tree_waker` sticker and a Leaf Crown. What is still a stub: the awake Big Tree and the Leaf Crown are placeholder art (Decision 14)
- [ ] Hats and house decoration. *Now:* Grandma's Hat, the Glow Hat and the Leaf Crown are hats, worn from the backpack's third tab, Hats, which shows the hats the critter holds: a tap wears one, a tap on the worn one takes it off, one hat at a time. The worn hat is drawn over the critter's head in the world (one drawing per hat, `sprites/hats/<item id>.png`, for every view), is cosmetic only (section 2.2), and is saved with the inventory. The house has four `wall_slot` objects on its back wall; an empty slot shows a faint dashed outline, and pawing a slot opens a sticker picker listing every sticker that has a drawing (the fifteen critter species in `critters.json` order, then `tree_waker`), where an unlocked sticker is tapped to put it up, a locked one is a dark silhouette that does nothing, and a "Take down" button empties a filled slot. The same sticker may hang in several slots, and the wall is saved with the session (`decor`); a save from before this loads with no hat worn and a bare wall. What is still a stub: the three hat PNGs are placeholders made without Inkscape, so a human still runs `make art` and checks them; the wall has four fixed slots, in the house only, and takes stickers only, with no items, furniture or free placement; and the hat is drawn on the critter in the world only, not on the title screen's critter previews, the companion, villagers or dialogue portraits. The quest stickers `hat_hero`, `pie_helper`, `slime_calmer` and `mouse_friend` and the boss stickers (`grumbling_grub`, `bristlecone`, `cranky_crab`, `queen_grumblebee`) are unlocked and saved but cannot go on the wall until they have a drawing; drawing them, and adding them to the Sticker Book, is a follow-up. Known mismatch left for later: Grandma's Hat stays in the inventory and can be worn, although "The Missing Hat" has the critter bring it back to Grandma; a new line from Grandma, or handing the hat over, would make the story and the game agree
- [x] Follow the Bounce mini-game. *Now:* pawing a wild critter of an already befriended species opens it instead of Snack Time: three flowers, a three-step order with repeats allowed, unlimited tries with no penalty, Menu to leave, and a win that gives hearts only, no item or sticker; the flowers are code-drawn placeholder art; see the "Now" note in section 2.5

### Stretch goals (pick later)

Local co-op (a second player steers the companion with a gamepad and can
fight too), a Leaf Shield that blocks on its own while you stand still,
make-your-own-critter from parts, a tiny garden (plant a seed, berries after
you sleep), a birthday party event on a date set by a parent, photo mode
(saves a PNG), desktop and mobile store builds, optional cloud save through a
small Go server using a six-letter family code (no accounts).

Rough total to a playable vertical slice (M0 to M7): 5 to 6 months part-time,
plus the art time in 6.7.

## 6. Making the assets

### 6.1 Art direction on one page (write it down as `docs/ART-BIBLE.md` before drawing)

- **Mood words**: sunny, soft, round, friendly, storybook.
- **Look**: smooth vector shapes drawn at full screen resolution, never
  scaled-up pixels.
- **Palette**: pick one from Lospec and stick to it. Recommended: *Endesga 32*
  (bright, great for cute games), which the placeholder art uses, or
  *Resurrect 64* (more range). Load it into Inkscape as a swatch palette and
  never eyedrop colours from elsewhere.
- **Sizes**, in world pixels: tiles 16 by 16; player and villagers in a 32 by
  32 box (feet at bottom centre, collision box about 12 by 10 at the feet);
  small critters and enemies 16 or 24, the boss 48 by 48. Drawings are made at
  8 px per world pixel, so a tile is 128 by 128 px and a villager's box 256 by
  256. The UI is sized in CSS pixels, like the touch targets in section 3, and
  drawn at 2 px per CSS pixel: portraits about 160 by 160 with three
  expressions, stickers about 96 by 96 with a white "sticker" border, icons 32
  (HUD) and 64 (menus).
- **Shapes**: build everything from simple shapes (circles, ellipses, rounded
  triangles), as the M0 critter is. Big heads (about half the height), big
  eyes with a highlight, rounded everything, no sharp angles.
- **Enemies look grumpy, never scary**: furrowed eyebrows and a pout, no
  fangs, no blood, no glowing red eyes. A defeated enemy smiles.
- **Lines and shading**: characters and props get an outline about 1 world
  pixel thick (8 px in the drawing) in a darker version of the fill colour
  (not black); the ground gets none. Flat fills with one shade and one
  highlight per material; light from top-left; no textures, so kids get a
  clean read. Nothing thinner than half a world pixel, so details survive on
  a small laptop screen.
- **Contrast rule**: ground tiles are lighter and less saturated than
  characters, so characters pop.
- **Animation**: characters are sets of parts (head, body, ears, tail, feet,
  eyes) that the engine moves, turns and squashes, instead of drawn frames.
  Idle is a slow breathing squash and a blink every few seconds; walk is a
  bob with pattering feet and bouncing ears (the shared `bob`, `patter` and
  `wiggle` motions, which replaced the M0 critter's own bob); swing is a lean
  with the stick swept through an arc; hurt is a flash and a squash; small
  critters hop and squash on landing. Enemies: idle, move, telegraph, attack,
  hurt and poof, made the same way. Draw down, up and side views; the side
  view faces right and the engine mirrors it for left. Shared emote sprites
  (heart, exclamation, zzz, sweat, music note) float above anyone.
- **References**: Cozy Grove and Spiritfarer (soft, hand-drawn, cozy), Sago
  Mini and Toca Boca (simple shapes young children read at a glance), Animal
  Crossing, Link's Awakening (Switch), Tunic (for colour and softness).
  Collect screenshots in a PureRef board.

### 6.2 Tools

| Need | Recommended | Free alternative |
|---|---|---|
| Drawing | Inkscape (free; its command line does the export for `make art`) | Affinity (free since late 2025, with a Canva account) or Figma, exporting PNGs by hand |
| Animation | In code: the engine moves, turns and squashes each character's parts | |
| Maps | Tiled | LDtk |
| Sound effects | jsfxr or ChipTone (browser, instant) | Bfxr |
| Music | Bosca Ceoil Blue or BeepBox (browser) | LMMS, FamiStudio |
| Audio editing and conversion | Audacity, ffmpeg | |
| Fonts | Google Fonts: Fredoka, Baloo 2 or Nunito (rounded, readable, OFL licence, include å ä ö) | Andika (made for beginning readers) |
| Palettes | Lospec (download as a GIMP `.gpl` file, which Inkscape reads as swatches) | |
| Placeholder art while you build | Shapes drawn in code, as in M0; Kenney.nl (CC0, much of it in a flat vector style) | OpenGameArt (check each licence) |
| Reference boards | PureRef | |

AI image tools are fine for mood boards and quick concept drafts. Final art is
still redrawn as vector parts in the palette, for consistency, and each tool's
licence terms need checking.

### 6.3 Step by step: characters and enemies

1. Make the **style sheet first**: one grass tile, one tree, one critter, one
   enemy, one UI panel and one portrait, placed on a 320 by 180 world pixel
   mock screen (2560 by 1440 px in the drawing) and viewed on the tablet.
   Iterate until it feels cute. Show it to the kids and ask which one they
   like.
2. One Inkscape file per character, at 8 px per world pixel, with the palette
   loaded: a villager's 32 by 32 box is 256 by 256 px. Set the document's
   units to px with a scale of 1 (Document Properties), so a px in the
   drawing is a pixel in the PNG. Block the silhouette with circles and
   ellipses: head about 16 world pixels across, body about 10, feet at the
   bottom centre.
3. Flat colours, then the shade and highlight, then the outline, then eyes
   and highlight.
4. Split it into parts, each its own object with an id named `<view>_<part>`:
   `down_head`, `down_body`, `down_ear_left`, `down_tail`, and so on, plus
   spare parts for expressions (`down_eyes_closed`, `down_eyes_happy`). Draw
   the down, up and side views. Draw the side view facing right; the engine
   mirrors it about the feet (`flipX`) for a character facing left.
5. Mark the point each part turns around (the base of an ear, the root of the
   tail) with a tiny circle named `<view>_<part>_pivot`, and the feet with one
   named `<view>_feet`.
6. `make art` exports every part to its own PNG and writes a JSON file with
   where each part sits and turns, read from Inkscape's `--query-all`, so
   there are no hand-written offset tables.
7. Animate in code with a few motions every character shares: breathe, blink,
   bob, patter, wiggle, lean, squash and flash. A character's data,
   `assets/data/rigs/<id>.json`, picks the motions and their sizes and
   speeds. *Now:* the player fox uses its exported parts and the existing
   motions, including lean, squash and flash. Selecting another player
   character still needs game work; the README's Art section lists the fields.
8. Portrait: the same parts approach at 2 px per CSS pixel, with `neutral`,
   `happy` and `sad` made by swapping eyes and mouth.
9. Cheap variants: recolour a copy (Edit, Select Same, Fill Color), or share
   a body and swap head, ear and tail parts.
10. Enemies: the same process in a 16 by 16 or 24 by 24 box, with motions for
    `idle`, `move`, `telegraph`, `attack`, `hurt` and `poof`. The telegraph is
    the most important animation in the game: make it big and obvious (puff
    up, shake, flash) so a 5-year-old sees the attack coming.

Part budget per playable critter: 3 views of about 8 parts, plus spare eyes
and mouths and the stick, about 30 parts. Villagers: about 20 (or 8 if they
only face down). Small critters: 5 to 10. Enemies: about 12. The boss: about
20.

### 6.4 Step by step: tiles, props and maps

1. Base terrain on a 128 by 128 px page, which is one 16 by 16 world pixel
   tile: grass plus two or three variants, dirt path, sand, water (a few
   frames of moving ripples), cave floor, cliff edges. Keep the ground plain
   and soft. Anything that crosses an edge gets a copy 128 px over on the
   opposite side, so the tile wraps seamlessly.
2. Transitions: soft, wavy edges as a 16-tile corner set per pair (grass to
   dirt, grass to water, sand to water). Draw one edge and one corner, then
   duplicate, turn and mirror them. In Tiled, define a **Terrain Set** so you
   paint transitions with one brush.
3. Ground decorations to break up the plain ground: tufts, flowers, pebbles
   and leaves, placed freely as tile objects or scattered over a zone with a
   seeded random generator, as the M0 meadow does.
4. Props as separate images: tree (32 by 48 world pixels), bush, berry bush
   (full and empty), rock, fence set, sign, house (64 by 64) with door, chest
   (closed and open), pot, push block, flower switch (off and on), mushroom
   (off and on), bramble, plank bridge, room door (open and locked),
   sunflower checkpoint.
5. Interior set: floor, walls, window, bed, table, rug, shelf.
6. Tilesets in Tiled: `tileset_outdoor.png`, `tileset_indoor.png` and
   `tileset_cave.png` as regular tilesets; props and decorations as an
   *image collection* tileset so each keeps its own size.
7. Map layout in Tiled (orthogonal, 128 px tiles, about 40 by 30). Layers:
   `ground`, `decor`, `props` (object layer with tile objects, y-sorted),
   `above` (tree tops, roofs), `collision` (a one-tile "solid" tileset, or
   rectangles), `objects` (`player_spawn`, `npc` rectangles with `id`,
   where the rectangle is the area the villager wanders in, `warp` with
   `target_map` and `target_spawn`, `spawn_zone` with `habitat`, `enemy` with
   `id`, `room` rectangles with `locks_doors`, `item` (a point or rectangle)
   with `item_id` and optional `quest`, `trigger` with `event`, and the
   puzzle objects `push_block`, `flower_switch`, `mushroom` with `order` and
   `colour`, `painting`, `step_tile` with `order`, `pot` with optional
   `holds`, `door` with `key` or `puzzle`, and the gates `bramble` (one
   cell, cut by the Snippers) and `shallow_water` (a rectangle, waded with
   the Splash Boots), and `wall_slot` (one tile on a wall where a sticker
   can be put up); switches, mushrooms,
   paintings, step tiles and puzzle doors name their puzzle with `puzzle`,
   and a block may), and `gate` rectangles with `needs` (`light` or
   `quest`) and, for `needs: quest`, `quest` naming the quest whose end
   opens it. A closed gate is solid and drawn as a rock pile (light) or a
   broken bridge (quest) with a lantern or plank picture above it; it never
   closes on a critter standing in it. An `item` with `quest` is only shown while that quest
   is active, and a picked item stays gone for the rest of the playthrough. Map
   properties: `music`, `biome`, `dark`. *Now:* a dark map is covered by a
   light mask with a lantern light on the critter, and a firefly companion
   adds its own light of radius 40 around itself. The `lantern` item (a key
   item with `"ability": "light"`) opens a `light` gate, as a firefly companion does, but changes
   nothing about the light itself, and nothing in the game gives it yet.
   `EnteredArea` uses the map name, sent when the
   critter arrives on a map, until `trigger` objects exist. The
   loader divides Tiled's positions by 8, so the game works in world pixels.
8. Turn on "Repeat last export on save" in Tiled so the `.tmj` in
   `assets/maps/` is always current. Test with `go run ./cmd/game -map meadow`.

### 6.5 Step by step: UI, fonts, audio and voice

**UI**

- Panels drawn in code as rounded shapes with a soft shadow, like the M0
  speech bubble, or as 9-slice images where they need decoration; a button in
  normal and pressed states; a "next" arrow; a checkmark.
- Icon set at 32 and 64 CSS px: speech, footsteps, berry, hat, heart, star,
  sticker, backpack, gear, speaker, flags, snacks, key, lantern, zzz, stick,
  sturdy stick, wand.
- Petals HUD (full and empty petal), the boss's row of stars.
- Effects: swoosh arc, hit spark, poof cloud, flowers burst, spore cloud,
  dust puff.
- Virtual joystick (ring plus knob) and a big **paw-print** action button.
- Text at full resolution using Fredoka or Baloo 2 through Ebitengine's
  `text/v2`. Dialogue text about 1 cm tall on a tablet, at most two lines of
  about 40 characters.

**Sound effects** (jsfxr or ChipTone to WAV, then `ffmpeg -i x.wav -ac 1 -ar
44100 -c:a libvorbis -q:a 4 x.ogg`, mono at 44100 Hz): step, talk blip,
pickup, door, chest, quest start (three notes up), quest done (fanfare),
befriend success (sparkle), wrong snack (a soft "bwomp", never harsh), menu
tap, hearts, sparkle, zzz, swing whoosh, wand chime (a soft rising bell for
a sparkle swing), hit pop, hurt "oof", poof, heart
pickup, room lock and unlock chime, each boss's friendly grumble (the Grub,
the Bristlecone, the Cranky Crab and the Queen Grumblebee), and Follow the
Bounce's three flower notes (low, middle and high bell plings). Keep
everything soft and cap the master volume. *Now:* the 28 files in
`assets/audio/sfx/` are synthesised placeholders from `tools/audio` (`make
audio`); a hand-made jsfxr or ChipTone sound can replace any of them under the
same name (see 6.6).

**Music** (BeepBox or Bosca Ceoil to WAV, then OGG the same way at `-q:a 0`,
mono at 44100 Hz): four loops of 45 to 60 seconds for village, meadow, cave
and boss; 90 to 120 BPM, major or pentatonic, soft instruments. The boss track
is bouncy, not scary. Music is the biggest asset, so keep loops short. *Now:*
the four loops in `assets/audio/music/` are synthesised placeholders from
`tools/audio`; a BeepBox or Bosca Ceoil track can replace any of them under
the same name (see 6.6).

**Audio manager** (`internal/audio`): the game ships
`assets/audio/music/` and `assets/audio/sfx/`, embedded or in `assets.pack`
for the browser bundle (section 4.4), but not the critter voices.
The manager caps the master volume at 0.8, plays each map's `music` loop once
the browser unlocks audio on the first tap (on the desktop at once), and plays
the `step` sound at most every 0.3 seconds while the critter walks.

**Critter voices**: record about 20 syllables ("ba", "mi", "ko", ...) in a
high and a low voice and play one per couple of letters while the text types
out (the Animal Crossing trick). Cheap and charming. Read-aloud of the actual
words comes from the browser's speech voices; later, family-recorded lines can
replace them. *Now:* the 20 syllables (`ba bi bo da di do ka ki ko la li lo ma
mi mo na ni no pa pi`) in `assets/audio/voices/high/` and `voices/low/` are
synthesised placeholders from `tools/audio`; recorded syllables can replace
them under the same names (see 6.6).

**Fonts** must include Latin Extended for å, ä and ö. Fredoka, Baloo 2, Nunito
and Andika do, all under the SIL Open Font License (keep the licence
text in `CREDITS.md`).

### 6.6 Pipeline and folders

```
assets-src/   Inkscape .svg, .tmx/.tsx, BeepBox .json   (sources of truth; the audio's source of truth is the Go code in tools/audio/synth/)
assets/       exported; embedded, or packed into assets.pack for the browser bundle
  sprites/    critters/fox/*.png + fox.json (where parts sit and turn), npcs/, enemies/, props/, decor/, effects/, ui/, emotes/, stickers/, portraits/
  tiles/      tileset_outdoor.png ...
  maps/       village.tmj, meadow.tmj, ...
  audio/      music/*.ogg, sfx/*.ogg, voices/high/*.ogg, voices/low/*.ogg   (written by make audio)
  fonts/      Fredoka-Medium.ttf
  data/       critters.json, enemies.json, pots.json, items.json, bosses.json, quests/*.json, dialogue/*.json, rigs/*.json (a character's motions, sizes and speeds), strings/sv.json, strings/en.json
```

- `make art` runs `go run ./tools/art`, a Go command (logic in
  `tools/art/artexport`) that drives Inkscape 1.x's command line over the
  SVGs in `assets-src/sprites/` and `assets-src/tiles/` that are newer than
  their export (`make art ART_ARGS=-force` exports all of them;
  `INKSCAPE=/path/to/inkscape` when it is not on `PATH`). The folder decides
  the kind of drawing. A character in `assets-src/sprites/critters/`,
  `npcs/` or `enemies/`, for example `critters/fox.svg`, becomes one PNG per
  `<view>_<part>` object plus `fox.json` in `assets/sprites/critters/fox/`;
  the JSON gives each part's box and pivot in world pixels from the
  `<view>_feet` marker, read from `--query-all`, and PNGs of parts no longer
  in the drawing are deleted. Every other drawing (props, decor, effects,
  ui, emotes, stickers, portraits, tiles) becomes one PNG of its page at the
  mirrored path, for example `assets/tiles/tileset_outdoor.png` or
  `assets/sprites/portraits/mayor_owl_happy.png`. Everything is exported at
  1 drawing px per PNG px: 8 px per world pixel for world art, 2 px per CSS
  pixel for UI art, stickers and portraits. Every exported PNG is then
  reduced to at most 256 colours and compressed as tightly as it goes
  (`tools/art/pngopt`), unless its path is listed in
  `tools/art/lossless.txt`; `make artopt` does the same to the PNGs already
  in `assets/`, and keeps every colour of `web/icons/`, without Inkscape.
  Only whole parts get a `<view>_` id: a named object
  inside a part, such as `down_head_shine`, is exported as a part of its own.
  The player, villagers and their portraits, enemies, boss, wild critters,
  matching scenery, the stick swing, flowers, sparkles, sweat and parts of the
  interface use exported art. Unmatched graphics such as the Grub's projectiles,
  roofs, doors and the dialogue close cross remain code-drawn, alongside
  dynamic lighting and shadows. Replaced artwork no longer has code-drawn
  fallbacks, and its PNGs are required. The
  exporter's tests use a fake Inkscape; `go test -tags inkscape ./tools/art/...`
  runs the real one on a machine that has it.
- `make audio` runs `go run ./tools/audio`, a Go command (logic in
  `tools/audio/audioexport`) that renders every sound in the catalog of
  `tools/audio/synth` (sound effects, music loops and critter-voice syllables,
  all synthesised in code) to a mono 44100 Hz WAV in `build/audio-src/`, which
  is not committed, and encodes it with ffmpeg (`-map_metadata -1 -bitexact
  -ac 1 -c:a libvorbis`, `-q:a 4` for sound effects and voices, `-q:a 0` for
  music) to its OGG under `assets/audio/` (`FFMPEG=/path/to/ffmpeg` when it is
  not on `PATH`). It always re-encodes everything and deletes OGG files under
  `assets/audio/` that the catalog no longer lists. The exporter's tests use a
  fake ffmpeg; `go test -tags ffmpeg ./tools/audio/...` runs the real one, and
  a lint test checks the committed OGG files against the catalog (mono Ogg
  Vorbis, length per kind, 3 MB in total). A hand-made file that replaces a
  synthesised one needs its catalog entry changed too, or the next `make
  audio` overwrites it.
- `make check` runs gofmt, `go mod tidy -diff`, vet for desktop and browser
  and every test, which will include the content lint test; `make web` builds
  the wasm bundle, `main.wasm` plus `assets.pack`, into `build/web/`.
- Naming: lower_snake_case, one drawing per character, parts named
  `<view>_<part>`.
- Licences: prefer CC0; CC-BY needs an entry in `CREDITS.md`; avoid NC and ND
  material in case the game is ever sold. Decide a licence for your own art
  too (the repo is MIT, which covers code; art can be the same or CC-BY). The
  synthesised audio is CC0 (see `CREDITS.md`).

### 6.7 Asset list for the vertical slice (rough first-timer hours)

| Asset | Count | Hours |
|---|---|---|
| Terrain tiles and transitions, with plain ground | about 40 | 8 to 10 |
| Ground decorations (tufts, flowers, pebbles, leaves) | about 15 | 3 |
| Props and interiors | about 30 | 10 |
| Playable critters for the slice: the fox, and the bunny and hedgehog as swaps, as parts in three views (M8 adds nine more characters) | 3 | 8 to 10 |
| Villagers | 5 | 10 to 12 |
| Wild critters | 5 | 6 to 8 |
| Enemies (slime, thistle beast, mushroom) | 3 | 8 to 10 |
| Boss (the Grumbling Grub) | 1 | 5 to 6 |
| Portraits (three expressions each, by swapping eyes and mouths) | 6 | 6 |
| UI, icons, pad, logo, petals, effects | about 55 pieces | 12 |
| Sound effects | about 22 | 4 |
| Music loops | 4 | 8 |
| **Total** | | **about 90 to 100** |

Strategy for a non-artist: build the whole game on placeholders (shapes drawn
in code, CC0 packs), replace one category at a time, build characters from
circles and ellipses, let the code animate parts instead of drawing frames,
and reuse a base body with colour swaps. The animation code (breathe, blink,
bob, lean, squash) is engine work in M1 and M5, not art time. Buying a pack in
a matching smooth style (5 to 30 EUR) or commissioning a few key characters is
a legitimate shortcut.

## 7. Suggestions beyond the brief

1. **Read-aloud plus icons** is the single biggest accessibility win for 5 and
   6-year-olds. Build it in M2, not later.
2. **Tap-to-walk as the default touch control** turns the game into
   point-and-click for the youngest.
3. **Two languages from day one**; never hard-code a string.
4. **Smooth art, full-res text**: the world is drawn at full screen
   resolution, so shapes stay soft and text stays crisp and readable.
5. **Age presets** ("Little Explorer" and "Explorer") instead of a difficulty
   menu.
6. **Grumpies become friends.** Every enemy is a grumpy version of a critter.
   Calm five of a kind and it appears in the sticker book; every boss turns
   into a friend when beaten. Fights feed the collecting loop instead of
   fighting it.
7. **PWA**: an icon on the tablet home screen that works offline, including in
   the car.
8. **Make-your-own-critter**: pick ears, tails, patterns and colours from the
   game's parts and palette, and paint on the body with a finger. Cheap with
   critters made of parts, huge for kids.
9. **Birthday party event**: a parent sets a date in settings and the village
   celebrates that day.
10. **Photo mode**: one button saves a screenshot for showing grandparents.
11. **Skip real-world GPS**: browsers have no step counter, and outdoor play
    with a tablet is a poor fit for ages 5 to 9. Take the collecting loop,
    leave the walking.
12. **Content as data**, so adding a quest is adding a JSON file, and the
    content lint test catches mistakes.
13. **Playtest protocol**: 10-minute sessions, sit behind, say nothing, write
    down every place they look lost or ask "what now?" in
    `docs/PLAYTEST-LOG.md`. Ask "what would you do next?" rather than
    explaining.
14. Later, a **tiny Go server** for family cloud saves via a short code (no
    accounts, no email). The save types are the same Go structs on both sides.

## 8. Risks

| Risk | Mitigation |
|---|---|
| WASM size and first load on tablets | Brotli hosting, short music loops, a size budget checked in CI, a loading screen with progress |
| Browser audio blocked until a gesture | "Tap to start" overlay; the audio manager unlocks on first input |
| iOS Safari quirks (memory, touch, speech, no orientation lock) | Test on an iPad from M0; orientation hint; keep memory under about 300 MB |
| Fights too hard or too scary for the youngest | Telegraphs of at least 0.6 s, generous hitboxes, slow petal regrowth, age presets, Peaceful mode, grumpy-not-monstrous art rule, playtests with real 5-year-olds |
| Accidental swings at villagers or during dialogue | Interact has priority over swing; villagers have no hurt-box; overlays swallow the paw button |
| Art is the long pole | Placeholders drawn in code and CC0 packs first; art bible; parts animated in code instead of drawn frames; colour swaps |
| Smooth art is 1:1 at only one scale, and larger than pixel art | Export at 8 px per world pixel, 1:1 on a 2048 by 1536 iPad and a little softer elsewhere; vector sources make another density one more export; fetch art at runtime if the bundle passes the size budget |
| Scope creep | Vertical slice M0 to M7 before any content expansion; the stretch list stays a list |
| Save data lost when browser storage is cleared | Autosave often; export and import "magic word"; later an optional cloud save |
| Text too hard for 5-year-olds | Icons everywhere, read-aloud, max two lines, playtests |
| Go GC pauses in WASM | Avoid per-frame allocations, reuse `DrawImageOptions`, draw only visible tiles |

## 9. Decision log

| Date | Decision | Alternatives | Reason |
|---|---|---|---|
| 2026-11-27 | Ebitengine v2 compiled to WebAssembly | Go server plus TS client; Godot | One language, one codebase for web and desktop |
| 2026-11-27 | Tiled JSON maps with our own loader | LDtk; go-tiled with TMX | Mature editor, terrain brushes, object layers; the JSON is simple |
| 2026-11-27 | 16 px tiles, 32 px characters, 180 px logical height, adaptive width | 32 px tiles; fixed 16:9 | Cheap tiles, cute characters, no letterboxing on iPad |
| 2026-11-27 | UI and text at full resolution | Pixel fonts at world resolution | Readability for early readers |
| 2026-11-27 | Tap-to-walk as the default on touch | Virtual pad only | Easiest for 5-year-olds |
| 2026-11-27 | Day and night change by sleeping | Real-time clock | Deterministic and kid-controlled |
| 2026-11-27 | Real-time action fights on the paw button, telegraphed enemies, petals and nap, age presets, Peaceful mode | Boop-only grumpies; turn-based critter battles; both | The Zelda and Kitaria feel the game is modelled on, kept to one stick and one button, never a game over. Turn-based would be a second game mode and more reading. |
| 2026-11-27 | localStorage and file saves, no accounts | Backend with logins | Pillar 6 |
| 2026-11-27 | sv and en from day one | English only | Needed at home; retrofitting is painful |
| 2026-11-27 | View: the largest whole-number scale that shows at least 240 by 180 world px; the world fills the screen at that scale, up to 480 by 240 | A fixed 180 px height with adaptive width | A 2048 by 1536 iPad fills the screen at scale 8 instead of getting a border, and very wide or very tall screens cannot see too much of a map |
| 2026-11-27 | Input reports Pointing, a finger or mouse button held at a point, instead of a one-off TapAt | TapAt events | One rule covers tap-to-walk and leading the critter with a held finger; a tap is a short hold |
| 2026-11-27 | Smooth art drawn at full screen resolution, replacing pixel art drawn small and scaled up; sizes stay in world pixels at a whole-number scale | Pixel art; finer pixel art at a higher logical resolution | Pixel art and smooth art were compared with the same placeholder art, and the smooth version looked better. Finer pixels would still look pixelated, with more pixels to draw. Keeping world pixels and the whole-number scale left maps, collision, the camera and their tests as they were, and tiles still meet on whole screen pixels |
| 2026-11-27 | Art drawn in Inkscape and exported by `make art` to PNG at 8 px per world pixel; characters are parts animated in code | Aseprite frames; SVG drawn at run time (for example with oksvg); Spine | Free, with a command line for the export, and 1:1 at scale 8. Parts and code motions avoid drawing every frame, the slow part of smooth art. SVG drawn at run time would be sharp at every scale, but Go's SVG renderers support only part of SVG, and drawing it costs load time in the browser |
| 2026-11-27 | Endesga 32 palette for all game art (`assets-src/palettes/endesga_32.gpl`) | Resurrect 64; custom palette | Bright and warm for a cute storybook look, small enough to keep fills and darker outlines consistent across drawings, and already used by the M0 placeholder art |
| 2026-11-28 | Quest-bound map items: an `item` object with `quest` is only shown while that quest is active, and a picked item stays gone for the playthrough | Items always shown; items back on every visit | A collect step only counts pickups made while it is the current step, so a hat picked up before the quest would leave the quest unfinishable; items coming back would make berries endless |
| 2026-11-29 | The age preset is stored per save slot as `preset` in the save (`"explorer"` or `"little-explorer"`); `""` or a value that is not a preset shows the picker on the next start. A `-preset` or `?preset=` start option wins over the saved preset and replaces it | A preset for the whole device; a start option only | Siblings share a tablet but each has a slot, and a saved pick is not asked again. The field is additive, so older saves load as "not picked yet" with no version bump and get the picker |
| 2026-11-29 | A changed preset applies to enemies from the next spawn (map entry or nap); enemies already on the map keep their stats | Rescale the enemies on the map at once | Spawning is the only place enemy stats and `explorer_only` apply, and changing a fight midway would be confusing |
| 2026-11-28 | Solved puzzles, opened key doors and collected keys are remembered for the playthrough; unsolved puzzles and pots start over on entering a map or napping | Everything starts over on every visit; every piece's state is kept | A solved room must stay solved and a spent key must never leave a door locked, while starting an unsolved room over is how a block pushed into a corner is freed, and pots standing again keep their hearts coming. The save keeps the solved puzzles and unlocked key doors with the inventory and picked items, so a reload never finds a key spent on a door that is locked again |
| 2026-11-30 | A quest's first step may be a collect step with `"count_held": true`: on accept it counts the items already held, capped at its count, and moves on when that fills it. Only "The Sleepy Tree" uses it, for Glow Seeds | Count only pickups made while the step is current, as every other collect step does; hand out the Grub's seed only once the quest is active | The Grub gives its Glow Seed once, guarded by its sticker, and a child may beat the cave before talking to Mayor Owl. Without counting held seeds, that seed could never count and the main quest could never be finished. The inventory is read once, at the accept, and an `ItemCollected` only counts while the quest is active, so no seed counts twice. Other collect steps keep counting only new pickups, so berries picked earlier do not finish Berry Pie on the spot |
| 2026-11-29 | Cut brambles stay cut; shallow water opens while the boots are carried | Brambles grow back on every visit; water that closes again when the boots are not carried | What opens the way stays open, as with key doors, and the save keeps the cut brambles. The Splash Boots are a key item that is never used up, so the water needs no saved state: it opens whenever the boots are carried, also on the tick they are picked up, and never closes on a critter standing in it |
| 2026-12-04 | The browser bundle fetches its art, audio, maps, data and fonts as `assets.pack`, an uncompressed zip mounted at start under the `packassets` build tag; PNGs are reduced to 256 colours and music is encoded at `-q:a 0` | Keep everything embedded; fetch each file on its own; lower the export density to 4 px per world pixel | Media inside the module was held twice in memory and made `main.wasm` 3.7 MB bigger; one fetched file keeps loading to one request and needs no async loading in the game loop. The colour and music cuts take about 2.2 MB off the gzipped download without changing size, shape, transparency or sample rate, where a lower density would soften the art on an iPad (section 4.4) |
| 2026-12-22 | v2: a 3D rebuild in TypeScript with three.js, for the browser only, in [`v2/`](../v2/README.md) beside v1 | Staying on Go and Ebitengine | Section 4.1's reasons no longer apply. It chose Ebitengine as a 2D game library, and v2 is a 3D game. It also chose one language and one codebase for web and desktop, and v2 is for the browser only: an app to install on tablets (a PWA), with no native desktop or `ebitenmobile` builds. How v2 differs: TypeScript compiled to plain JavaScript, with no Go and no WASM; plain files with a hash in their names instead of v1's single `assets.pack`; and a UI in HTML and CSS. The approach is a 2.5D world first, with v2 growing next to v1, which stays playable until v2 can replace it (#120) |
| 2026-12-23 | "Go" after the v2 slice: the rest of the game is ported to v2, and v1 is frozen for new features and only gets bug fixes | "No-go"; a change of course | Decided on the look of the slice, before its numbers were measured. The freeze keeps the two games from drifting apart. See [V2-SLICE.md](V2-SLICE.md#the-decision) |
| 2026-12-23 | v2's characters are 3D models, built from primitives in code | Flat sprites; models made in Blender | 3D was confirmed on 2026-12-22 (#133), and building the models in code was chosen after comparing the fox on the tablet. They get the same look as the props and are built with the same tools, with no Blender, no export and no texture to convert. See [ART-DIRECTION.md](ART-DIRECTION.md#the-decision) |
| 2026-12-24 | v2 moves to the main URL once three things are done: [the checklist](V2-PARITY.md) is ticked on the tablet, v2 has sound (#143), and v2 has run at `/v2/` on the real site. v1 is then kept, frozen, at `/v1/` on the same origin | Replacing v1 as soon as the code of v2 is done; taking v1 away; keeping v2 at `/v2/` | The checklist was written without playing, so a playthrough has to confirm it first. v1 stays on the same origin because saves are per origin: from another one, a child's games would be gone. The switch is not made yet and is its own work item. It must handle the base paths of both games, the handover from v1's service worker at the site root, a redirect from `/v2/`, and a check by hand of the saves in an app installed on an iPad |

## Appendix A: data format sketches

A critter:

```json
{
  "id": "firefly",
  "name": {"en": "Firefly", "sv": "Eldfluga"},
  "habitat": "pond",
  "activeAt": ["night"],
  "likes": "berry",
  "rarity": "uncommon",
  "sprite": "critters/firefly",
  "ability": "light",
  "fact": {"en": "Fireflies glow to say hello.", "sv": "Eldflugor lyser för att säga hej."}
}
```

An enemy (behaviours are code; everything else is data):

```json
{
  "id": "sulky_slime",
  "name": {"en": "Sulky Slime", "sv": "Surt Slem"},
  "sprite": "enemies/sulky_slime",
  "behaviour": "hop_toward",
  "hp": 1,
  "damage": 1,
  "speed": 30,
  "telegraphSeconds": 0.6,
  "drops": [{"item": "heart", "chance": 0.5}, {"item": "berry", "chance": 0.2}],
  "littleExplorer": {"hp": 1, "damage": 1, "speed": 20},
  "sticker": "calm_slime",
  "stickerAfter": 5
}
```

A quest:

```json
{
  "id": "missing_hat",
  "giver": "grandma_hedgehog",
  "title": {"en": "The Missing Hat", "sv": "Den försvunna hatten"},
  "steps": [
    {"type": "goto",    "target": "meadow",                   "icon": "footsteps"},
    {"type": "collect", "item": "grandmas_hat", "count": 1,   "icon": "hat"},
    {"type": "talk",    "npc": "grandma_hedgehog",            "icon": "speech"}
  ],
  "reward": {"sticker": "hat_hero", "item": "cookie"}
}
```

An optional `"main": true` marks a main quest; without it a quest is a side
quest. At most one main and two side quests are active at once, and starting
one more of a full kind is refused.

An optional `"count_held": true` on a quest's first step, which must then be
a collect step, makes that step count the items already held when the quest
is accepted, up to its count, as "The Sleepy Tree" does for Glow Seeds.
Without it a collect step counts only items picked up while it is the
current step. `count_held` anywhere else stops the quest from loading.

A talk step may also name the companion that must follow the player and the
time of day (`"day"` or `"night"`) it counts in; other step types take
neither. "Scared Little Mouse" ends with
`{"type": "talk", "npc": "pip_mouse", "companion": "firefly", "time": "night", "icon": "speech"}`.

A fight step inside a quest: `{"type": "defeat", "enemy": "sulky_slime", "count": 3, "icon": "stick"}`

A dialogue file:

```json
{
  "npc": "grandma_hedgehog",
  "nodes": {
    "start": {
      "if": [{"quest": "missing_hat", "is": "available"}],
      "lines": [
        {"text": "grandma.hat.1", "face": "sad"},
        {"text": "grandma.hat.2", "face": "neutral"}
      ],
      "choices": [
        {"text": "ui.yes",   "icon": "check", "do": [{"startQuest": "missing_hat"}], "goto": "thanks"},
        {"text": "ui.later", "icon": "cross", "goto": "end"}
      ]
    },
    "thanks": {
      "lines": [
        {"text": "grandma.hat.thanks", "face": "happy"}
      ]
    }
  }
}
```

Rules of a dialogue file (`internal/dialogue`):

- Entry nodes are the nodes with an `if` key. A conversation starts at the
  first entry node, in file order, whose conditions all hold; `"if": []`
  always holds, so it works as the fallback (daily chatter). A node without
  `if`, like `thanks`, is only reached by a `goto`, and its `if` is never
  checked on a `goto`.
- `end` is reserved: `"goto": "end"` ends the conversation, a choice without
  `goto` ends it too, and a node may not be called `end`. A node without
  choices ends the conversation after its last line.
- A node has at least one line and at most two choices. The choices appear
  with the node's last line, and the player must pick one to go on.
- Choosing runs the choice's `do` actions in order, then follows its `goto`.
- A `goto` to a node that is not in the file is a load error, as are more
  than two choices.
- `text` values are string-table keys. Conditions and actions are passed to
  the game unchanged, so the dialogue package knows nothing about quests or
  flags.
- The game answers a `{"time": "day"}` or `{"time": "night"}` condition: it
  holds when it names the current time of day, and any other `time` value is
  an error, so a typo fails loudly instead of never matching. Every other
  condition, such as a quest or companion condition, goes to
  `internal/session`, which interprets it.

Conditions and actions (`internal/session`):

- The condition `{"quest": id, "is": s}` holds when quest `id` is:
  `not_started`, not started yet; `available`, not started and the quest log
  has room to start it (offer nodes use this, so a full log falls through to
  the chatter node); `active`, being worked on; `done`, finished.
- `"step": n` may only go with `"is": "active"`, and then the condition holds
  only while the quest is on step `n`, counted from 0. Grandma Hedgehog's
  hand-in node uses `{"quest": "missing_hat", "is": "active", "step": 2}`.
- The condition `{"companion": id}` holds while the critter species `id` is
  the companion following the player, and not with another companion or
  none. Pip's hand-in node uses it with `{"time": "night"}`.
- The action `{"startQuest": id}` starts the quest. Starting a quest that is
  unknown, active, done or whose kind is full is an error.
- An unknown key, an unknown `is` value, a quest id that has no quest file,
  `step` with anything but `active`, an empty `companion`, or `companion`
  together with `quest`, `is` or `step` is an error naming the JSON.

A string table (`strings/sv.json`):

```json
{"grandma.hat.1": "Åh nej! Min hatt blåste bort.", "grandma.hat.2": "Kan du titta på ängen?", "ui.yes": "Ja!", "ui.later": "Senare"}
```

## Appendix B: commands

```bash
# project
go mod init github.com/Elpulgo/critterkingdom
go get github.com/hajimehoshi/ebiten/v2@latest          # needs Go 1.25 or later

# run on desktop
go run ./cmd/game

# run in the browser (rebuilds on every reload)
go get -tool github.com/hajimehoshi/wasmserve@latest        # once; pins it in go.mod
go tool wasmserve ./cmd/game                                # then open http://localhost:8080/web/

# build the web bundle
make web    # ends with make size; or by hand:
GOOS=js GOARCH=wasm go build -tags packassets -trimpath -ldflags="-s -w" -o build/web/main.wasm ./cmd/game
go run ./tools/pack -src assets -out build/web/assets.pack   # art, audio, maps, data and fonts
cp -R web/. build/web/ && rm -f build/web/*_test.go         # page, loader, manifest, icons, worker
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" build/web/      # Go 1.23 and older: misc/wasm/wasm_exec.js
# then write both sizes into build/web/index.html in place of __WASM_SIZE__ and __ASSETS_SIZE__
make size   # gzip every file of build/web and fail over the 15 MB budget; by hand:
go run ./tools/size -dir build/web

# assets
make art    # export changed drawings; ART_ARGS=-force for all, INKSCAPE=/path/to/inkscape if not on PATH
make artopt # shrink the PNGs already in assets/ (256 colours) and web/icons/ (lossless); no Inkscape
make audio  # render every sound to assets/audio/*.ogg; FFMPEG=/path/to/ffmpeg if not on PATH
# what make art runs for each part of a character, by hand:
inkscape assets-src/sprites/critters/fox.svg --query-all    # id,x,y,width,height of every object
inkscape assets-src/sprites/critters/fox.svg --export-type=png --export-id=down_head --export-id-only \
  --export-area-snap --export-dpi=96 \
  --export-filename=assets/sprites/critters/fox/down_head.png   # one part, at 8 px per world pixel
# what make audio runs per sound, by hand (-q:a 0 for music); -ac 1 makes it mono, which the lint test
# requires, and -map_metadata -1 -bitexact keep the output the same from run to run:
ffmpeg -y -i in.wav -map_metadata -1 -bitexact -ac 1 -c:a libvorbis -q:a 4 out.ogg

# tests
go test ./...
```

## Appendix C: links

- Ebitengine: https://ebitengine.org/ and the WebAssembly guide https://ebitengine.org/en/documents/webassembly.html
- Ebitengine 2.10 release notes: https://ebitengine.org/en/documents/2.10.html
- wasmserve: https://github.com/hajimehoshi/wasmserve
- Ebitengine text/v2: https://pkg.go.dev/github.com/hajimehoshi/ebiten/v2/text/v2
- ebitenui (if the UI grows): https://github.com/ebitenui/ebitenui
- go-tiled (TMX loader): https://github.com/lafriks/go-tiled
- Tiled: https://www.mapeditor.org/ and terrain sets https://doc.mapeditor.org/en/stable/manual/terrain/
- LDtk: https://ldtk.io/
- Inkscape: https://inkscape.org/ and its command line https://inkscape.org/doc/inkscape-man.html
- Lospec palettes: https://lospec.com/palette-list
- Kenney (CC0 assets): https://kenney.nl/assets
- jsfxr: https://sfxr.me/ and ChipTone: https://sfbgames.itch.io/chiptone
- BeepBox: https://www.beepbox.co/ and Bosca Ceoil Blue: https://github.com/YuriSizov/boscaceoil-blue
- Google Fonts: https://fonts.google.com/
- Web Speech API: https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis
