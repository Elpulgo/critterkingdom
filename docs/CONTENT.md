# Adding content

Most of Critter Kingdom is data: JSON files in `assets/data/`,
`assets/critters.json`, Tiled maps in `assets/maps/` and exported art in
`assets/sprites/`. This page says, file by file, how to add each kind of
content, and which kinds still need a code change. Every file under `assets/`
is embedded into the game (or, for the browser bundle, packed into
`assets.pack`), so a new file is picked up by the next build with no code
edit.

[PLAN.md](PLAN.md) explains why: behaviours are code, stats are data.
[ART-BIBLE.md](ART-BIBLE.md) says how to draw the art, and the
[Maps](../README.md#maps) section of the README lists every map object and
its properties.

## Checking a change

v1 (Go) and v2 (TypeScript, in `v2/`) read the same files in `assets/`, and
each has its own checks. After any content change, run both from the root
folder:

```sh
make test
(cd v2 && npm test)
```

v2 needs Node and one `npm install` first, see
[Getting started](../v2/README.md#getting-started) in its README. What
`npm test` checks, and what only `make test` finds, is under
[Content data](../v2/README.md#content-data) there. The rest of this section
is about v1's checks, except where it names v2.

The content lint in `internal/content` loads every embedded data file and
reports each broken reference with the file, the entry and the name it could
not find, for example `quest missing_hat step 1 (collect): item
"grandmas_hatt" is not in the item catalog`. The map rules (warps, spawns,
enemies, items and pots on a map, music) live beside it in
`internal/assets/maps_lint_test.go`. A file that does not parse at all, or
breaks a rule its own loader checks, fails the loader's test with an error
naming the file and the entry.

A new data format must be read by both versions' checks. In v1 that is the
lint: `TestEmbeddedDataFiles_AreEachReadByTheLint` fails for any embedded
`*.json` or `*.tmj` the lint does not read. In v2 it is
`v2/tools/content/readContent.ts`: `v2/tools/content/shippedContent.test.ts`
fails for any `.json` or `.tmj` under `assets/` it does not read.

A few tests pin the shipped content by name, for example the list of
villagers with a dialogue file in
`TestLoadDialogues_TheFourVillagersCanEachStartAConversationWhenNoConditionHolds`
(`internal/assets/dialogues_test.go`) and the enemies on the meadow and the
test room in `internal/assets/maps_lint_test.go`. When one of those fails
because of the content you added, add your new id to its list.

To see the change in the game, `make run`, or `make run ARGS='-map <name>'`
to start on a given map.

## An item

Edit `assets/data/items.json`, one array entry per item:

```json
{"id": "lantern", "name": {"en": "Lantern", "sv": "Lykta"}, "icon": "lantern", "key": true, "ability": "light"}
```

| Field | Needed | Meaning |
|---|---|---|
| `id` | yes | Unique id, used by quests, maps, drops and saves. Never rename a shipped one: saves hold it |
| `name` | yes | Display name, with both `en` and `sv` |
| `icon` | yes | The picture the interface draws for the item (quest rewards, the sticker book's snack, Snack Time) |
| `key` | no, false | A key item, such as a quest item. A key item is never offered in Snack Time |
| `snack` | no, false | A critter may be offered it in Snack Time. The catalog needs at least three snacks |
| `ability` | no | What holding it lets the critter do: `light`, `cut_bramble`, `wade` or `extra_petal` (see below) |
| `pickup` | no | The image it is drawn with while it lies in the world: a PNG under `assets/sprites/ui/`, named without `.png`, for example `icons/berry_64` or `petal_full`. Without it the item is drawn as a pulsing star |
| `hat` | no, false | A hat the critter can wear on its head. Wearing it is only for looks: it changes no ability. Its drawing lives at `assets-src/sprites/hats/<id>.svg`, exported to `assets/sprites/hats/<id>.png` |

The abilities:

| `ability` | What holding the item does | Shipped item |
|---|---|---|
| `light` | Opens a `light` gate, as a firefly companion does | `lantern` |
| `cut_bramble` | Cuts a `bramble` the critter paws; the item is not used up | `snippers` |
| `wade` | Opens every `shallow_water` gate while it is held | `splash_boots` |
| `extra_petal` | Raises the critter's petal maximum by one for each held | `big_petal` |

Any other `ability` stops the catalog from loading, with an error naming the
item. A new ability is code (see [What still needs code](#what-still-needs-code)).

The `icon` is drawn by the vector icons in `internal/ui/icons.go` and, in
Snack Time, by `internal/minigame/snacktime_draw.go`. An icon they do not
draw shows a yellow star, or a plain disc in Snack Time; adding a picture
there is code.

Art: a `pickup` needs its PNG in `assets/sprites/ui/`, drawn as an SVG under
`assets-src/sprites/ui/` and exported with `make art`. The lint reports an
item whose `pickup` has no image. A `hat` needs its drawing at
`assets-src/sprites/hats/<id>.svg` (see the Art Bible's Hats section) and its
PNG at `assets/sprites/hats/<id>.png`; the lint reports a hat with no PNG.
The game puts an item in the world through a map `item` object (`item_id`,
optional `quest`), a pot's `holds`, an enemy or pot drop, a quest reward or a
boss reward; the lint checks that each of those names an item of the catalog.

## A quest

Add one file, `assets/data/quests/<id>.json`. The loader reads every
`*.json` in that folder, so nothing else lists it.

```json
{
  "id": "missing_hat",
  "giver": "grandma_hedgehog",
  "title": {"en": "The Missing Hat", "sv": "Den försvunna hatten"},
  "steps": [
    {"type": "goto",    "target": "meadow",                 "icon": "footsteps"},
    {"type": "collect", "item": "grandmas_hat", "count": 1, "icon": "hat"},
    {"type": "talk",    "npc": "grandma_hedgehog",          "icon": "speech"}
  ],
  "reward": {"sticker": "hat_hero", "item": "cookie"}
}
```

| Field | Needed | Meaning |
|---|---|---|
| `id` | yes | Unique across all quest files |
| `giver` | yes | The villager who hands it out; must be a known villager placed on a map |
| `main` | no, false | `true` makes it a main quest. At most one main and two side quests are active at once |
| `title` | yes | Shown in the quest log, with both `en` and `sv` |
| `steps` | yes | At least one step, done in order |
| `reward` | no | `sticker` (a sticker id) and `item` (an item id), both optional |

Step types and the fields each needs: `talk` (`npc`, optional `companion`, a
species id, and `time`, `day` or `night`), `goto` (`target`, an embedded map
name), `collect` (`item`, `count`), `deliver` (`item`, `npc`, `count`),
`befriend` (`critter`, a species id), `find` (`target`), `puzzle` (`room`),
`defeat` (`enemy`, an `enemies.json` id, `count`) and `clear` (`room`). A
missing `count` is 1. `count_held: true` is allowed only on a first
`collect` step, and counts the items already held when the quest starts.
Every step takes an `icon`, the picture the tracker draws for it, from the
icons `internal/ui/icons.go` draws (`footsteps`, `speech`, `hat`, `berry`,
`cookie` and so on); another name shows a star.

The quest starts from a dialogue: add a node to the giver's dialogue file
with the action `{"startQuest": "<id>"}`, usually behind the condition
`{"quest": "<id>", "is": "available"}`. Appendix A of [PLAN.md](PLAN.md#appendix-a-data-format-sketches)
lists the conditions and actions. Any item the quest asks for must be
somewhere the player can get it, for example a map `item` object with
`"quest": "<id>"`, which shows only while the quest is active.

No art is needed.

## A villager with dialogue

A villager is its art folder: the folders in `assets/sprites/npcs/` are the
villagers, and the game loads every one of them. To add one with the id
`<id>`:

1. Art: draw the villager as parts in `assets-src/sprites/npcs/<id>.svg` and
   its three portraits in `assets-src/sprites/portraits/<id>_neutral.svg`,
   `<id>_happy.svg` and `<id>_sad.svg`, then run `make art`. That writes the
   part sheet `assets/sprites/npcs/<id>/<id>.json` with one PNG per part, and
   `assets/sprites/portraits/<id>_<face>.png`. The idle blink moves the
   `eyes` part and the walk the `foot_left` and `foot_right` parts. The game
   stops at start, naming the villager, when a part sheet or a portrait is
   missing.
2. Dialogue: add `assets/data/dialogue/<id>.json` with `"npc": "<id>"`. Each
   `text` is a string table key, and a line's `face` picks the portrait
   (`neutral`, `happy` or `sad`). The rules of a dialogue file are in
   Appendix A of [PLAN.md](PLAN.md#appendix-a-data-format-sketches).
3. Strings: add `npc.<id>.name` and every key the dialogue uses to both
   `assets/data/strings/sv.json` and `assets/data/strings/en.json`.
4. Map: place an `npc` object in the `objects` layer of a map, with the
   string property `id` set to `<id>`. A rectangle is the area the villager
   wanders in; a point makes it stand still.

The lint reports a villager placed on a map without an art folder, an art
folder without a dialogue file or without `npc.<id>.name` in both languages,
and a quest naming a villager that is unknown or on no map.

## Strings

Every text the player reads goes through the string tables
`assets/data/strings/sv.json` and `assets/data/strings/en.json`: one flat
JSON object of key to text each. Add a key to both files: `make test` fails
for a key that is in only one, or has empty text. Dialogue `text` values,
villager names (`npc.<id>.name`) and habitat names (`habitat.<habitat>`) are
keys. Item, critter, enemy and quest names are not: they sit in their own
entry with `en` and `sv`. No art is needed.

## A map

1. Make the map in [Tiled](https://www.mapeditor.org/) with the tilesets in
   `assets-src/tiles/` and save it as JSON to `assets/maps/<name>.tmj`. Every
   `maps/*.tmj` is a map, and both games find it by themselves, but a test of v2
   needs [its name in a list](#the-v2-lists-a-new-map-touches). Section 6.4 of
   [PLAN.md](PLAN.md) lists the layers (`ground`, `decor`, `props`, `above`,
   `collision`, `objects`).
2. Map properties, all optional: `music` (a loop in `assets/audio/music/`
   without `.ogg`, such as `meadow`), `biome` and `dark` (bool).
3. Objects in the `objects` layer: at least one `player_spawn`, `warp`s with
   `target_map` and `target_spawn` (and a warp back on the other map),
   `npc`, `enemy`, `item`, `spawn_zone`, `room`, `room_door`, `checkpoint`,
   `gate`, `boss`, the puzzle pieces and `wall_slot`s (one tile on a wall,
   above a walkable cell, where the player puts up a sticker). The
   [Maps](../README.md#maps) section of the README gives every object's
   properties and rules.

Art: the tilesets `assets/tiles/tileset_*.png` and the props in
`assets/sprites/props/` that the map uses must exist; a new tile sheet or
prop kind is code (see below). `make test` checks that every warp leads to an
existing map and spawn and can be walked to, that spawns, villagers,
enemies, items and pots stand on open ground, that every wall slot hangs
above open ground that can be walked to, and that the music is a shipped
loop.

### What v2 shows of a map

v1 and v2 read the same map file. v1 draws its tiles and prop images; v2 builds
a 3D world from the types of the tiles and props:

| Layer | What v2 makes of it |
|---|---|
| `ground` | Flat ground in one colour for each cell: light tan for the tile types `path`, `roof`, `wall` and `door`, blue for types that start with `water_`, and green for every other type, also `sand` and `floor`. A cell without a tile is a hole. `roof`, `wall` and `door` tiles that touch become one house if a `roof` is among them |
| `decor` | A model for each `tree`, `tuft` and `flower` tile. Other tiles are left out without a warning |
| `props` | A model for each prop, chosen by its `model` property, else by its kind (the type of its tile or object), else by its `sprite_before`. A prop without a model is left out, and the browser's console names it |
| `above` | Nothing: the tree models have their own tops |
| `collision` | Not drawn; it blocks the way as in v1 |
| `objects` | The villagers, enemies, items, puzzle pieces and gates, and the wild critters of the `spawn_zone`s. Bosses, room doors, wall slots and the sunflower of a `checkpoint` are not shown yet |

[Props](../v2/README.md#props) in v2's README lists which kinds have a model.
The `bed`, `rug`, `shelf`, `table` and `sign` have none yet, so the house looks
empty in v2. Giving a prop a model is code (see
[What still needs code](#what-still-needs-code)).

### Map properties for 3D

These custom properties change only how v2 shows a map. All are optional, and v1
ignores them:

| Property | Type | Default | Set it on | Meaning |
|---|---|---|---|---|
| `height` | number | 0 | A tile of a tileset, or a `height_area` object | How far the ground is raised, in tiles: 1 is as high as a tile is wide |
| `rotation` | number | 0 | An object in the `props` layer | The turn in degrees, clockwise seen from above |
| `scale` | number above 0 | 1 | An object in the `props` layer | How many times its usual size the prop is |
| `model` | string | empty: the prop's kind decides | An object in the `props` layer | The model to show: `tree`, `big_tree`, `bush`, `rock`, `fence`, `house`, `tuft`, `flower` or `pot` |

- Add each one in Tiled under Custom Properties, with exactly this name. v2 does
  not read Tiled's own Rotation field, so turning a prop with the mouse does
  nothing there.
- `height` on a tile raises every cell of the map that has the tile, in any tile
  layer. The maps have their tilesets embedded, so it counts only for the map
  whose copy of the tile has it.
- A `height_area` is a rectangle of that type in the `objects` layer, with a
  `height`. It raises every cell it overlaps, also one it covers only partly.
  Where several heights meet on a cell, the largest counts.
- A height does not block the way: the critter walks straight up a cliff. Make
  the cells that should stop it solid in the `collision` layer.
- The models of `decor` tiles cannot be turned or scaled. Use a prop for that.
- A value of the wrong type, a `scale` of 0 or less, and a `height_area` without
  a size or a `height` stop the map from loading in v2, and `npm test` fails. A
  `model` that does not exist only leaves the prop out, with a warning in the
  console.

[Maps](../v2/README.md#maps) in v2's README describes the same properties from the
side of the code. Change both tables together.

### The v2 lists a new map touches

- **The list of names** in the test "all parse" in
  `v2/tools/content/shippedMaps.test.ts`. Add the map's name, in alphabetical
  order; until then v2's `npm test` fails.
- **The test "turn, scale and raise nothing, and leave the model of every prop to
  its kind"** in the same file. It expects that no map sets a property of the table
  above, so it must change with the first map that sets one.
- **The biome looks**, `LOOKS` in `v2/src/render/world/biomes.ts`: the light, the
  fog and the sky of each `biome`. Only `village` and `woods` have an entry; any
  other biome looks like the village, so a new entry is optional. A map with `dark`
  set gets the dark look, whatever its biome. Every map looks different at night,
  except dark maps and those with the biome `house`.

A new map also changes the map it is reached from. A new `player_spawn` or a new
solid cell in the village fails tests until you refresh `v2_village.json`, as
[Maps](../v2/README.md#maps) in v2's README says. A new prop, or a new `tree`,
`tuft` or `flower` tile, in the village or the woods changes the counts in
`v2/src/render/world/propPlacement.test.ts` and
`v2/src/render/world/mapScene.test.ts`.

### Previewing a map in v2

1. Start v2 from the `v2/` folder, after one `npm install`:

   ```sh
   npm run dev
   ```

2. Open the address it prints with `?map=<name>` at the end, for example
   `/?map=woods`, and press the start button. The fox starts on the map's first
   `player_spawn`.
3. After saving the map in Tiled, reload the page yourself.
4. Look in the browser's console for props without a model. With
   `?map=<name>&debug` the page also shows the frame rate and the draw calls.

When there is no map with that name, the page shows an error message instead of
the game, such as `maps/castle.tmj is not in the asset manifest`. A map that does
not load, or that has a villager or an enemy without a 3D model, shows its error in
the same way. `?map=` takes only the characters a-z, 0-9 and `_`; with any other, v2
ignores it and opens the saved map or the village, so name the file with those only.
Opening a map this way does not save the game, but it can save while you play there, for
example when a quest moves on. Then it opens on that map the next time, also without
`?map=`.
[Settings in the URL](../v2/README.md#settings-in-the-url) lists the other settings.

## A playable character

A playable character is one a child can pick on the title's Species screen,
such as the fox, the pony or the leafling. There are twelve. Each needs five
kinds of file, all named after its species id (lower_snake_case, final once
shipped, because saves store it):

1. The drawing, `assets-src/sprites/critters/<id>.svg`: three 32 world px
   views on a 96 by 32 world px page, with the parts, markers and colour
   rules in the Art Bible's
   [Playable critters](ART-BIBLE.md#playable-critters), and a row
   `"sprites/critters/<id>.svg": {96, 32}` in the manifest in
   `assets-src/art_test.go`. Draw an original character: no character,
   name or look from another game, film or toy.
2. The exports, `assets/sprites/critters/<id>/`: one PNG per part per view
   (`down_body.png` and so on) and the part sheet `<id>.json`, both made by
   `make art`.
3. The rig, `assets/data/rigs/<id>.json`: its `sprite` is
   `critters/<id>`, with an `idle` and a `walk` that only name parts the
   sheet has (see the README's [Art](../README.md#art) section for the
   motions).
4. The entry in `internal/avatar/avatar.go` (Go, not data): a constant for
   the id, its place in `species` (the order the title shows), and its
   coats in `coats`, its own drawn coat first, then the shared `grey`, `pink`
   and `yellow`. Coat ids are stored in saves too, so never rename one.
5. Its name, `ui.title.species.<id>`, in both `assets/data/strings/en.json`
   and `sv.json`.

The save needs no change: it stores the species and coat as ids, and an
unknown id falls back to the fox and the first coat.

Tests that cover it with no edit, as long as the files above are right:
`TestLoadCharacter_EveryPlayableSpeciesHasItsPartsAndAnIdleAndAWalkInEveryView`
(`internal/assets/characters_test.go`; add the species to its `ownParts`
when the character has a required part of its own, like the hedgehog's
`spines`),
`TestCritterFromASave_EveryPlayableSpeciesInEveryCoatStartsTheWorldAsThatCritter`
(`internal/world/critter_save_test.go`) and
`TestSpeciesLabel_EveryNameFitsItsButtonOnThePhonesTwelveSpeciesGridAtTheSmallestLabelSize`
(`internal/title/label_test.go`; if a name does not fit, pick a shorter
word). Tests to update:

- the manifest row in `assets-src/art_test.go` (above);
- the species count in `TestLayout_EveryButtonIsABigTouchTargetOnScreenAndApart`
  (`internal/title/layout_test.go`, `title.ButtonSpecies: 12`), which then
  checks that the bigger grid stays big, on screen and apart;
- beyond twelve, the `Counts{Species: 12}` in the label test, so every name
  is checked against the narrower buttons.

## A critter species

Edit `assets/critters.json`, one array entry per species:

| Field | Needed | Meaning |
|---|---|---|
| `id` | yes | Unique id; also the sticker id |
| `name`, `fact` | yes | Text with both `en` and `sv`; the fact is shown in the sticker book |
| `habitat` | yes | Where it appears: spawn zones with the same `habitat`, such as `pond`, `meadow`, `woods`, `beach` or `cave`. Needs `habitat.<habitat>` in both string tables; a new habitat also needs its icon in `internal/ui/icons.go`, or the Sticker Book shows a star |
| `activeAt` | no | `["day"]`, `["night"]` or both; empty is any time |
| `likes` | yes | The id of the snack item that befriends it; must be an item with `"snack": true` |
| `rarity` | yes | `common`, `uncommon` or `rare` |
| `sprite` | yes | `critters/<id>`, its art folder under `assets/sprites/` |
| `ability` | no | What it does as a companion: `light`, `point` or `fetch` |
| `needsFlag`, `needsCompanion`, `dailyVisitor` | no | Extra conditions for it to appear: a quest flag, a companion species, or only on days it is the daily visitor |

Art: the parts in `assets-src/sprites/critters/<id>.svg` and the sticker in
`assets-src/sprites/stickers/<id>.svg`, exported by `make art` to
`assets/sprites/critters/<id>/` and `assets/sprites/stickers/<id>.png`, with
the parts, markers and sizes in the Art Bible's
[Wild critters](ART-BIBLE.md#wild-critters) and
[Stickers](ART-BIBLE.md#stickers). Each drawing needs a manifest row: the
parts page in `assets-src/art_test.go`, sized by the critter's box,

| Box | Row | Example |
|---|---|---|
| 16 world px (small) | `"sprites/critters/<id>.svg": {48, 16}` | the snail, the ladybug |
| 24 world px (larger) | `"sprites/critters/<id>.svg": {72, 24}` | the squirrel, the fawn |

and the 192 by 192 px sticker, `{"stickers/<id>.svg", 192, 192}`, in
`assets-src/sprites/ui_art_test.go`.

Map: a `spawn_zone` with its `habitat` on one of the five playable maps
that have zones (`village`, `meadow`, `woods`, `pebble_beach` and
`glow_cave`), so the species can be met. `make test` reports a species
without a sticker, a `likes` that is not a snack, a missing name, fact or
habitat string, and a species no zone on those five maps can show (a zone on
another map counts once the map lint's list names that map).

## An enemy

Edit `assets/data/enemies.json`, one array entry per enemy kind:

| Field | Needed | Meaning |
|---|---|---|
| `id` | yes | Unique id, used by map `enemy` objects and `defeat` steps |
| `name` | yes | `en` and `sv` |
| `sprite` | yes | `enemies/<id>`, its art folder under `assets/sprites/` |
| `behaviour` | yes | One of `hop_toward`, `charge`, `puff`, `roll`, `fly_wave` |
| `hp`, `damage`, `speed` | yes | Positive numbers; speed in world pixels per second (for `puff`, of its spores) |
| `telegraphSeconds` | yes | The wind-up before each attack, at least 0.6 |
| `drops` | no | `[{"item": "heart", "chance": 0.5}, ...]`: `heart` or an item id, chance in (0, 1] |
| `littleExplorer` | no | `hp`, `damage` and `speed` to use on Little Explorer instead |

Art: the parts in `assets-src/sprites/enemies/<id>.svg`, exported by
`make art` to `assets/sprites/enemies/<id>/`. Map: an `enemy` object with
the property `enemy` set to the id. Enemies never stand on a map whose
`biome` is `village` or `house`.

A new kind of movement is not data: see enemy behaviours below.

## Pot drops

Edit `assets/data/pots.json`. Its `drops` is what a pot without `holds`
rolls when it is lifted, in the same form as an enemy's drops:

```json
{"drops": [{"item": "heart", "chance": 0.5}, {"item": "berry", "chance": 0.2}]}
```

Each `item` is `heart` or an item id, and each `chance` in (0, 1]. A pot
object's `holds` (`heart` or an item id) overrides the table for that pot.
No art is needed beyond a dropped item's `pickup`.

## Boss rewards

Edit `assets/data/bosses.json`, one entry per boss:

```json
{"id": "grumbling_grub", "rewards": {"items": ["glow_seed", "glow_hat"], "weapon": "sturdy_stick"}}
```

The first time the player befriends the boss it gives its sticker, one of
each item in `items` in order, and the `weapon` when it is set. A boss with
no entry gives only its sticker. The `id` must be a registered boss
(`grumbling_grub`, `bristlecone`, `cranky_crab`, `queen_grumblebee`), each
item an item of the catalog, and the weapon one combat knows (`stick`,
`sturdy_stick`, `sparkle_wand`). An empty or repeated id, or an empty item, stops the file
from loading; the lint reports the rest. Give an item an `ability`, such as
`extra_petal`, to make a reward do something. No art is needed.

## What still needs code

These are behaviour, so they are code. Each row names the files to edit. Where
v2 keeps its own copy of a list, the row names that too: change both, or v2's
`npm test` fails on content that uses the new entry, unless the row says that v2
skips it.

| Content | Files |
|---|---|
| A new enemy behaviour (a new way to move or attack) | `internal/combat/behaviour.go` (`NewBehaviour`) and the `Behaviour` constants in `internal/combat/enemies.go`; in v2, `BEHAVIOURS` in `v2/src/rules/combat/enemies.ts` and `newBehaviour` in `v2/src/rules/combat/behaviour.ts` |
| An enemy's per-id pose tweaks (how its parts squash or tilt in each phase) | `enemyImagePose` in `internal/world/creature_images.go`; in v2, `enemyLook` in `v2/src/rules/combat/look.ts` |
| A new boss: its script, entity and registration | its script in `internal/combat` (like `grub.go`), its wrapper in `internal/entity`, and `bossKinds` in `internal/world/bosses.go`; its rewards are then data in `bosses.json` |
| The 3D model of a new playable critter, villager, wild critter, enemy or boss | only in v2: its description in the file of its group in `v2/src/render/models/` and its place in `roster.ts` there; without it v2's `npm test` fails. See [How 3D characters are built](ART-BIBLE.md#how-3d-characters-are-built) |
| A new prop, tile sheet or puzzle kind | `propKeys`, the tile key tables and `WorldImageNames` in `internal/world/scenery_images.go`, and the puzzle pieces in `internal/world/puzzle.go`; in v2, for a puzzle kind, `PIECE_KINDS` and the lists below it in `v2/src/rules/world/puzzle.ts`. v2 silently skips a puzzle kind that is not in `PIECE_KINDS`, instead of failing `npm test`. In v2, a new prop needs an entry in `MODEL_BY_NAME` in `v2/src/render/world/propPlacement.ts`, and a new model also needs `PROP_MODELS` there and `MODEL_PARTS` in `v2/src/render/world/propModels.ts`; without a model, v2 leaves the prop out with a console warning. A type of decor tile that stands up needs `DECOR_MODELS` in `propPlacement.ts`; without it, v2 silently skips the tile. A type of ground tile needs `materialOf` in `v2/src/render/world/terrain.ts`; without it, v2 draws the ground as grass. `npm test` checks for props without a model only in the village and the woods. See [The 3D world](../v2/README.md#the-3d-world) |
| A new weapon or its damage | `weaponDamage` and `weaponOrder` (which weapon is newer, the newest owned is in use) in `internal/combat/weapons.go`, and `ShootsSparkle` there too for a weapon that shoots a sparkle; in v2, `WEAPONS`, `DAMAGE` and `shootsSparkle` in `v2/src/rules/combat/weapons.ts`, `WEAPON_ICONS` in `v2/src/rules/ui/backpack.ts`, and its name as `weapon.<id>` in both string tables |
| A new item ability | the `Ability` constants and `knownAbility` in `internal/inventory/catalog.go`, and what it does in `cmd/game`; in v2, `ABILITIES` in `v2/src/rules/inventory/catalog.ts` |
| A new interface icon (quest step, reward or snack picture) | `internal/ui/icons.go` |
| A new Snack Time snack picture | `drawSnack` in `internal/minigame/snacktime_draw.go` |
| Which item opens a key door | `KeyItem` in `internal/session/session.go` |
| Which item feeds a hungry boss | `bossSnack` in `cmd/game/main.go` |
| The `heart` pickup | `heartDrop` in `internal/world/drops.go`, `heartHolds` in `internal/world/scene.go`, and `nonInventoryPickups` in `internal/content/lint_test.go`; in v2, `HEART` in `v2/src/rules/combat/drops.ts` and `NON_INVENTORY_PICKUPS` in `v2/tools/content/lint.ts` |
