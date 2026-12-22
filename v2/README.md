# Critter Kingdom v2

A rebuild of Critter Kingdom in 3D for the browser, written in TypeScript with
[three.js](https://threejs.org/) and built with [Vite](https://vite.dev/). For
now it only shows a spinning cube, which proves that the tools work together.

v1, the Go game in the rest of this repository, stays playable beside v2 until
v2 can replace it. The two share no code, and nothing here changes how v1 is
built or run: see the [root README](../README.md) for that.

## Getting started

You need Node 22.18 or later, and no Go. Run every command from this folder,
`v2/`:

```sh
npm install   # once, and again when package.json changes
npm run dev   # then open the address it prints
```

The page reloads when you save a file.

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

## Folder layout

| Folder        | What belongs there                                                           |
| ------------- | ---------------------------------------------------------------------------- |
| `src/rules/`  | The rules of the game, as plain TypeScript that can be tested without a page |
| `src/render/` | Drawing with three.js: scenes, cameras, lights and models                    |
| `src/ui/`     | Menus, buttons and text on top of the scene; empty so far                    |
| `src/app/`    | The entry point, `main.ts`, which connects the other three to the page       |
| `tools/`      | Scripts for development that are not part of the game                        |

**`src/rules/` must not import three.js or anything from `src/render/`,
`src/ui/` or `src/app/`, and must not touch the DOM.** The other folders may
import from `src/rules/`. For example, `src/rules/spin.ts` works out the cube's
angle, `src/render/cubeScene.ts` draws the cube at an angle, and
`src/app/main.ts` passes the one to the other on every frame.

`npm run lint` enforces this with the `src/rules/**` block in
[`eslint.config.js`](eslint.config.js). It catches the DOM through the globals
`window`, `document`, `navigator` and `localStorage`; add others to that list
when they come up.
