# Critter Kingdom v2

A rebuild of Critter Kingdom in 3D for the browser, written in TypeScript with
[three.js](https://threejs.org/) and built with [Vite](https://vite.dev/). For
now the game shows one map as a lit [3D world](#the-3d-world) with a
[HUD](#the-ui-layer) over it, and you [walk around in it](#controls) as an orange
marker. Two pages for developers stand beside it: the [test page](#the-test-page)
shows the asset loader at work, and the
[memory test page](#the-memory-test-page) checks that leaving a map frees its GPU
memory.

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

## Settings in the URL

There is no settings menu yet. Add these to the address of the game, for example
`/?debug&dpr=2`; they work in the production build too.

| Setting      | What it does                                                   |
| ------------ | -------------------------------------------------------------- |
| `?map=woods` | Opens `maps/woods.tmj` instead of the village                  |
| `?debug`     | Shows the debug overlay; `?debug=0` leaves it off              |
| `?dpr=2`     | Caps the pixel ratio at 2 instead of 1.5                       |
| `?pad`       | Turns on the [joystick](#the-joystick); `?pad=0` leaves it off |

`?map=` takes the name of a file in `../assets/maps`, without `.tmj`. A name with
anything but a-z, 0-9 and \_ in it opens the village. If there is no map with the
name, the page shows an error message instead of the game.

The pixel ratio is how many pixels the game draws per CSS pixel, in each
direction. It is the screen's own ratio, but never more than the cap. `?dpr=`
takes a number and keeps it between 0.5 and 3; anything else gives the default,
which is `DEFAULT_MAX_PIXEL_RATIO` in
[`src/app/settings.ts`](src/app/settings.ts).

The debug overlay shows the frame rate, the frame time, the draw calls and
triangles of the last frame, and how many textures and geometries are on the GPU.
The frame rate and frame time are averages over the last half second, and the
text changes at most twice a second. It lies on top of the petals of the
[HUD](#the-hud).

Its last line, `Input`, shows the [direction](#controls) of the last tick, x and
then y, and how often paw and backpack were pressed since the page was opened. A
tap on the ground gives no direction, so `move` stays at 0 then.

## Controls

This is what works now of the controls in [`docs/PLAN.md`](../docs/PLAN.md), §3:

| Device   | Walk                                                               | Paw                          | Backpack                       |
| -------- | ------------------------------------------------------------------ | ---------------------------- | ------------------------------ |
| Touch    | Tap the ground, or hold and lead; or [the joystick](#the-joystick) | The paw button, bottom right | The backpack button, top right |
| Mouse    | Click the ground, or hold the left button and lead                 | The paw button, bottom right | The backpack button, top right |
| Keyboard | Arrows or WASD                                                     | Space, Enter or E            | Esc or Tab                     |
| Gamepad  | Left stick or d-pad                                                | A                            | Start or Y                     |

- **A tap** walks the critter to that spot, around anything solid. If the spot is
  solid or out of reach, the critter walks to the nearest cell it can reach.
- **Directions** are eight, and the critter always walks at the same speed.
- **Keys** go by their place on the keyboard, so WASD is the same block of keys on
  every layout. With Ctrl, Alt or Cmd held, a key is left to the browser.
- **A gamepad** only works when the browser gives it the standard layout. A
  browser may offer no gamepads at all on a page without https, such as
  `npm run dev -- --host` opened on the tablet.

**Paw** swings the stick the way the critter faces. No swing is drawn yet: the
critter only stands still for a quarter of a second. **Backpack** does nothing
yet, because there is no backpack screen (#136). With [`?debug`](#settings-in-the-url)
the debug overlay counts the presses of both.

Tapping a villager, critter or item to walk up to it is in the rules, but the
game has none of them on the map yet: `TAP_TARGETS` in `src/app/main.ts` is empty.
A tapped enemy counts as the ground under the tap until #137.

### Which device wins

Every device works at any time. When several are used in the same tick:

- The keyboard's direction wins over the gamepad's, which wins over the
  joystick's. On a gamepad the d-pad wins over the stick.
- A direction wins over a tap and ends its walk.
- Of several fingers that tap or lead, the newest wins, and a finger wins over the
  mouse.
- Paw and backpack work from the keyboard, every gamepad and the buttons on the
  screen alike.

### The joystick

With `?pad` in the URL, a finger that lands on the left half of the screen steers
instead of tapping. A joystick shows where it landed, and the critter walks once
the finger has slid 16 CSS pixels from there. A second finger on the left half
does nothing, and the right half still takes taps. What a finger does is decided
where it lands and stays so until it lifts.

### Where the code is

Once per [tick](#ticks-and-frames), `input.read()` merges all devices into one
`Commands` object: a direction, the point held on the ground, paw and backpack.
The rules see only that, never an event of the browser. A tap, a click or a press
of a key that begins and ends between two ticks is still in exactly one
`Commands`. A gamepad is only looked at once per tick, so there a press must last
until the next one.

| Where                                                              | What it does                                                                       |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| [`src/app/input/input.ts`](src/app/input/input.ts)                 | Listens to the page, asks for the gamepads and makes the `Commands`                |
| [`src/app/input/gestures.ts`](src/app/input/gestures.ts)           | Stops the long-press menu, and pinch zoom in old versions of Safari, on the canvas |
| [`index.html`](index.html)                                         | Stops scrolling, zooming and selecting with CSS                                    |
| [`src/rules/input/`](src/rules/input)                              | `Commands`, and what each key, gamepad button and finger means                     |
| [`src/rules/input/commands.ts`](src/rules/input/commands.ts)       | `worldCommands`: no commands [while a screen is open](#while-a-screen-is-open)     |
| [`src/render/pointerRay.ts`](src/render/pointerRay.ts)             | Turns a point of the canvas into a line of sight                                   |
| [`src/rules/world/tapPick.ts`](src/rules/world/tapPick.ts)         | Finds the ground or the character on that line                                     |
| [`src/rules/world/pointerWalk.ts`](src/rules/world/pointerWalk.ts) | Walks the player to what was tapped                                                |
| [`src/rules/world/route.ts`](src/rules/world/route.ts)             | Plans the route there, with the A\* search in [`path.ts`](src/rules/world/path.ts) |
| [`src/ui/hud.ts`](src/ui/hud.ts)                                   | Makes the paw button and the backpack button                                       |
| [`src/ui/joystick.ts`](src/ui/joystick.ts)                         | Draws the joystick                                                                 |

A button on the screen calls `input.press("paw")` or `input.press("backpack")`,
as `main.ts` lets those of the HUD do. Those press as soon as a finger lands on
them, not on the click: a browser may send no click for a finger that taps while
another one is held on the ground.

## The UI layer

The buttons, pictures and text over the 3D world are HTML and CSS, in one element
on top of the canvas: the overlay. It has a layer for the HUD and, above that, a
layer for screens, such as the backpack will be. A touch beside the HUD's buttons
goes through to the canvas.

| Where                                                    | What it does                                                            |
| -------------------------------------------------------- | ----------------------------------------------------------------------- |
| [`src/ui/overlay.ts`](src/ui/overlay.ts)                 | Makes the overlay with its two layers                                   |
| [`src/ui/theme.ts`](src/ui/theme.ts)                     | Sets the CSS variables for the colours and pictures, and loads the font |
| [`src/ui/ui.css`](src/ui/ui.css)                         | The stylesheet of the whole overlay                                     |
| [`src/ui/hud.ts`](src/ui/hud.ts)                         | Makes the HUD                                                           |
| [`src/rules/ui/hudLayout.ts`](src/rules/ui/hudLayout.ts) | Works out where each part of the HUD goes                               |
| [`src/ui/screens.ts`](src/ui/screens.ts)                 | Shows and hides screens                                                 |

`main.ts` connects them. The joystick and the debug overlay are not in the
overlay; they are elements of their own on the page.

A test that needs the DOM starts with the line
`// @vitest-environment happy-dom`, as `hud.test.ts` does. happy-dom does no
layout, so how the UI looks has to be [checked by hand](#still-to-check-by-hand).

### The HUD

The HUD shows the petals (the player's health) top left, the backpack button top
right and the paw button bottom right. Under the petals is a slot for the quest
tracker, the element with `data-slot="quest-tracker"`.

Two parts wait for the rules behind them:

- **The petals** are fixed at 3 of 3, because nothing can hurt the critter yet.
  `main.ts` passes them to `hud.update({ petals: 3, maxPetals: 3 })`; call that
  again when they change.
- **The tracker slot** is empty and hidden.

`hudLayout` gives each part a rectangle, in CSS pixels, for the size of the
overlay. The parts keep the same size on every screen, except that the tracker slot
gets narrower where it would reach the backpack button. The tests hold the layout
to phone and tablet sizes in portrait and landscape, with up to 5 petals: 320 by
568, 568 by 320, 768 by 1024 and 1024 by 768.

**Everything to tap is at least 64 by 64 CSS pixels.** For a part of the HUD, use
`MIN_TOUCH_TARGET` in `hudLayout.ts`, and add the part to the check in
`hudLayout.test.ts`. The `.button` class sees to it for a button elsewhere.
Nothing checks other elements, so give those the size yourself.

### Screens

`createScreens` shows one screen at a time. A screen is any object with an
`element`:

```ts
const element = document.createElement("div");
element.className = "panel";
screens.show({ element }); // in place of the open screen, if any
screens.isOpen(); // true
screens.hide();
```

`show` moves the focus to the element, and `hide` gives it back to what had it
before. Nothing in the game opens a screen yet; the backpack (#136) will.

#### While a screen is open

- **The world gets no commands**: no direction, no tap, no paw and no backpack,
  from any device. `main.ts` still reads the input on every tick and passes it
  through `worldCommands`, so a press is dropped and does not wait for the screen
  to close. The debug overlay does not count it either.
- **The screens layer takes every touch** over the overlay, so none reaches the
  HUD or the canvas.
- **The browser keeps the keys**, so Tab, Space and Enter work in the screen. The
  game does not close a screen on Esc; a screen has to listen for that itself. A
  walking key first pressed while the screen is open has to be pressed again after
  it closes.
- **The world does not pause.** A walk to a spot that was tapped before the screen
  opened goes on.

### Colours, pictures and font

`theme.ts` sets these variables on the overlay, for use in `ui.css`:

- `--color-*` is a colour of the palette, `PALETTE` in
  [`src/render/palette.ts`](src/render/palette.ts), in kebab case: `pondBlue` is
  `--color-pond-blue`. Write no other colours in `ui.css`.
- `--img-*` is a picture in `../assets/sprites/ui`: `button_pressed.png` is
  `--img-button-pressed`. To use another picture in the CSS, add its name to
  `PICTURES` in `theme.ts`.

Two classes draw a box of any size around their content, from a picture whose
corners keep their size while the rest stretches (`border-image`):

- `.panel` is a background, such as that of a screen.
- `.button` is a button. It looks pressed while it is held.

The border of both is 16 CSS pixels wide and counts as part of their size.

The font is Fredoka. If it does not load, the console shows a warning and the
text stays in the browser's own sans-serif font.

## Ticks and frames

The rules advance in ticks of one fixed length, 60 a second as in v1
(`TICKS_PER_SECOND` in [`src/rules/tick.ts`](src/rules/tick.ts)). Drawing
happens once per frame, at whatever rate the screen and the device manage. A
frame can fall between two ticks, so the game draws a state between the last two
ticks: movement looks smooth, and the game runs at the same speed on every
screen.

[`src/app/gameLoop.ts`](src/app/gameLoop.ts) runs this. It calls `update()` once
per tick and then `render(alpha)` once per frame, where `alpha` says how far the
time is into the next tick, from 0 up to 1. One frame adds at most 0.1 seconds,
so below 10 FPS the game slows down instead of trying to catch up.

### Pausing

The game pauses while its page is hidden or does not have the focus. No frames
are asked for, so no rules run and nothing is drawn, except that a page that is
still visible is redrawn when it is resized. The game resumes once the page is
visible and focused again, and does not catch up on the time in between.

[`src/app/pause.ts`](src/app/pause.ts) does this for a list of targets. The game
loop is the only one so far, because the game plays no sound yet. When it does,
pass `audioPauseTarget(context)` as another target in `src/app/main.ts` to pause
the sound too.

## The 3D world

`createMapScene(map)` in
[`src/render/world/mapScene.ts`](src/render/world/mapScene.ts) turns a
[`GameMap`](#maps) into a three.js scene: the ground, the props, the light, the fog
and the sky. All of it is in flat colours, without textures. Every colour comes
from `PALETTE` in [`src/render/palette.ts`](src/render/palette.ts), the Endesga 32
palette of the [art bible](../docs/ART-BIBLE.md).

Characters are not part of it. They will be flat sprites (#126). Until then
`main.ts` adds an orange capsule from
[`playerMarker.ts`](src/render/world/playerMarker.ts) to the scene, which stands
where the player is.

### Ground

[`terrain.ts`](src/render/world/terrain.ts) merges the ground into one mesh for
each material, so each material on a map costs one draw call. The type of the tile
in the `ground` layer decides the material:

| Tile type                      | Material | Colour in `PALETTE` |
| ------------------------------ | -------- | ------------------- |
| `path`, `roof`, `wall`, `door` | `path`   | `lightTan`          |
| Starts with `water_`           | `water`  | `pondBlue`          |
| Anything else, or no type      | `grass`  | `meadowGreen`       |

A cell without a ground tile is a hole. The colours are in `GROUND_COLORS` in
`mapScene.ts`. To add a material, add it to `GroundMaterial` and `materialOf` in
`terrain.ts`, and give it a colour there.

The [`height` property](#maps) raises the ground. The top of a cell is flat, at the
cell's height. Where a neighbour is lower, a wall goes down to it, in the material
`cliff` (`warmTaupe`). Cells that rise a little at a time make steps. Outside the
map and in a hole the height counts as 0.

### Props

[`propPlacement.ts`](src/render/world/propPlacement.ts) decides which models stand
where, and [`propModels.ts`](src/render/world/propModels.ts) builds the models in
code. All props with the same model are drawn with one `InstancedMesh`, so a
model costs one draw call however often it is used.

A prop in the `props` layer gets its model from its `model` property. Without one,
its kind decides, which is the type of its tile or else of the object. If the kind
has no model either, as for a `quest_prop`, its `sprite_before` decides:

| Kind or `sprite_before`              | Model      |
| ------------------------------------ | ---------- |
| `tree`, `tree_small`                 | `tree`     |
| Starts with `big_tree`               | `big_tree` |
| `bush`, or starts with `berry_bush_` | `bush`     |
| `rock`, `rock_small`                 | `rock`     |
| `fence`, or starts with `fence_`     | `fence`    |
| `house`                              | `house`    |
| `tuft`                               | `tuft`     |
| `flower`                             | `flower`   |

A prop without a model is not shown, and neither is one whose `model` is not in
this table. The game names them in one console warning. A `quest_prop` keeps
showing its `sprite_before`, because v2 does not keep track of quests yet.

A prop stands in the middle of its rectangle, on top of the cell there. Each model
has a size of its own, which the prop's `scale` multiplies. Only the house is
stretched, to fill the rectangle.

Some props are drawn with tiles in the map:

- A `tree`, `tuft` or `flower` tile in the `decor` layer becomes that model, in the
  middle of its cell. Other decor tiles are not shown.
- `roof`, `wall` and `door` tiles in the `ground` layer that touch along a side
  become one house, stretched over the rectangle around them, if at least one of
  them is a `roof`. Without a roof they are the walls of a room or a cave, which
  are drawn as flat `path` ground.

The `above` layer is not drawn, because the tree models have their own tops.

To add a model:

1. Add its name to `PROP_MODELS` in `propPlacement.ts`.
2. Build it from parts in `MODEL_PARTS` in `propModels.ts`, each part in one colour
   from `PALETTE`. One unit is the width of a tile, and the model stands on y = 0;
   anything lower is cut off flat.
3. Add the kinds of prop that use it to `MODEL_BY_NAME` in `propPlacement.ts`, or
   to `DECOR_MODELS` for a type of decor tile. A map can also ask for it by name
   with the `model` property.

### Light, fog and sky

The map's `biome` property picks its look from `LOOKS` in
[`biomes.ts`](src/render/world/biomes.ts): the colour and strength of one sun and
one hemisphere light, the fog and the sky. The sun always shines from the top left
of the map. Only `village` and `woods` have an entry. Every other biome gets
`DEFAULT_LOOK`, which is the village's look.

To add a look, add an entry to `LOOKS` with the name of the biome. Keep the
strengths of the two lights at about π together, so that flat ground comes out
close to its own palette colour.

### Shadows

The props cast shadows on the ground and on each other; raised ground casts none.
Nothing that casts a shadow moves, so the shadows are drawn once and then kept.
The [renderer](src/render/renderer.ts) has two methods for this:

- `enableStaticShadows()` turns the shadows on. `main.ts` calls it once.
- `renderShadowsNextFrame()` draws the shadows again in the next frame. **Call it
  after entering a scene, and again whenever something in the static scene that
  casts a shadow has changed**, such as a prop that is added or removed. Without
  the call, the old shadows stay.

Do not let anything that moves cast a shadow this way: its shadow would stay
behind. That is why the player's marker casts none.

### Camera

[`src/render/followCamera.ts`](src/render/followCamera.ts) follows a point on the
ground from a fixed angle, above it and towards the bottom of the map. It eases
towards the point on every [tick](#ticks-and-frames) and stops before the view
passes the edge of the map. In a direction where the map is smaller than the view,
it looks at the middle of the map.

These constants set the view. They are starting values, to be tuned on the tablet:

| Constant               | Value | Meaning                                                    |
| ---------------------- | ----- | ---------------------------------------------------------- |
| `CAMERA_FOV_DEGREES`   | 40    | How much it sees from the bottom to the top of the picture |
| `CAMERA_DISTANCE`      | 12    | How far it is from the point it looks at, in world units   |
| `CAMERA_PITCH_DEGREES` | 50    | How steeply it looks down; 90 would be straight down       |
| `CAMERA_EASE_RATE`     | 6     | How fast it catches up; the higher, the closer it follows  |

The camera follows the player, who starts at the map's default spawn, or in the
middle of a map without one. `main.ts` passes the player's position to
`setTarget()` on every tick. Call `snap()` after that to jump there at once, as
when entering a map.

## Performance budget

The players use tablets, and the tablet's GPU is the first limit. Open the game
with [`?debug`](#settings-in-the-url) to see the overlay that this table refers
to:

| What                                                                     | Budget                                      | How to read it                                                   |
| ------------------------------------------------------------------------ | ------------------------------------------- | ---------------------------------------------------------------- |
| Frame rate on the test iPad (2048 by 1536 screen, model to be filled in) | 60 FPS                                      | `FPS` in the overlay                                             |
| Draw calls per frame                                                     | At most 100                                 | `Draw calls` in the overlay                                      |
| Texture memory on the GPU at once                                        | At most 64 MB                               | Add up the textures; the overlay only counts them, as `Textures` |
| [Bundle size](#bundle-size)                                              | At most 250 000 bytes of gzipped JavaScript | `npm run size`; not in the overlay                               |
| Pixel ratio cap                                                          | 1.5                                         | Set it with `?dpr=`; not in the overlay                          |

A texture counts as width × height × 4 bytes, however small its file is, so one
of 1024 by 1024 pixels takes about 4 MB. The [shadows](#shadows) take two textures
of 2048 by 2048, about 34 MB together, which is over half of the budget.

These are starting values that nobody has measured on a device yet. Tighten them
after measuring. `npm run size` checks the bundle size. `npm test` checks that the
village and the woods have at most 100 meshes, each of which is one draw call
(`DRAW_CALL_BUDGET` in `src/render/world/mapScene.ts`). It also limits
[all the PNGs together](#how-the-real-files-are-checked), but it does not see what
is on the GPU. The rest has to be measured by hand.

### Leaving a map

three.js does not free GPU memory by itself. When the game leaves a map, call
`dispose()` on what `createMapScene` returned. Nothing calls it yet, because the
game shows one map until the page is closed.

For anything else, call `disposeObject3D(root)` from
[`src/render/dispose.ts`](src/render/dispose.ts). It frees every geometry, every
material and every texture on a material under `root`. It leaves alone a texture
that is not on a material, such as a scene's background. It is not enough for a
map's scene, whose `dispose()` also frees the shadow map and the places of the
instanced props.

Only the copy on the GPU goes. The asset loader keeps its textures, and three.js
uploads them again when they are next drawn.

### Still to check by hand

These need a real browser or tablet, and none of them has been done yet:

- The game runs at 60 FPS on the test iPad, read with `?debug`. Open it there
  with `npm run dev -- --host`, as for the memory test page.
- A hidden tab draws nothing. Start a recording in the performance panel of a
  desktop browser, then click the page, because the game is also paused while the
  browser's developer tools have the focus. Switch to another tab for a while and
  come back. The recording shows no frames while the tab was hidden, and frames
  again after it. Do it once more just after a tap far away: the critter walks on
  from where it was, without a jump.
- The village and the woods (`?map=woods`) look right and calm on the tablet: the
  colours, the light, the shadows, the fog and the angle of the camera.
- `Draw calls` in the `?debug` overlay stays under 100 in the village. It should be
  about 10.
- The shadows do not move the draw calls after the first frame. The overlay's first
  reading includes drawing the shadows; half a second later `Draw calls` goes down,
  and then it stays the same as long as the page is not resized.
- The [memory test page](#the-memory-test-page) ends in `PASS`, on the tablet too
  if possible.
- On the tablet, tapping the ground walks the critter there, around obstacles such
  as the house.
- On the tablet, nothing scrolls, zooms or opens a long-press menu on the canvas:
  slide, pinch, double-tap and hold.
- A keyboard and a gamepad both move the critter, and each press of their
  [backpack buttons](#controls) adds one to the count in the `?debug` overlay.
- With `?pad`, [the joystick](#the-joystick) shows under a finger on the left half,
  steers the critter, and disappears when the finger lifts.
- [The HUD](#the-hud) looks right on a phone and on the tablet, in portrait and
  landscape: the pictures are sharp, the text is in Fredoka, and nothing overlaps.
- The paw button and the backpack button each add one to their count in the
  `?debug` overlay per tap, also while another finger is held on the ground.
- The same tiles and props stop the player as in v1. Walk around the village in both
  versions, into houses, bushes, trees, rocks and the brook.
  [`villageWalk.test.ts`](tools/content/villageWalk.test.ts) checks a few such walks
  without a browser.

## Bundle size

`npm run size` gzips every `.js` file in `dist/` and fails when they add up to
more than 250 000 bytes. It also fails when there is no bundle to measure, so
run `npm run build` first.

The budget is `BUDGET_BYTES` in [`tools/size/budget.ts`](tools/size/budget.ts).
To try another limit without changing it, run `npm run size -- --limit 200000`.

## Assets

v2 reads the same maps, data, art, sound and fonts as v1, straight from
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
new map, sprite or font (`fonts/<name>.ttf`) in a folder that is already listed
needs no change. When v2 starts using another folder, add a pattern for it there.

A new file type also needs a content type in `CONTENT_TYPES` in
[`tools/assets/vitePlugin.ts`](tools/assets/vitePlugin.ts), and a way to load it
in `loadersByExtension` in [`src/assets/loader.ts`](src/assets/loader.ts). A type
that the browser fetches by itself, such as a font, needs no loader there:
`loader.url("fonts/Fredoka.ttf")` gives the URL to hand to the browser. It throws
an `AssetError`, in production too, when the asset is not in the manifest.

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

The browser itself fetches the pictures and the [font](#colours-pictures-and-font)
of the UI, so in both modes a broken picture is only left out, and without the
font the text is shown in another one. A picture that is not in the manifest stops
the game from starting.

Maps and part sheets have no fallback, so a map does not load in production
either when its own file or a villager's part sheet is missing or broken. A map
that fails while it is only being preloaded gives a warning in both modes, and is
tried again when the player enters it.

When the game cannot show the map it opens on, in either mode, the page shows the
error's message instead, and the console logs the error.

### The test page

Run `npm run dev` and open `/loader-test.html` at the address it prints. The page
loads the village, `items.json` and the frog's sprites behind a progress bar,
then shows a summary, or the error if something fails to load. It is not part of
the production build.

### The memory test page

This page checks that [leaving a map](#leaving-a-map) frees its GPU memory. Run
`npm run dev` and open `/memory-test.html` at the address it prints. To open it
from the tablet, on the same network, run this instead and use the network
address it prints:

```sh
npm run dev -- --host
```

A map's scene has no textures from image files, so a group of planes stands in for
one, each with a texture of the frog or of one of the village's villagers. The
page tests `disposeObject3D`, not the `dispose()` of a map's scene. It draws the
group once and leaves it, ten times over, and prints how many geometries and
textures are left on the GPU after each round. It ends in `PASS` when round 10
leaves as many as round 1 and leaving has freed textures, and otherwise in
`FAIL`.

It is not part of the production build.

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
[`src/rules/content/fields.ts`](src/rules/content/fields.ts). So far the game
itself uses only `parseMap`; the tests use them all.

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

| Property   | Type           | Default | Set it on                               | Meaning                                                                                |
| ---------- | -------------- | ------- | --------------------------------------- | -------------------------------------------------------------------------------------- |
| `height`   | number         | 0       | A tile of a tileset, or a `height_area` | How far the top of the cell is above the ground plane, in world units                  |
| `rotation` | number         | 0       | An object in the `props` layer          | The turn around the vertical axis, in degrees clockwise seen from above                |
| `scale`    | number above 0 | 1       | An object in the `props` layer          | How many times its usual size the prop is                                              |
| `model`    | string         | `""`    | An object in the `props` layer          | The [model](#props) to show; `""` leaves the choice to the prop's kind, such as `tree` |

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

The positions in [`villageWalk.test.ts`](tools/content/villageWalk.test.ts), which
walks a player around the village, are worked out by hand from that file. Correct
them too if the move changes where a walk starts or stops.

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

## Characters

[`src/rules/entity/`](src/rules/entity) holds how the player, the villagers, the
follower and the wild critters move, and picks what the player can interact with.
So far only the player is in the game. It [walks around](#controls) as a
[marker](#the-3d-world) that shows neither which way it faces nor its swing.

**Units.** Positions, sizes and distances are in world units, like
[the maps](#maps), and speeds in world units per second. v1 measures them in world
pixels, 16 to a tile, so divide a length or speed from v1 by 16: its walking speed
of 72 is 4.5 here. Times are in seconds in both.

**Randomness.** Villagers and wild critters take a random source, an `Rng`, when
they are made. Get one from `seededRng(seed)` in
[`src/rules/random.ts`](src/rules/random.ts); the same seed gives the same numbers
every time. Do not call `Math.random` in the rules, because a test cannot repeat
its numbers.

**Walls.** `standingWalls(map)` in [`world/walls.ts`](src/rules/world/walls.ts)
gives the walls of a map as play starts. Set it as the `walls` of the player, the
villagers and the wild critters; without it they walk through everything. The
player's `update()` also takes the area its feet may not leave, which is
`walkableArea(map)`. The follower needs neither, because it only walks where the
player has walked.

## Folder layout

| Folder              | What belongs there                                                           |
| ------------------- | ---------------------------------------------------------------------------- |
| `src/rules/`        | The rules of the game, as plain TypeScript that can be tested without a page |
| `src/render/`       | Drawing with three.js: scenes, cameras, lights and models                    |
| `src/render/world/` | The [3D world](#the-3d-world) of a map                                       |
| `src/ui/`           | [UI layer](#the-ui-layer): overlay, HUD, screens; joystick and debug overlay |
| `src/assets/`       | Loading maps, data, images and sound from [`../assets`](#assets)             |
| `src/app/`          | The entry point, `main.ts`, which connects the other folders to the page     |
| `src/app/input/`    | Listening to the page for the [controls](#controls)                          |
| `tools/`            | Scripts for development that are not part of the game                        |
| `tools/content/`    | Reading and checking the [content data](#content-data) in the tests          |

**`src/rules/` must not import three.js or anything from `src/render/`,
`src/ui/`, `src/app/` or `src/assets/`, and must not touch the DOM.** The other
folders may import from `src/rules/`. For example, `src/rules/world/tilemap.ts`
says where the map's default spawn is, `src/render/followCamera.ts` works out the
camera's focus, the point it looks at, and `src/app/main.ts` puts the player on
the spawn, passes the player's position to the camera and moves the focus on every
tick and, on every frame, draws with a focus between the last two.

`npm run lint` enforces this with the `src/rules/**` block in
[`eslint.config.js`](eslint.config.js). It catches the DOM through the globals
`window`, `document`, `navigator` and `localStorage`; add others to that list
when they come up.

The folders in `src/rules/` have the names of the v1 packages in
[`../internal`](../internal) that they port, except for two. v1's
`internal/content` holds its lint, which is in `tools/content/` here, and what
`input/` ports is part of v1's `internal/engine`.

| Folder in `src/rules/` | What it holds                                                |
| ---------------------- | ------------------------------------------------------------ |
| `geom/`                | Vectors and rectangles                                       |
| `entity/`              | The player, villagers, the follower and wild critters        |
| `input/`               | The commands, and how each device gives them                 |
| `i18n/`                | The texts in Swedish and English, and switching between them |
| `inventory/`           | The item catalog                                             |
| `combat/`              | Enemies, what enemies and pots drop, and what bosses give    |
| `critter/`             | The critter species                                          |
| `quest/`               | The quests and their steps                                   |
| `dialogue/`            | The conversations with villagers                             |
| `anim/`                | Part sheets, and the rigs that say how a character moves     |
| `ui/`                  | Where the parts of the [HUD](#the-hud) go                    |
| `world/`               | The maps, their walls, and finding the way to a tapped spot  |
| `content/`             | The helper that the parsers read fields with                 |
