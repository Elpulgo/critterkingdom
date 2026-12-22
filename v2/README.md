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

## Folder layout

| Folder        | What belongs there                                                           |
| ------------- | ---------------------------------------------------------------------------- |
| `src/rules/`  | The rules of the game, as plain TypeScript that can be tested without a page |
| `src/render/` | Drawing with three.js: scenes, cameras, lights and models                    |
| `src/ui/`     | Menus, buttons and text on top of the scene; empty so far                    |
| `src/assets/` | Loading maps, data, images and sound from [`../assets`](#assets)             |
| `src/app/`    | The entry point, `main.ts`, which connects the other folders to the page     |
| `tools/`      | Scripts for development that are not part of the game                        |

**`src/rules/` must not import three.js or anything from `src/render/`,
`src/ui/`, `src/app/` or `src/assets/`, and must not touch the DOM.** The other
folders may import from `src/rules/`. For example, `src/rules/spin.ts` works out
the cube's angle, `src/render/cubeScene.ts` draws the cube at an angle, and
`src/app/main.ts` passes the one to the other on every frame.

`npm run lint` enforces this with the `src/rules/**` block in
[`eslint.config.js`](eslint.config.js). It catches the DOM through the globals
`window`, `document`, `navigator` and `localStorage`; add others to that list
when they come up.
