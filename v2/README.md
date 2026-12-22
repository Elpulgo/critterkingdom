# Critter Kingdom v2

A rebuild of Critter Kingdom in 3D for the browser, written in TypeScript with
[three.js](https://threejs.org/) and built with [Vite](https://vite.dev/). For
now the game only shows a spinning cube, which proves that the tools work
together. A separate [test page](#the-test-page) shows the asset loader at work.

v1, the Go game in the rest of this repository, stays playable beside v2 until
v2 can replace it. The two share the content in [`../assets`](../assets) but no
code, and nothing here changes how v1 is built or run: see the
[root README](../README.md) for that.

## Getting started

You need Node 22.18 or later, and no Go. Run every command from this folder,
`v2/`:

```sh
npm install   # once, and again when package.json changes
npm run dev   # then open the address it prints
```

The page reloads when you save a source file. After a change in `../assets`,
reload it yourself.

## Commands

| Command           | What it does                                                         |
| ----------------- | -------------------------------------------------------------------- |
| `npm run dev`     | Serves the game for development                                      |
| `npm test`        | Runs the tests once with Vitest; they are the `*.test.ts` files      |
| `npm run lint`    | Checks the code with ESLint and the formatting with Prettier         |
| `npm run format`  | Rewrites the files the way Prettier wants them                       |
| `npm run build`   | Checks the types, then writes the finished game to `dist/`           |
| `npm run preview` | Serves `dist/` as built, so run `npm run build` first                |
| `npm run size`    | Checks the bundle in `dist/` against the [size budget](#bundle-size) |

## Bundle size

`npm run size` gzips every `.js` file in `dist/` and fails when they add up to
more than 250 000 bytes. It also fails when there is no bundle to measure, so
run `npm run build` first.

The budget is `BUDGET_BYTES` in [`tools/size/budget.ts`](tools/size/budget.ts).
To try another limit without changing it, run `npm run size -- --limit 200000`.

## Assets

v2 reads the same maps, data, art and sound as v1, straight from
[`../assets`](../assets). [`docs/CONTENT.md`](../docs/CONTENT.md) says how to add
content.

v1's browser build packs all of it into one file, `assets.pack`. v2 uses plain
files instead, plus a manifest: a JSON file that gives the URL and size of each
asset by its path in `../assets`, such as `maps/village.tmj`. `npm run build`
puts a hash of the content in each file name, for example
`dist/assets/maps/village-1a2b3c4d.tmj`. We chose this because:

- the game can load only what the current map needs, then preload the maps next
  to it, while a pack has to be downloaded whole
- a file's name changes whenever its content does, so browsers can cache it
  forever, and an update downloads only what changed
- the manifest is a ready list of files for the service worker (#144) to store
- building the pack needs Go, and v2 does not

`npm run dev` serves the files under their own names and reads them again on
every request.

### Adding assets to the allowlist

Only files that match `ASSET_ALLOWLIST` in
[`tools/assets/assetList.ts`](tools/assets/assetList.ts) are served and built. A
new map or sprite in a folder that is already listed needs no change. When v2
starts using another folder, add a pattern for it there.

A new file type also needs a content type in `CONTENT_TYPES` in
[`tools/assets/vitePlugin.ts`](tools/assets/vitePlugin.ts), and a way to load it
in `loadersByExtension` in [`src/assets/loader.ts`](src/assets/loader.ts).

### Missing or broken assets

**In development**, loading fails with an `AssetError` that names the asset, its
URL if it has one, and the cause, for example
`maps/castle.tmj is not in the asset manifest`.

**In production**, the game carries on with a fallback and logs the same error as
a console warning:

| Asset | Fallback                                                        |
| ----- | --------------------------------------------------------------- |
| Image | One transparent pixel, so nothing is drawn                      |
| Sound | Silence                                                         |
| JSON  | The `fallback` passed to `loadJson`; without one, loading fails |

Maps and part sheets have no fallback, so a map does not load in production
either when its own file or a villager's part sheet is missing or broken. A map
that fails while it is only being preloaded gives a warning in both modes, and is
tried again when the player enters it.

### The test page

Run `npm run dev` and open `/loader-test.html` at the address it prints. The page
loads the village, `items.json` and the frog's sprites behind a progress bar,
then shows a summary, or the error if something fails to load. It is not part of
the production build.

## Content data

Each kind of data file has a parser in `src/rules/`. It takes the value that
`JSON.parse` returns, and gives back typed data or throws an error that says what
is wrong. The parsers are as strict as v1's, except that they cannot see
[a repeated node id](#what-v2-does-not-check-yet) in a dialogue file.

| Files in `../assets`                  | Parser                                                                      |
| ------------------------------------- | --------------------------------------------------------------------------- |
| `data/items.json`                     | `parseCatalog` in [`inventory/catalog.ts`](src/rules/inventory/catalog.ts)  |
| `data/enemies.json`                   | `parseEnemies` in [`combat/enemies.ts`](src/rules/combat/enemies.ts)        |
| `data/pots.json`                      | `parsePotDrops` in [`combat/drops.ts`](src/rules/combat/drops.ts)           |
| `data/bosses.json`                    | `parseBossRewards` in [`combat/bosses.ts`](src/rules/combat/bosses.ts)      |
| `data/quests/*.json`                  | `parseQuest` in [`quest/definition.ts`](src/rules/quest/definition.ts)      |
| `data/dialogue/*.json`                | `parseDialogue` in [`dialogue/dialogue.ts`](src/rules/dialogue/dialogue.ts) |
| `data/rigs/*.json`                    | `parseCharacter` in [`anim/character.ts`](src/rules/anim/character.ts)      |
| `data/strings/*.json`                 | `parseTable` in [`i18n/i18n.ts`](src/rules/i18n/i18n.ts)                    |
| `critters.json`                       | `parseSpecies` in [`critter/species.ts`](src/rules/critter/species.ts)      |
| `sprites/*/*/*.json`, the part sheets | `parseLayout` in [`anim/layout.ts`](src/rules/anim/layout.ts)               |
| `maps/*.tmj`                          | `parseMap` in [`world/tilemap.ts`](src/rules/world/tilemap.ts)              |

They read their fields with the helper in
[`src/rules/content/fields.ts`](src/rules/content/fields.ts). The game itself
does not use the parsers yet; for now only the tests do.

### Maps

`parseMap` turns a Tiled map into a `GameMap`: its tiles, the cells that are
solid, what the `objects` layer marks (spawns, warps, villagers, rooms, puzzle
pieces and so on) and the props. The [Maps](../README.md#maps) section of the root
README lists the objects and their properties. `parseMap` throws an error on a map
that is broken in itself, such as one with a warp that has no `target_map`.

**Units.** One tile is one world unit. `parseMap` divides Tiled's pixels by 128,
the size of a tile, so an object at (256, 384) in Tiled is at (2, 3) in the model.

**Axes.** The model is a flat floor plan, as in Tiled: x grows to the right and y
grows down the map. `toWorld(p, height)` in
[`world/space.ts`](src/rules/world/space.ts) turns a point on it into three.js
axes: x stays x, y becomes z, and the height, 0 if left out, becomes y. Use it
wherever a position goes from the map to the scene, so that the axes are decided
in one place.

These custom properties are for 3D only. They are all optional, no shipped map
sets them yet, and v1 ignores them:

| Property   | Type           | Default | Set it on                               | Meaning                                                                      |
| ---------- | -------------- | ------- | --------------------------------------- | ---------------------------------------------------------------------------- |
| `height`   | number         | 0       | A tile of a tileset, or a `height_area` | How far the top of the cell is above the ground plane, in world units        |
| `rotation` | number         | 0       | An object in the `props` layer          | The turn around the vertical axis, in degrees clockwise seen from above      |
| `scale`    | number above 0 | 1       | An object in the `props` layer          | How many times its usual size the prop is                                    |
| `model`    | string         | `""`    | An object in the `props` layer          | The model to show; `""` leaves the choice to the prop's kind, such as `tree` |

A `height_area` is a rectangle of that type in the `objects` layer. It raises
every cell it overlaps, and must have a size and a `height`. Where several heights
meet on a cell, `GameMap.heightAt(col, row)` gives the largest. The `rotation`
here is a custom property: Tiled's own Rotation field is ignored. A value of the
wrong type or out of range is an error, not the default.

[`shippedMaps.test.ts`](tools/content/shippedMaps.test.ts) parses every map in
`../assets/maps` and compares their names with a list, so add a new map to that
list. It also expects that no map sets the properties above; change that test when
the first one does.

The same test checks that the village has the spawns and solid cells that v1 gives
it. v1's side is in
[`v2_village.json`](../internal/world/testdata/v2_village.json), which a Go test
writes. After moving a spawn or a wall in the village, refresh the file from the
root folder, which needs Go:

```sh
go test ./internal/world -run TestV2VillageFile -update
```

The names of the village's spawns and the number of its solid cells are also
written out in `shippedMaps.test.ts`; change them there by hand.

### How the real files are checked

`npm test` checks the files in `../assets` themselves, not samples of them. The
code for that is in `tools/content/`:

- [`readContent.ts`](tools/content/readContent.ts) reads every data file, map and
  part sheet. It stops at the first one that is missing or broken. Of a map it
  only takes the villagers; `shippedMaps.test.ts` parses the [whole map](#maps).
- [`lint.ts`](tools/content/lint.ts) then checks that the files fit together. For
  example, a quest may only name items, villagers, critters, enemies and maps that
  exist, every critter needs a sticker image, and every text must be in both
  Swedish and English. It lists all the problems it finds.
- [`artBudget.ts`](tools/content/artBudget.ts) checks that all the PNGs together
  take at most 64 000 000 bytes of memory once decoded.

A new `.json` or `.tmj` file in a place that `readContent.ts` does not read fails
the tests too, so read a new kind of file there.

### What a failure looks like

The message starts with the path of the file to correct, relative to `../assets`.
If a step of the berry pie quest asks for an item that does not exist, the lint
reports:

```text
data/quests/berry_pie.json: quest berry_pie step 0 (collect): item "bery" is not in the item catalog
```

If the step's type is misspelled, the parser already refuses the file:

```text
data/quests/berry_pie.json: quest "berry_pie" step 0: unknown type "colect"
```

Steps and other list entries are counted from 0. Two failures name no single
file: a villager who has art but no dialogue or name, and is on no map, is
reported under the art folder, `sprites/npcs/<id>`; and art over the budget is
reported as a total.

### What v2 does not check yet

v1's tests check the same files, so run `make test` in the root folder as well
after changing content. They notice mistakes that v2 does not, above all these:

- **A boss id in `bosses.json` that is not a boss in the game.** v1 compares it
  with a list in its code, `bossKinds` in `internal/world`, that v2 does not have
  yet.
- **A reward weapon in `bosses.json` that is not a known weapon.** That list is
  `weaponDamage` in `internal/combat`, which v2 does not have yet either.
- **Two nodes with the same id in one dialogue file.** `JSON.parse` keeps only the
  last of them, so v2 never sees the first.
- **A map that does not fit the other files or its own walls**, such as a warp that
  leads nowhere, or a spawn or villager on solid ground. v2 rejects a map that is
  [broken in itself](#maps), but the only thing on it that it compares with other
  files is the villagers.

The first two are rules of v1's lint. Port each to `lint.ts` together with its
list.

## Folder layout

| Folder           | What belongs there                                                           |
| ---------------- | ---------------------------------------------------------------------------- |
| `src/rules/`     | The rules of the game, as plain TypeScript that can be tested without a page |
| `src/render/`    | Drawing with three.js: scenes, cameras, lights and models                    |
| `src/ui/`        | Menus, buttons and text on top of the scene; empty so far                    |
| `src/assets/`    | Loading maps, data, images and sound from [`../assets`](#assets)             |
| `src/app/`       | The entry point, `main.ts`, which connects the other folders to the page     |
| `tools/`         | Scripts for development that are not part of the game                        |
| `tools/content/` | Reading and checking the [content data](#content-data) in the tests          |

**`src/rules/` must not import three.js or anything from `src/render/`,
`src/ui/`, `src/app/` or `src/assets/`, and must not touch the DOM.** The other
folders may import from `src/rules/`. For example, `src/rules/spin.ts` works out
the cube's angle, `src/render/cubeScene.ts` draws the cube at an angle, and
`src/app/main.ts` passes the one to the other on every frame.

`npm run lint` enforces this with the `src/rules/**` block in
[`eslint.config.js`](eslint.config.js). It catches the DOM through the globals
`window`, `document`, `navigator` and `localStorage`; add others to that list
when they come up.

The folders in `src/rules/` have the names of the v1 packages in
[`../internal`](../internal) that they port, except for `content/`: v1's
`internal/content` holds its lint, which is in `tools/content/` here.

| Folder in `src/rules/` | What it holds                                                |
| ---------------------- | ------------------------------------------------------------ |
| `geom/`                | Vectors and rectangles                                       |
| `entity/`              | The four directions a character can face                     |
| `i18n/`                | The texts in Swedish and English, and switching between them |
| `inventory/`           | The item catalog                                             |
| `combat/`              | Enemies, what enemies and pots drop, and what bosses give    |
| `critter/`             | The critter species                                          |
| `quest/`               | The quests and their steps                                   |
| `dialogue/`            | The conversations with villagers                             |
| `anim/`                | Part sheets, and the rigs that say how a character moves     |
| `world/`               | The maps: their tiles, solid cells, objects and props        |
| `content/`             | The helper that the parsers read fields with                 |
