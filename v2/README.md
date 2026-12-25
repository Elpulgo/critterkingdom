# Critter Kingdom v2

A rebuild of Critter Kingdom in 3D for the browser, written in TypeScript with
[three.js](https://threejs.org/) and built with [Vite](https://vite.dev/). The game opens
on a [title](#the-title), where you go on with your critter or make a new one. Then it
shows a map as a lit [3D world](#the-3d-world), with [your critter and the map's
villagers, enemies and bosses](#characters) in it and a [HUD](#the-ui-layer) over it. You
[walk around](#controls), [travel](#travel) to other maps and [talk](#talking) to the
villagers, who wander about by themselves. All six [quests](#quests) can be played from
beginning to end. You pick up items, solve [puzzles](#puzzle-pieces), lift and throw
[pots](#pots), [fight](#fights) grumpy enemies with a stick, win over four
[bosses](#the-bosses), wear and use what is in your [backpack](#the-backpack), and hang
[stickers on the walls](#stickers-on-the-walls) of your house. [Wild
critters](#wild-critters-and-the-sticker-book) hop about on the maps: you befriend them
with a snack in [Snack Time](#snack-time), play [Follow the Bounce](#follow-the-bounce)
with those you know already, collect them in the Sticker Book and have one of them follow
you. A sleep in the bed turns [day into night](#day-and-night) and back. The game
[saves](#saves) on the way, and continues from there when you open it again. A deployed
build can be [installed and played offline](#installing-and-offline-play).

Four pages for developers stand beside the game: the [test page](#the-test-page) shows
the asset loader at work, the [memory test page](#the-memory-test-page) checks that
leaving a map frees its GPU memory, the
[characters test page](#the-characters-test-page) shows every character and every
animation, and the [art spike page](#the-art-spike-page) shows what many characters
cost in the 3D world.

Every map, quest, villager, enemy, boss and wild critter of v1 is in v2. What is missing
is sound (#143). [`docs/V2-PARITY.md`](../docs/V2-PARITY.md) lists everything v1 does and
whether v2 does it too, with the few differences that were chosen. Nobody has measured v2
on a tablet yet, or played it there from start to end:
[`docs/V2-SLICE.md`](../docs/V2-SLICE.md) says how to measure it, and the checklist begins
with how to play it through.

v1, the Go game in the rest of this repository, stays playable beside v2 until v2 replaces
it. The [decision log](../docs/PLAN.md#9-decision-log) says when that is. The two share the
content in [`../assets`](../assets) but no code, and nothing here changes how v1 is built
or run: see the [root README](../README.md) for that. v2 can also [continue a save from
v1](#saves-from-v1).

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

To put a build where a tablet can open it, see [Preview build](#preview-build).

## The title

The game opens on its title, over the village, seen from a camera that slowly drifts. You
use it with a finger, the mouse, or Tab and then Enter or Space. A gamepad does nothing
here.

**The first screen** has:

- **Continue**, the big button with the name of your critter. It goes on with the game
  that was played last or, if that one cannot be opened, with the first slot that can. It
  is not there when no slot has a game.
- **The three [save slots](#saves).** One with a game shows the critter's name and goes on
  with that game. An empty one says "Nytt spel", in English "New game", and starts a new
  critter. One whose save [cannot be read](#when-saving-goes-wrong) says "Kan inte öppnas",
  "Cannot be opened", and cannot be pressed.
- **A gear** that opens the [settings](#the-settings-screen).

**A new critter** takes three steps. The critter stands in the village behind them, in the
species and colour that are picked. An arrow at the right goes on, and one at the top goes
back without forgetting the choices.

1. **Who are you?** Twelve species: the fox, the bunny, the hedgehog, the horse, the pony,
   three dolls and four little monsters.
2. **Which colour?** The species' own colour, or grey, pink or yellow.
3. **What is your name?** One of eight names, or one you type, of at most 12 letters. A tap
   on a name, or on "Spela!" beside the text field, starts the game. An empty field gives
   the name Pip.

The new critter is not saved before that last tap, which writes it to its slot. The game
then opens in the village and asks for the [age preset](#the-age-preset).

**Loading.** A progress bar shows until the title can be used. Until then the game loads
what it needs whichever map you play on, which is the texts, the quests, what the villagers
say, the items, the critter species, what [pots](#pots) can leave behind, the
[enemies](#the-enemies) and what the [bosses](#the-bosses) give, and also the village and
every playable critter for the picture. The bar counts only the first part, so it can be
full a moment before the title shows. The map you play on is loaded after you choose a
game. The bar then starts again from empty and counts the map with its music, over the last
picture of the title. If loading fails, an [error message](#missing-or-broken-assets)
shows.

**Without WebGL 2**, which three.js needs, there is no title. Right after the texts are
loaded, a friendly message in the player's language says that the game cannot be shown
here, and to try a newer browser or another tablet. Nothing else is loaded then. The text
is `ui.error.no_webgl` in `../assets/data/strings/`.

[The title's scene](#the-titles-scene) and [the title's view](#the-titles-view) say how it
is made.

### The start button

With [`?title=0`](#settings-in-the-url) there is no title. The game waits behind one
button in the middle of the page instead, "Spela!" or, in English, "Play!". It opens the
slot that was played last, or else slot 1, and plays the fox when that slot has no
critter. This is for measuring and for trying things out.

- **Before the press** the game loads the same as for the title, but not the title's
  picture. Then it reads the save, and loads and builds the map with its characters. The
  button shows once its own text is there. It is pale and cannot be pressed until the rest
  is there too. The world is not drawn, no rules run and the game is not saved.
- **A progress bar** under the button fills meanwhile, and goes away when the button can be
  pressed. The first fifth is what every map needs, and the rest is the map with its music.
  The critter's rig and the pictures of the items and the effects do not count, so the bar
  can be full a moment before the button is ready.
- **The press** takes the button away. Only then does the game draw the world and start
  the [ticks](#ticks-and-frames).
- **If loading fails**, an [error message](#missing-or-broken-assets) takes the button's
  place.
- **Without WebGL 2**, which three.js needs, there is no button either. Right after the
  texts are loaded, a friendly message in the player's language says that the game cannot be
  shown here, and to try a newer browser or another tablet. The quests, the items and the
  map are not loaded then. The text is `ui.error.no_webgl` in `../assets/data/strings/`.

Press it in the same ways as the buttons of the title.

### The start times

The [debug overlay](#the-debug-overlay) shows how long the start took, as two times.
Neither includes the time that the player took to choose or to press. They do not mean the
same with and without the title, so compare only starts of the same kind:

| Time          | With the title                                                                      | With `?title=0`                                                                 |
| ------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `ready`       | From opening the page until the title shows                                         | From opening the page until the button can be pressed, with the map loaded      |
| `first frame` | From choosing a game until its first frame is drawn, so it includes loading the map | From the press until the first frame is drawn, with nothing left to load for it |

### The code for the start

| Where                                                      | What it does                                                                               |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [`src/rules/title/title.ts`](src/rules/title/title.ts)     | The rules of the title: its screens, what each button does and what is saved               |
| [`src/app/titleFlow.ts`](src/app/titleFlow.ts)             | Loads the title's scene, passes on the taps, and opens the chosen game                     |
| [`src/ui/titleView.ts`](src/ui/titleView.ts)               | Makes the [screen](#screens) of the title                                                  |
| [`src/ui/startScreen.ts`](src/ui/startScreen.ts)           | Makes the [screen](#screens) with the start button, and the one with only the progress bar |
| [`src/app/loadProgress.ts`](src/app/loadProgress.ts)       | Combines the two parts of the loading with `?title=0` into one progress                    |
| [`src/render/webglSupport.ts`](src/render/webglSupport.ts) | Tells whether the browser has WebGL 2                                                      |
| [`src/app/startTimer.ts`](src/app/startTimer.ts)           | Works out the two times                                                                    |
| [`src/app/main.ts`](src/app/main.ts)                       | Shows the title or the start button, and calls `playGame()` with the chosen game           |

## Settings in the URL

The player's own choices are on the [settings screen](#the-settings-screen). Add these to
the address of the game, for example `/?debug&dpr=2`; they work in the production build
too.

| Setting            | What it does                                                                                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `?title=0`         | Skips the [title](#the-title): the game waits behind the [start button](#the-start-button) and opens the slot that was played last. Any other value shows the title           |
| `?map=woods`       | Opens `maps/woods.tmj` instead of the saved map, or of the village in a new game                                                                                              |
| `?debug`           | Shows the [debug overlay](#the-debug-overlay); `?debug=0` leaves it off                                                                                                       |
| `?demo=walk`       | Makes the critter walk a loop around where it starts, and no control but the backpack and the gear works; any other value does nothing                                        |
| `?lang=en`         | Shows the game's texts in English, and `?lang=sv` in Swedish; anything else gives the language in the [device settings](#saves), or else Swedish                              |
| `?dpr=2`           | Caps the pixel ratio at 2 instead of at the cap in the [preferences](#preferences)                                                                                            |
| `?pad`             | Turns on the [joystick](#the-joystick), and `?pad=0` turns it off, whatever the [preferences](#preferences) say; Little Explorer [turns it off](#the-age-preset) all the same |
| `?preset=explorer` | Plays on that [age preset](#the-age-preset) without asking, and `?preset=little-explorer` on the other; any other value plays as Explorer, and an empty one counts as none    |
| `?arrow=0`         | Turns off the [guide arrow](#the-guide-arrow), and `?arrow` turns it on, whatever the [age preset](#the-age-preset) says                                                      |

`?map=` takes the name of a file in `../assets/maps`, without `.tmj`. The critter starts
at that map's default spawn, with the quests and items of the save. The game still
[saves](#saves), so it continues on that map when you open it without `?map=` later. It
does not skip the title, and the map opens for whichever game is chosen there. A name with
anything but a-z, 0-9 and \_ in it is ignored, as if `?map=` was not there. If there is no
map with the name, the page shows an error message instead of the game.

The pixel ratio is how many pixels the game draws per CSS pixel, in each
direction. It is the screen's own ratio, but never more than the cap. `?dpr=`
takes a number and keeps it between 0.5 and 3; anything else gives the cap in the
[preferences](#preferences).

### Preferences

The preferences are the player's choices for the device, the same for all save slots:
sound, reading aloud, the controls (tapping or the joystick), Peaceful and the pixel
ratio cap (1, 1.5 or 2). They are kept in the browser [beside the saves](#saves), under
the same key and in the same shape as in v1, with the cap added. Without any the game
plays with sound, reading aloud, tapping, Peaceful off and a cap of 1.5.

The player changes them on the [settings screen](#the-settings-screen). The controls, the
cap and [Peaceful](#peaceful-mode) already do something. The other two are only kept,
because there is no sound yet (#143).

`createLiveSettings` in [`src/app/liveSettings.ts`](src/app/liveSettings.ts) holds what
the game runs with:

- It starts from the stored preferences, with `?pad` and `?dpr=` laid over them. What the
  URL says holds for that run and is not stored.
- `attach()` connects a part of the game that a preference changes, such as the renderer,
  and applies the preferences to it.
- `change()` applies new preferences to every attached part at once. It stores only what
  differs from what the game ran with, so a value from the URL is stored only once the
  player changes that preference. When storing fails, the change holds until the page is
  closed and the console shows a warning.
- `changeForRun()` applies preferences without storing them. The
  [age preset](#the-age-preset) turns the joystick off with it.

### The age preset

The first time a slot is played, the game asks who is playing, with two picture buttons
over the village: one star for Little Explorer and two for Explorer. The world waits behind
the picker, and only a pick closes it. The pick is in the slot from its next
[save](#saves), so the next start does not ask.

| Preset          | Guide arrow | Joystick                                                  | [Enemies](#the-enemies)            |
| --------------- | ----------- | --------------------------------------------------------- | ---------------------------------- |
| Little Explorer | Shows       | Off at every start; the player can turn it on for the run | Slower and fewer, with 1 hit point |
| Explorer        | Hidden      | As in the [preferences](#preferences)                     | All of them                        |

`choosePreset` in [`src/app/preset.ts`](src/app/preset.ts) decides what a start plays on:
[`?preset=`](#settings-in-the-url), else the preset in the slot, else it asks. It also asks
when the slot holds a preset that the game does not know. A preset from the URL replaces
the one in the slot. `createAgePreset` in the same file applies the preset, and
[`src/ui/presetPickerView.ts`](src/ui/presetPickerView.ts) makes the picker. The
enemies of a map take the preset when the critter enters it. After a pick `main.ts` starts
the visit to the first map over, so that they follow the pick there too.

### The settings screen

A gear opens it: one on the title's first screen, and one under the backpack button of the
[HUD](#the-hud). The switches and the languages are pictures, for a player who cannot read
yet:

- **A button for each switch**: sound, reading aloud, the controls and Peaceful. One that
  is off is grey with a red slash. The controls are never off: the button shows a joystick
  or, for tapping, footsteps.
- **The three pixel ratio caps**, 1, 1.5 and 2. None is marked while `?dpr=` gives another
  one.
- **A flag for each language**, Swedish and English.

A switch or a cap changes the [preferences](#preferences) at once. A flag stores the
language in the [device settings](#saves), saves the game that is running and loads the
page again, because all texts are loaded in one language at the start. It takes `?lang=`
out of the address, which would win over the choice. When the browser cannot store the
language, the page is not loaded again and the console shows a warning.

The close button, Esc and a tap outside the panel close it. Unlike the buttons of the HUD
that press paw and backpack, the gear and the buttons here wait for the click: the click
that ends a tap would otherwise press what has come under the finger. So the gear on the
HUD may not react while another finger is held on the ground.

| Where                                                    | What it does                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------ |
| [`src/ui/settingsView.ts`](src/ui/settingsView.ts)       | Makes the [screen](#screens), and reports what is pressed    |
| [`src/app/settingsScreen.ts`](src/app/settingsScreen.ts) | Opens and closes it, and applies and stores what is pressed  |
| [`src/app/main.ts`](src/app/main.ts)                     | Makes one for the title and one for the game, and the reload |

### The debug overlay

With `?debug` the overlay shows once a game is chosen on the [title](#the-title), or after
the press on the [start button](#the-start-button). It lies on top of the petals of the
[HUD](#the-hud), and its text changes at most twice a second.

| Line                      | What it shows                                                                                                                           |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `FPS`, `Frame time`       | The frame rate and the frame time, as averages over the last half second                                                                |
| `Start`                   | The two [start times](#the-start-times)                                                                                                 |
| `Download`                | The size of the page and all files it has requested so far, compressed as they were sent, and how many they are. Cached files count too |
| `JS heap`                 | The memory that JavaScript uses, or `n/a` in a browser that does not tell it, such as Safari                                            |
| `Draw calls`, `Triangles` | Those of the last frame                                                                                                                 |
| `Textures`, `Geometries`  | How many are on the GPU                                                                                                                 |
| `Input`                   | What the player asks for                                                                                                                |

`Download` grows for a while after the start and after [travelling](#travel), because the
maps next to the open one load in the background, and after the start the files of all the
other maps for the [guide arrow](#the-guide-arrow). What the
[service worker](#installing-and-offline-play) downloads for offline play does not count.

The last line, `Input`, shows the [direction](#controls) of the last tick, x and
then y, and how often paw and backpack were pressed since the page was opened. A
tap on the ground gives no direction, so `move` stays at 0 then. A press while a
[screen is open](#while-a-screen-is-open) does not count.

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

**Paw** [throws the pot](#pots) that the critter carries, whatever is in front of it.
Without a pot, paw does the first of these that it can, with what is within reach in front
of the critter. Only a hungry boss may also be beside or behind it:

1. It [meets a wild critter](#befriending) that is nearer than every villager and item.
2. It [talks](#talking) to a villager.
3. It picks up an item.
4. It [feeds a hungry boss](#feeding-a-boss).
5. It uses the [puzzle piece](#puzzle-pieces), such as a [pot](#pots).
6. It opens the [sticker picker](#the-sticker-picker) for a wall slot.
7. It [sleeps in a bed](#day-and-night).
8. It [pets the companion](#the-companion), but not with an enemy or a fighting boss
   just ahead, also behind the companion: then it swings.
9. It [swings](#swinging) the weapon in use.

**Backpack** opens the [backpack](#the-backpack). With [`?debug`](#settings-in-the-url)
the debug overlay counts the presses of both.

Tapping a villager walks the critter straight up to it, and the two start to talk when the
critter gets there. A tapped wild critter is met, a tapped item is picked up, a tapped pot
is lifted, unless the critter carries one already, and a tapped wall slot opens the sticker
picker in the same way; the critter also picks up every item it walks over, and whatever a
[pot](#pots) left behind. The items of a
[quest](#quests) are only there while the quest is active. Tapping an enemy walks the
critter up to it and [swings at it](#swinging) until it is defeated. If a wall stops the
critter on the way, nothing happens. `tapTargets` in
[`src/app/actors.ts`](src/app/actors.ts) holds all that can be tapped: the villagers, the
wild critters, the enemies, the pots, the items and the wall slots. A wall slot is tapped on
top of the [raised wall](#ground), where its sticker or mark is, or on the front of the wall
below that. A tapped boss, bed or companion counts as the ground under the tap.

### Puzzle pieces

What the player can do with each kind of piece on a map:

| Piece         | With paw                                                                            | By walking                                                       |
| ------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Block         | Pushes it one cell, the way the critter faces                                       | Walk against it for 0.3 seconds, and again for each further cell |
| Switch        | Nothing                                                                             | Push a block onto it; every switch of a puzzle needs one         |
| Mushroom      | Lights it. In the right order they solve the puzzle; a wrong one puts them all out  | Nothing                                                          |
| Painting      | Nothing                                                                             | Nothing; it shows the order of the mushrooms, from left to right |
| Step tile     | Nothing                                                                             | Step on the tiles in the order of their dots                     |
| Pot           | Lifts it, and what it leaves, if anything, can be picked up. The next paw throws it | Nothing                                                          |
| Key door      | Opens it and uses up one key                                                        | Nothing                                                          |
| Puzzle door   | Nothing                                                                             | It opens by itself when its puzzle is solved                     |
| Bramble       | Cuts it, if the critter has the snippers, which are not used up                     | Nothing                                                          |
| Shallow water | Nothing                                                                             | Walk through it once the critter has the splash boots            |

- **Walking against a block** works with a direction, or with a finger or mouse button held
  on the ground beyond it. A tap alone does not push, and neither does a critter that
  carries a [pot](#pots).
- **A mushroom out of order** puts them all out. Only the first one of the order lights
  even then, as a new start.
- **When paw cannot do anything** with the piece in front, such as a key door without a key
  or a block with a wall behind it, nothing happens. The critter does not swing either.
- **Tapping a piece** counts as a tap on the ground there, except on a [pot](#pots), which
  the critter walks up to and lifts, unless it carries one.
- **What stays.** Solved puzzles, open key doors and cut brambles stay so, also in the
  [save](#what-a-save-holds). A puzzle that is not solved yet starts over each time the
  critter arrives on the map or wakes from [a nap](#the-nap), and lifted [pots](#pots) are
  back.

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

With the joystick on, in the [preferences](#preferences) or with `?pad` in the URL, a
finger that lands on the left half of the screen steers instead of tapping. A
joystick shows where it landed, and the critter walks once the finger has slid 16
CSS pixels from there. A second finger on the left half does nothing, and the right
half still takes taps. What a finger does is decided where it lands and stays so until
it lifts.

### Where the code is

Once per [tick](#ticks-and-frames), `input.read()` merges all devices into one
`Commands` object: a direction, the point held on the ground, paw and backpack.
The rules see only that, never an event of the browser. A tap, a click or a press
of a key that begins and ends between two ticks is still in exactly one
`Commands`. A gamepad is only looked at once per tick, so there a press must last
until the next one.

| Where                                                              | What it does                                                                                 |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| [`src/app/input/input.ts`](src/app/input/input.ts)                 | Listens to the page, asks for the gamepads and makes the `Commands`                          |
| [`src/app/input/gestures.ts`](src/app/input/gestures.ts)           | Stops the long-press menu, and pinch zoom in old versions of Safari, on the canvas           |
| [`index.html`](index.html)                                         | Stops scrolling, zooming and selecting with CSS                                              |
| [`src/rules/input/`](src/rules/input)                              | `Commands`, and what each key, gamepad button and finger means                               |
| [`src/rules/input/commands.ts`](src/rules/input/commands.ts)       | `worldCommands`: no commands behind [a screen](#while-a-screen-is-open) or a [fade](#travel) |
| [`src/app/pick.ts`](src/app/pick.ts)                               | Finds what is under a point of the canvas, with the two below                                |
| [`src/render/pointerRay.ts`](src/render/pointerRay.ts)             | Turns a point of the canvas into a line of sight                                             |
| [`src/rules/world/tapPick.ts`](src/rules/world/tapPick.ts)         | Finds the ground or the character on that line                                               |
| [`src/rules/world/pointerWalk.ts`](src/rules/world/pointerWalk.ts) | Walks the player to what was tapped                                                          |
| [`src/rules/world/route.ts`](src/rules/world/route.ts)             | Plans the route there, with the A\* search in [`path.ts`](src/rules/world/path.ts)           |
| [`src/ui/hud.ts`](src/ui/hud.ts)                                   | Makes the paw, the backpack and the gear button                                              |
| [`src/ui/joystick.ts`](src/ui/joystick.ts)                         | Draws the joystick                                                                           |

A button on the screen calls `input.press("paw")` or `input.press("backpack")`,
as `main.ts` lets those of the HUD do. Those press as soon as a finger lands on
them, not on the click: a browser may send no click for a finger that taps while
another one is held on the ground.

## Travel

The critter travels to another map by walking into a **warp**, such as the door of the
house or the path out of the village. A warp is a rectangle on the map that names the map
it leads to and the spawn to arrive on; the [Maps](../README.md#maps) section of the root
README says how to make one.

1. **Leaving.** On the [tick](#ticks-and-frames) that the critter's feet are in a warp,
   the next map starts to load. The critter stops, and the world gets no commands until
   the critter has arrived. The picture fades to cream in 0.2 seconds. The [HUD](#the-hud)
   stays in sight, and the villagers walk on.
2. **Waiting.** The picture stays covered until the next map is ready, however long that
   takes. It is usually short, because the maps next to the open one are loaded ahead.
3. **Arriving.** The critter stands on the spawn that the warp names, the map that was
   left is [freed](#leaving-a-map), and the game [saves](#saves). The picture fades in
   again in 0.2 seconds, and the critter can already walk. A finger or mouse button held
   since before the arrival does nothing until it is let go, so it does not walk the
   critter straight back. Keys, a gamepad and [the joystick](#the-joystick) steer at once.

**When the spawn is blocked**, because a closed door, gate, bramble or shallow water
leaves no room for the critter's feet there, the critter stands next to it instead: on the
nearest free place from which it can walk to the map's default spawn, so never shut in
behind what is closed. This happens on the way out of the bramble thicket, the pebble beach
and the tree roots while the bramble or the water outside is still closed, as it can be
after opening one of them with `?map=`. Without such a place the critter stands on the
default spawn.

**When the next map cannot be entered**, because it does not load, has no spawn with that
name, or has a villager, an enemy or a boss without a 3D model, the game stops for good and
shows an [error message](#missing-or-broken-assets) that names the map.

**What closes the way.** From the village the critter can always walk to the house and the
meadow. The other maps lie behind something that has to open first:

| Map                                          | What is in the way                        | What opens it                                       |
| -------------------------------------------- | ----------------------------------------- | --------------------------------------------------- |
| Woods                                        | A gate on the bridge in the meadow        | Finishing [Fix the Bridge](#playing-fix-the-bridge) |
| Bramble thicket                              | A bramble in the woods                    | The snippers, which lie in the woods                |
| Glow Cave                                    | A gate in front of the cave in the meadow | A firefly as companion, or the lantern              |
| Tree roots                                   | Shallow water in the village              | The splash boots                                    |
| Pebble beach, and the shell grotto behind it | Shallow water in the woods                | The splash boots                                    |

**Every one of these maps can be reached.** The splash boots are the reward of the
[Bristlecone](#the-bosses), the boss of the bramble thicket, so the snippers come first.
Nothing gives the lantern, in v1 either, so only a firefly as
[companion](#the-companion) opens the Glow Cave. [`?map=`](#settings-in-the-url) opens any
map without all this: `?map=glow_cave` starts inside the cave. The map for testing
`?map=gate_test` has both the snippers and the splash boots, and the save keeps them.

### Music on travel

Nothing plays music yet (#143), but the place for it is there. `createTravel` calls
`setMusic(track)` with the `music` property of the map, or `""` for a map without one: once
for the first map and again on every arrival, also when the track stays the same.
`main.ts` passes a function that does nothing. The track's file,
`audio/music/<track>.ogg`, is already loaded together with the map.

### The code for travel

| Where                                                              | What it does                                                                  |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| [`src/app/travel.ts`](src/app/travel.ts)                           | Notices the warp, runs the fade, waits for the next map and enters it         |
| [`src/rules/world/transition.ts`](src/rules/world/transition.ts)   | The timing of the fade: out, covered while waiting, and in                    |
| [`src/ui/fadeView.ts`](src/ui/fadeView.ts)                         | The flat colour over the picture, under the HUD; `ui.css` gives it the colour |
| [`src/app/stage.ts`](src/app/stage.ts)                             | Loads a map, builds what is drawn on it, and frees that with `dispose()`      |
| [`src/rules/world/pointerWalk.ts`](src/rules/world/pointerWalk.ts) | Ignores a pointer held since before the arrival, with `awaitRelease`          |
| [`src/app/actors.ts`](src/app/actors.ts)                           | Puts the critter on the spawn, or next to it when that is blocked             |
| [`src/app/main.ts`](src/app/main.ts)                               | Connects them: runs `travel.update()` on every tick, after the actors         |

What is made anew for each map is a `Visit` in `main.ts`: the stage, the critter, the
villagers, the enemies and the bosses, the wild critters, the
[companion](#the-companion)'s place, the items, the camera and the place of the [guide
arrow](#the-guide-arrow). The session, the petals, which bosses are friends, the [time of
day](#day-and-night), the saving, the renderer, the input and the UI last for the whole
game.

[`travelPlay.test.ts`](src/app/travelPlay.test.ts) walks from the village into the house
and out to the meadow with the real map and data files, and checks the save on the way. It
also arrives through every warp of every map, and checks that the critter can walk on from
there.

## Talking

A villager talks in a box at the bottom of the screen, with a portrait, a name and
a text that types out. The conversations are v1's, from
`../assets/data/dialogue/<villager>.json`, in the language
[the game starts in](#settings-in-the-url).

**The speech bubble** shows over the villager that paw would talk to now: the nearest
one within 1.5 tiles and in front of the critter. It is hidden while a screen is open, and
while a [wild critter](#befriending) is nearer than the villager, because paw then goes to
the wild critter.

**A conversation starts** when the player presses paw while the bubble shows, or when
the critter reaches a villager that was tapped. The camera eases to the villager, and back
to the critter at the end. A villager without a dialogue file, or with nothing to say at
the moment, opens no box; the console shows a warning.

**It advances** with paw, from any device, or a tap anywhere on the screen. The first
press shows the rest of a line that is still typing, and the next one goes to the next
line. After the last line the box closes.

**Choices** are one or two buttons that show once the question has typed out. Then the
player has to pick one:

- by a tap on the button
- or by a direction and paw: left highlights the first button, right the last, and paw
  picks the highlighted one.

A tap beside the buttons does nothing, and neither does paw while no button is
highlighted.

The world gets no commands during a conversation, but it
[does not stop](#while-a-screen-is-open): the other villagers walk on.

### What is not there yet

**Reading aloud** (#143). There is no speaker button, and talking makes no sound.

### The code for talking

| Where                                                          | What it does                                                                                           |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [`src/app/talk.ts`](src/app/talk.ts)                           | The talker: opens a conversation, runs it once per tick, closes it, and tells who is speaking          |
| [`src/app/talkContent.ts`](src/app/talkContent.ts)             | Loads both string tables, every dialogue and every quest, whichever map they are for                   |
| [`src/app/actors.ts`](src/app/actors.ts)                       | Tells whom paw would talk to, and when the critter starts to talk                                      |
| [`src/rules/dialogue/runner.ts`](src/rules/dialogue/runner.ts) | Picks the node a conversation starts at, and steps through its lines and choices                       |
| [`src/rules/session/`](src/rules/session)                      | What a dialogue file's conditions and actions mean, and the quests, items and companion they are about |
| [`src/rules/ui/dialogueBox.ts`](src/rules/ui/dialogueBox.ts)   | What paw, a tap, a direction and a pick do in the box                                                  |
| [`src/rules/ui/typewriter.ts`](src/rules/ui/typewriter.ts)     | Types out a line, 40 characters a second                                                               |
| [`src/ui/dialogueView.ts`](src/ui/dialogueView.ts)             | Draws the box in HTML, and takes the taps                                                              |
| [`src/rules/ui/bubbleLayout.ts`](src/rules/ui/bubbleLayout.ts) | Works out where the speech bubble goes, above a head and inside the screen                             |
| [`src/render/screenPoint.ts`](src/render/screenPoint.ts)       | Finds where a point of the world, such as that head, shows on the canvas                               |

`main.ts` connects them. It makes one session, from
[`session.ts`](src/rules/session/session.ts), which goes on from [the save](#saves) and
lasts on every map for as long as the page is open. The dialogues ask about it and change
it through the `TalkState` interface, and the talker tells it about every talk, also with
a villager who has nothing to say. A line can also ask for the
[companion](#the-companion), which the session knows, and for the [time of
day](#day-and-night). It hears of the talk after the conversation has picked where it
starts, so a villager still says the lines for handing in a quest that the talk finishes.

[Appendix A of the plan](../docs/PLAN.md#appendix-a-data-format-sketches) describes a
dialogue file, with its conditions and actions. A new kind of condition or action goes
in `talkRules.ts`.

## Quests

A villager gives a quest in a [conversation](#talking), and the player follows it with
the [quest tracker](#the-quest-tracker) and the [guide arrow](#the-guide-arrow). The
quests are v1's, from `../assets/data/quests/`. As in v1, one main quest and two side
quests can be active at once.

### Playing "Fix the Bridge"

Everything in this quest is on one map. The Beaver only offers it when the
[save](#saves) has not finished it yet and has fewer than two side quests active;
otherwise [start over](#starting-over) first.

1. Open the game with `/?map=meadow&title=0&lang=en&preset=little-explorer`, which skips
   the title and turns on the guide arrow, and press "Play!". The critter starts at the
   left edge of the meadow, and Beaver Woodcutter is near its top right corner, by the
   bridge.
2. Talk to the Beaver and answer "Yes!". Three planks appear in the grass nearby. A row
   with 0/3 shows in the tracker, and the arrow leads to the nearest plank.
3. Pick up the planks. After the third one the arrow leads to the Beaver. The tracker
   shows 0/3 again, now for the planks to hand over.
4. Talk to the Beaver, who takes the planks. When the conversation closes, the
   celebration opens.

The gate on the bridge is then open, and the critter can [walk on into the woods](#travel).

### Playing across maps

Three side quests of the village lead to the meadow and back. Start in the village, and
leave it by the path at its right edge:

- **Berry Pie.** Baker Badger asks for five berries. Pick them up in the meadow, then talk
  to the Baker again.
- **The Missing Hat.** Grandma Hedgehog has lost her hat. Entering the meadow finishes the
  first step. Pick up the hat there, then talk to Grandma again.
- **Slimes in the Berry Patch.** Baker Badger only offers it once Berry Pie is done.
  Defeat three Sulky Slimes in the meadow, then talk to the Baker again. They hop about in
  the berry patch at the top of the map, and [Fights](#fights) says how to defeat them.
  They are back when you enter the meadow again.

The [guide arrow](#the-guide-arrow) shows the way between the two maps: in the village it
leads to the path to the meadow, and back again once the step is to talk to the villager.
Slimes in the Berry Patch has no arrow until the slimes are defeated.

### Playing "Scared Little Mouse"

This side quest needs [the night](#day-and-night), a [wild critter](#befriending) and
[a companion](#the-companion). Start in the village:

1. Talk to Pip Mouse and answer "Yes!".
2. Go into the house and press paw at the bed. It is night when you come out.
3. Look for a firefly at the pond of the village or of the meadow. Which critters are there
   is up to chance: if none of them is a firefly, go to another map and back.
4. Tap the firefly and give it the berry. That finishes the first step.
5. Open the backpack, turn to the stickers, tap the firefly and press "Follow me".
6. Talk to Pip while it is still night. When the conversation closes, the celebration
   opens.

The arrow shows only for the last step, when it leads to Pip, from another map by the way
to the village. A player who befriended a firefly before accepting the quest has to meet
one again and win [Follow the Bounce](#follow-the-bounce).

### Playing "The Sleepy Tree"

This is the main quest. It collects the four glow seeds that the [bosses](#the-bosses)
give, one each. Glow seeds that the player holds already count too, so it can also be
accepted after a boss is won over.

1. Talk to Mayor Owl in the village and answer "Yes!".
2. Finish [Fix the Bridge](#playing-fix-the-bridge) and walk into the woods. Pick up the
   snippers there and cut the bramble with paw. The bramble thicket is behind it, and at
   its end the Bristlecone. It also gives the splash boots.
3. Wade through the shallow water in the village, to the tree roots and the Queen
   Grumblebee.
4. Wade through the shallow water in the woods, to the pebble beach. The shell grotto and
   the Cranky Crab are behind it.
5. Have a firefly [follow the critter](#the-companion) into the Glow Cave, to the Grumbling
   Grub. [Scared Little Mouse](#playing-scared-little-mouse) says how to find one. This
   needs neither the bridge nor the boots, so it can also come first.
6. Bring the seeds to Mayor Owl. When the conversation closes, the celebration opens, and
   the Big Tree beside the mayor is awake. It is still awake after a reload.

The guide arrow shows only for the last step, when it leads to the mayor, from another map
by the way to the village. To get there faster while testing, open a boss's
[test room](#the-bosses) with `?map=`: that boss gives the same there, and the save keeps
it.

### Picking up items

An item is picked up when the critter walks over it, when the player presses paw with the
item in front of the critter and nothing there that [paw](#controls) goes to first, or
when the player taps it. It goes into the [backpack](#the-backpack). An item that belongs
to a quest is only on the map while that quest is active, and an item that was picked up
does not come back, also not after a reload. [Items on the map](#items-on-the-map) says
how they are drawn.

### The quest tracker

The tracker is on the [HUD](#the-hud), under the petals. It has a row for each active
quest, the main quest first, and is hidden without any. A row shows the icon of the
quest's current step and, when the step needs more than one of something, a count such as
2/3. An icon without a picture, such as the plank's, shows as a star.

### The guide arrow

The arrow leads to the goal of the quest in the top row of the tracker:

- the villager to talk to or to bring something to, wherever that villager has wandered
- or the nearest item to pick up
- or, when the goal is on another map, the way out towards it: the [warp](#travel) that
  starts the way with the fewest warps. A step to go to a place leads there in the same way.

As in v1, it does not look at whether something closes the way.

It bobs above a goal that is in view, if there is room above it. Otherwise it sits at the
edge of the screen and points the way. It keeps clear of the tracker, the petals, the stars
of a [boss](#the-bosses) and the buttons, and a tap on it goes through to the world.

There is no arrow while a screen is open, or when no way leads to a goal of the step. A step
to defeat enemies never has one, also when they are on the map, and neither has the step
to get the glow seeds of the [bosses](#the-bosses). As in v1, the arrow shows for Little
Explorer and not for Explorer, the two [age presets](#the-age-preset). [`?arrow` and
`?arrow=0`](#settings-in-the-url) win over the preset.

To know the ways, `loadAtlas` loads the file of every map, without its music and its models,
as soon as the game is played. No start waits for it, so the arrow can come a moment after
the first frame.

### The celebration

When a quest ends, a screen shows its title, the happy villager who gave it and the
reward, if it has one, under falling confetti. It opens as soon as no other screen is
open, so after the conversation that ended the quest. Several finished quests are
celebrated one at a time, the one finished first before the others.

Paw or a tap anywhere closes it. It ignores both for the first 0.6 seconds, so that a
player who is still tapping through the conversation gets to see it. It makes no sound yet
(#143).

### The code for quests

| Where                                                                    | What it does                                                                           |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| [`src/rules/quest/log.ts`](src/rules/quest/log.ts)                       | The quest log: where each quest stands, and which events move it                       |
| [`src/rules/quest/state.ts`](src/rules/quest/state.ts)                   | Turns the log into a value to save, and back, as a part of the session's               |
| [`src/rules/session/session.ts`](src/rules/session/session.ts)           | The session: the quest log, the items held and picked up, the rewards and the stickers |
| [`src/rules/session/sessionState.ts`](src/rules/session/sessionState.ts) | What [a save holds](#what-a-save-holds) of the session                                 |
| [`src/app/talkContent.ts`](src/app/talkContent.ts)                       | Loads every quest, with `loadQuests`                                                   |
| [`src/app/itemCatalog.ts`](src/app/itemCatalog.ts)                       | Loads `items.json`                                                                     |
| [`src/app/sessionItems.ts`](src/app/sessionItems.ts)                     | Connects the items of the map, and what pots leave, to the session                     |
| [`src/app/actors.ts`](src/app/actors.ts)                                 | Lets the critter pick up items                                                         |
| [`src/render/world/itemSprites.ts`](src/render/world/itemSprites.ts)     | Draws the items of the map, and what pots and enemies left                             |
| [`src/rules/ui/tracker.ts`](src/rules/ui/tracker.ts)                     | Works out the rows of the tracker and where they go; `hud.ts` draws them               |
| [`src/rules/guide/guide.ts`](src/rules/guide/guide.ts)                   | Finds the place on the map that a step leads to, or the way out towards it             |
| [`src/app/atlas.ts`](src/app/atlas.ts)                                   | Loads every map of the game for that, as data only                                     |
| [`src/rules/ui/arrow.ts`](src/rules/ui/arrow.ts)                         | Places the arrow on the screen, clear of the rest of the HUD                           |
| [`src/app/guideArrow.ts`](src/app/guideArrow.ts)                         | Combines those two for the top quest and the camera; `hud.ts` draws the arrow          |
| [`src/app/celebrate.ts`](src/app/celebrate.ts)                           | The celebrator: queues the finished quests, and opens and closes their celebrations    |
| [`src/rules/ui/celebration.ts`](src/rules/ui/celebration.ts)             | What a celebration shows, and when it may close                                        |
| [`src/ui/celebrationView.ts`](src/ui/celebrationView.ts)                 | Draws the celebration and its confetti in HTML, and takes the taps                     |

`main.ts` connects them. A quest only moves through the session, which tells the quest log
what happened. The game calls `startQuest` and `talkTo` for a conversation, `collect` for
an item on the map, `befriend` for a [wild critter](#befriending) or a [boss that is
fed](#feeding-a-boss), `defeatEnemy` for each enemy that is [defeated](#fights),
`clearRoom` for each [room](#rooms-that-lock) that is cleared, `solvePuzzle` for each
solved [puzzle](#puzzle-pieces) and `enterArea` for [arriving on a map](#travel); the map
that the game opens on is no arrival. Nothing tells it of a hidden thing that is found, so
a `find` step cannot be finished yet.

[`questPlay.test.ts`](src/app/questPlay.test.ts) plays Fix the Bridge with the real map
and data files, from the first talk to the end of the celebration.
[`befriendPlay.test.ts`](src/app/befriendPlay.test.ts) plays what Scared Little Mouse
needs, without the quest: from the bed to a firefly that follows the critter.
[`fightPlay.test.ts`](src/app/fightPlay.test.ts) defeats the slimes of the meadow for
Slimes in the Berry Patch, and clears a room of the glow cave for a quest of its own.

## Pots

A pot is solid until it is lifted. The player lifts it with paw, when it is in front of
the critter and there is nothing that [paw](#controls) goes to first, or with a tap on it,
which walks the critter to it first. Then its cell can be walked on, and the critter
carries the pot over its head, wherever it walks on the map.

**The next paw throws the pot** the way the critter faces, and does nothing else. It flies
2.5 tiles in a quarter of a second, sinks to the ground on the way and breaks there, or
earlier at anything that stops a critter's walk. Then it is gone. As in v1, it flies over
villagers, enemies and bosses and does nothing to them.

While the critter carries a pot, it can still talk to a tapped villager, swing at a tapped
enemy and pick up what it walks over. It pushes no block, and a second pot that is tapped
stays where it is.

**What it leaves** lies on that cell, and the critter picks it up like
[an item of the map](#picking-up-items). An item goes into the [backpack](#the-backpack)
and counts for a quest that collects such items. A heart does not go into the backpack: it
gives back [one petal](#petals-and-hearts).

- A pot with a `holds` property on the map always leaves that.
- Any other pot rolls the entries of `../assets/data/pots.json` in order and leaves the
  first one that hits, or else nothing. With today's file that is a heart half of the
  time, and otherwise a berry one time in five.

**Pots stand again**, the carried and the thrown one too, whenever the critter arrives on
the map, after a reload, and when the critter wakes from [a nap](#the-nap). What a pot left
is gone then, if nobody picked it up.
An item that a pot `holds` is given only once: when the critter has picked it up, the
[save](#what-a-save-holds) remembers that, and the pot is empty from then on. Hearts and
rolled items can come again every time.

The village and the meadow have no pots. To see some, open `?map=testroom`, which has two
that roll, `?map=glow_cave`, which has one with a heart, or `?map=puzzle_test`, which has
one that rolls, one with a key and one with a heart.

| Where                                                                | What it does                                                          |
| -------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [`src/rules/world/pots.ts`](src/rules/world/pots.ts)                 | Which pots stand, what a lifted one leaves, carrying and throwing one |
| [`src/rules/combat/drops.ts`](src/rules/combat/drops.ts)             | Reads `pots.json`                                                     |
| [`src/rules/world/walls.ts`](src/rules/world/walls.ts)               | The walls of the map, in which a lifted pot opens its cell            |
| [`src/app/actors.ts`](src/app/actors.ts)                             | Lets the critter lift and throw pots, and keeps what they left        |
| [`src/app/sessionItems.ts`](src/app/sessionItems.ts)                 | Gives what is picked up, except a heart, to the session               |
| [`src/render/world/mapScene.ts`](src/render/world/mapScene.ts)       | Draws the pots that stand, the carried one and the thrown one         |
| [`src/render/world/itemSprites.ts`](src/render/world/itemSprites.ts) | Draws what the pots left                                              |

## Fights

Some maps have grumpy enemies, and four have a [boss](#the-bosses). Nobody dies: a
defeated enemy cheers up and runs off, a boss becomes a friend, and a critter without
petals takes a nap. The rules come from v1. A fight stands still while [a screen is
open](#while-a-screen-is-open) and while the critter is [leaving the map](#travel).

To try a fight, open `?map=testroom`, which has a slime, a thistle beast, a mushroom and a
Big Petal, or walk to the meadow. There are enemies in the woods, the Glow Cave and the
shell grotto too. The bramble thicket and the tree roots have the pinecones and the bees,
and [each boss](#the-bosses) has a test room; [What closes the way](#travel) says what
opens the way to each map.

### Swinging

**Paw** swings the weapon in use, when there is nothing that [paw goes to
first](#controls). The swing goes towards the nearest enemy or fighting boss within 2.5
tiles and 45 degrees of the way the critter faces, or else straight ahead. It takes a
quarter of a second, in which the critter stands still, and hits every enemy and boss it
reaches once.

**Tapping an enemy** walks the critter straight up to it, and it then swings again and
again until the enemy is defeated. A direction, another tap, a wall on the way, a
conversation or a nap ends that. A tap on a boss only walks the critter there, as a tap on
the ground does: swing at it with paw.

| Weapon       | Damage | How it hits                                                                                                                     |
| ------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Stick        | 1      | With the swing, close by                                                                                                        |
| Sturdy Stick | 2      | With the swing, close by                                                                                                        |
| Sparkle Wand | 2      | With a sparkle that flies up to 6 tiles and stops at the first enemy, fighting boss or wall; the swing itself then hits nothing |

[The weapon in use](#the-weapon-in-use) says how to choose one. When a hit lands on an
enemy, everybody holds still for 0.05 seconds; as in v1, a hit on a boss does not do that.
Nobody is pushed back: v1 has rules for that, in `knockback.ts` here, but does not use
them either.

### The enemies

Every attack begins with a **wind-up**, in which the enemy stands still, shows
[what is coming](#how-an-enemy-shows-what-it-does) and hurts nobody. It lasts at least 0.6
seconds; the game refuses data with a shorter one. Only the attack after it hurts, so
touching an enemy that rests or winds up does nothing. Each hit takes one petal. After the
attack the enemy rests for a moment.

| Enemy            | Hit points | Notices the critter within | Wind-up | Attack                                                                                                               |
| ---------------- | ---------- | -------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------- |
| Sulky Slime      | 1          | 3 tiles                    | 0.6 s   | A hop of about a tile towards the critter                                                                            |
| Thistle Beast    | 2          | 4 tiles                    | 0.8 s   | Charges 4.5 tiles in a straight line, towards where the critter was when the wind-up began; a wall stops it          |
| Grumpy Mushroom  | 1          | 3.5 tiles                  | 0.9 s   | Never moves. Puffs four spores, up, down, left and right, that fly 3 tiles, also through walls. Only the spores hurt |
| Rolling Pinecone | 2          | 4 tiles                    | 0.6 s   | Rolls 4 tiles in a straight line like the beast, and is then dizzy for 1.2 seconds, the only time that it can be hit |
| Buzzy Bee        | 1          | 3.5 tiles                  | 0.6 s   | Flies 3 tiles towards where the critter was when the wind-up began, swaying from side to side                        |

These numbers are for the `explorer` preset. On `little-explorer` the enemies are slower,
none has more than 1 hit point, and those marked `explorer_only` on the map are not there.
The player picks the [preset](#the-age-preset) the first time a slot is played.

**A defeated enemy** smiles, runs off for a second and is gone, and it counts for a
[quest](#quests). It may drop a heart, half of the time, and a berry, one time in five or,
for the thistle beast, three in ten. Both lie where it stood until the critter picks them
up or leaves the map. The enemies are back when the critter enters the map again or wakes
from a nap.

### The bosses

At the end of four maps waits a boss. Each also has a room of its own for testing, which
[`?map=`](#settings-in-the-url) opens:

| Boss             | Where it lives  | Its test room          | What it gives                               |
| ---------------- | --------------- | ---------------------- | ------------------------------------------- |
| Grumbling Grub   | Glow Cave       | `?map=grubroom`        | A glow seed, the glow hat, the Sturdy Stick |
| Bristlecone      | Bramble thicket | `?map=bristleconeroom` | A glow seed, the splash boots               |
| Cranky Crab      | Shell grotto    | `?map=crabroom`        | A glow seed, a Big Petal, the Sparkle Wand  |
| Queen Grumblebee | Tree roots      | `?map=queenroom`       | A glow seed, a Big Petal                    |

The last column comes from `../assets/data/bosses.json`, which v1 uses too. Each boss also
gives its sticker.

**A boss goes through its stages over and over**, from the moment the critter comes within
6 tiles:

| Boss             | It moves                                                                                                  | It throws                                                                        | Then it can be hit |
| ---------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------ |
| Grumbling Grub   | Rolls in a straight line, towards where the critter was when the wind-up began                            | Three glow-blobs, one after another, each towards the critter                    | While it sulks     |
| Bristlecone      | Rolls in the same way                                                                                     | Three pinecones at once, in a fan back the way it came, as soon as the roll ends | While it is dizzy  |
| Cranky Crab      | Scuttles straight to the left or the right, to the side where the critter was when the wind-up began      | Three bubbles, like the blobs of the Grub                                        | While it is tired  |
| Queen Grumblebee | Flies towards where the critter was when the wind-up began, swaying up to a tile to each side of her line | Three honey-blobs, like the blobs of the Grub                                    | While she rests    |

- **A wind-up** of 1 second comes before each move and each throw, except that of the
  pinecones. The boss stands still, shows [what is coming](#how-a-boss-shows-what-it-does)
  and hurts nobody.
- **A move** lasts at most 1.5 seconds, and a wall ends it sooner. The boss rolls and
  scuttles at 5 tiles a second, and flies at 4.4. Its body hurts only while it moves.
- **What it throws** flies 2.8 tiles a second, slower than the critter walks, and also
  through walls: the pinecones for 1 second and everything else for 3. The boss itself
  hurts nobody meanwhile.
- **The pause** in which it can be hit lasts 3 seconds. At any other time a swing does
  nothing to it, and a sparkle stops at it.

These numbers are for the `explorer` preset. On `little-explorer` a boss moves and throws
slower, but its stars and the times of its stages are the same.

**Its stars.** A boss has 5 stars, which the [HUD](#the-hud) shows while it fights. A hit
in the pause takes one, whatever the weapon, and ends the pause at once. So a round costs
it at most one star. Every touch of its moving body or of what it throws takes one petal
from the critter.

**The place of the fight** is easy to see: a [glowing ring](#the-arena-of-a-boss) lies on
the floor around it, a light hangs over the boss on a dark map, and the
[camera](#the-camera-in-a-boss-fight) keeps the boss and the critter in one picture.

#### Feeding a boss

A boss without stars is **hungry**: it stands still, smiles and hurts nobody. Paw then
feeds it, when its feet are within 1.5 tiles of the critter's, whichever way the critter
faces. Of several, the nearest one is fed. This takes a berry from the
[backpack](#the-backpack) if there is one, and works without one too. Hearts and sparkles
fly up, and the boss is a **friend** from then on.

The first time, it gives its sticker and everything in the table above. The items count for
a [quest](#quests), and a new weapon is [in use at once](#the-weapon-in-use).

**A friend is not saved.** It stays a friend on every visit until the game is closed.
After that it fights again, but when it is fed again it gives nothing more, because its
sticker is saved.

### Petals and hearts

The critter starts with 3 petals, which the [HUD](#the-hud) shows. After a hit nothing
can hurt it again for a second, and it [flashes white](#animations-and-faces).

- **A heart**, from an enemy or a [pot](#pots), gives one petal back.
- **Petals grow back** by themselves, one every 20 seconds outside a fight. In a fight the
  count stands still: while an undefeated enemy that is awake is within 6 tiles, while the
  critter is in a [locked room](#rooms-that-lock), while a boss on the map still fights,
  however far away it is, and for 5 seconds after the critter lost a petal.
- **A Big Petal** gives room for one more petal, up to 5. The new petal starts empty. The
  Cranky Crab and the Queen Grumblebee [give one each](#the-bosses), and `?map=testroom`
  has one for testing.

The petals go along to the next map. They are not saved, so the game always opens with all
of them full.

### The nap

At zero petals the critter naps for 1.5 seconds, in which nothing can hurt it. It wakes
with all its petals at its **wake point**: the middle of the checkpoint that it touched
last since it entered the map, or else the place where it came in. Only the glow cave, the
bramble thicket, the shell grotto and the tree roots have a checkpoint, and a [big
sunflower](#props) shows where it is.

All enemies are then back at their places, except in [rooms](#rooms-that-lock) that were
cleared on this visit. The [pots](#pots) stand again and a [puzzle](#puzzle-pieces) that is
not solved yet starts over. A [boss](#the-bosses) that is not a friend is back at its place
too, with all its stars, also when it was hungry already. In [Peaceful
mode](#peaceful-mode) it is hungry instead. The same happens when the critter leaves the
map and comes back, and then the enemies of cleared rooms are back too. Nothing in the
backpack and nothing of a quest is lost, and what enemies dropped still lies there.

### Rooms that lock

The glow cave has two rooms whose doors shut behind the critter, and the bramble thicket and
the shell grotto have one each. This works as in v1:

- The doors shut as soon as the critter's feet are wholly inside the room and out of the
  doorway, while an enemy that started in the room is undefeated. They then stop the
  critter, the enemies and everything thrown.
- They open when the last of those enemies is defeated. The room is then **cleared**: it
  stays open and empty until the critter leaves the map, also after a [nap](#the-nap).
- A nap in a locked room opens it and brings its enemies back. It locks again when the
  critter comes back in.
- A room without enemies never locks, so neither does one whose enemies are all left out on
  Little Explorer.

A [quest](#quests) step of the type `clear` counts a cleared room, also one that does not
lock. No quest of the game has such a step.

A shut door shows as [planks between two stone posts](#puzzle-pieces-and-gates-on-the-map)
with a big padlock on top. When it opens it is gone, while v1 leaves an open archway there.

### Peaceful mode

With Peaceful on, a player who only wants to explore has nothing to fear. The switch is on
the [settings screen](#the-settings-screen) and works at once, and the choice also holds
for the next start of the game. It works as in v1:

- **Every enemy sleeps**, also on the maps that the critter enters later and after a
  [nap](#the-nap). It has a ["Zzz" above it](#how-an-enemy-shows-what-it-does), does not
  move and hurts nobody. A swing can still hit it, even a pinecone that is not dizzy.
- **A boss that fights turns [hungry](#feeding-a-boss)** where it stands, so one press of
  paw makes it a friend. On later maps it is hungry from the start.
- **No [room](#rooms-that-lock) locks.** One that is locked already stays so until its
  enemies are defeated or the critter naps.

What an enemy or a boss has in the air, such as the spores of a mushroom, is gone at once.

[The companion](#help-from-the-companion) neither nips nor cheers. In v1 it still cheers.

Turned off, the sleeping enemies wake up, and wind up before they attack. A hungry boss
stays hungry until the critter naps or comes back to the map.

### Help from the companion

[The companion](#the-companion) helps a little in every fight, as in v1:

- **It nips** the nearest enemy within 2.5 units of it, which takes one hit point. The
  first nip comes when an enemy has been that near for 3 seconds, and then one every 3
  seconds for as long as one is. The wait starts over when no enemy is near, after a
  [nap](#the-nap) and with another companion. A nip shows the pop of a hit, but nobody
  holds still for it, and an enemy that it defeats leaves nothing. That enemy still counts
  for a [quest](#quests). The companion never nips a boss.
- **It cheers** with a hop of a second and sparkles over its head when a
  [room](#rooms-that-lock) is cleared and when a boss becomes a friend. Elsewhere it cheers
  when an enemy within 5 units of the player's critter is defeated and no other enemy is
  left that near.

Nothing can hurt the companion. While the critter naps it does not nip, and in [Peaceful
mode](#peaceful-mode) it does neither. The numbers are constants at the top of
[`nip.ts`](src/rules/combat/nip.ts).

### What fights do not have yet

- **Sounds** (#143).
- **Friends in the save**, which v1 lacks too. A boss that is a friend [fights
  again](#feeding-a-boss) after the game was closed.

### The code for fights

| Where                                                                    | What it does                                                                                                                                                                      |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`src/app/fight.ts`](src/app/fight.ts)                                   | The fight on one map: its enemies and bosses, who hits whom, feeding a boss, the drops, the sparkles, the companion's help, the nap and the wake point                            |
| [`src/app/sessionFight.ts`](src/app/sessionFight.ts)                     | What lasts from map to map: the petals, the game time, the weapon in use, the defeats and cleared rooms that count for quests, and the bosses that are friends and what they give |
| [`src/app/actors.ts`](src/app/actors.ts)                                 | Lets the critter swing with paw and at a tapped enemy, feed a boss, pick up the drops, and wake up                                                                                |
| [`src/app/enemyModels.ts`](src/app/enemyModels.ts)                       | Makes and moves the 3D models of the enemies                                                                                                                                      |
| [`src/app/bossModels.ts`](src/app/bossModels.ts)                         | The same for the bosses                                                                                                                                                           |
| [`src/render/models/bossPictures.ts`](src/render/models/bossPictures.ts) | The sweat, the sleep and the flowers [around a boss](#how-a-boss-shows-what-it-does)                                                                                              |
| [`src/render/world/effects.ts`](src/render/world/effects.ts)             | Draws [the effects](#the-effects-of-a-fight)                                                                                                                                      |
| [`src/rules/entity/enemy.ts`](src/rules/entity/enemy.ts)                 | One enemy: where it is, its hit points, sleeping, and running off                                                                                                                 |
| [`src/rules/entity/boss.ts`](src/rules/entity/boss.ts)                   | One boss: where it is, its stars, being hungry and a friend. `BOSS_KINDS` is the list of all of them                                                                              |
| [`src/rules/world/rooms.ts`](src/rules/world/rooms.ts)                   | When the doors of a [room](#rooms-that-lock) shut and open, and when it is cleared                                                                                                |
| [`src/rules/world/arena.ts`](src/rules/world/arena.ts)                   | Where the camera looks [in a boss fight](#the-camera-in-a-boss-fight)                                                                                                             |
| [`src/rules/entity/player.ts`](src/rules/entity/player.ts)               | The swing of the critter, and where it can be hit                                                                                                                                 |
| [`src/rules/world/pointerWalk.ts`](src/rules/world/pointerWalk.ts)       | Follows a tapped enemy                                                                                                                                                            |
| [`src/rules/tick.ts`](src/rules/tick.ts)                                 | `GameClock`, the game time, which stands still while a fight does                                                                                                                 |

These are in [`src/rules/combat/`](src/rules/combat):

| File                                                               | What it holds                                                                              |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `enemies.ts`                                                       | Reads `enemies.json`, and gives the stats for an age preset                                |
| `behaviour.ts`                                                     | The phases of an attack, and `newBehaviour`: the behaviour that each name stands for       |
| `hop.ts`, `charge.ts`, `puff.ts`, `roll.ts`, `flywave.ts`          | The behaviours, in the order of the table of enemies above                                 |
| `grub.ts`, `bristlecone.ts`, `crankyCrab.ts`, `queenGrumblebee.ts` | The scripts of the bosses: their stages, with the times, speeds and distances              |
| `bossScript.ts`, `spit.ts`                                         | What a script says on every tick, and how what a boss throws flies                         |
| `boxes.ts`, `aim.ts`                                               | What a swing and a body cover, and where a swing goes                                      |
| `weapons.ts`, `sparkle.ts`                                         | The damage of each weapon, and the sparkle of the wand                                     |
| `nip.ts`                                                           | When the companion nips and whom, and the hop of its cheer                                 |
| `health.ts`, `regrowth.ts`                                         | The petals, and how they grow back                                                         |
| `drops.ts`                                                         | What enemies and pots leave                                                                |
| `effects.ts`, `look.ts`                                            | Where the particles of each effect are, and how the look of an enemy and of a boss changes |
| `bosses.ts`                                                        | Reads `bosses.json`: what each boss gives                                                  |
| `knockback.ts`                                                     | v1's rules for pushing somebody back, not used                                             |

To change an enemy's numbers or what it drops, edit `../assets/data/enemies.json`, which
v1 uses too. How it moves is code: the `behaviour` in the file is one of the names in
`BEHAVIOURS` in `enemies.ts`, and `newBehaviour` makes the behaviour for that name.
[`docs/CONTENT.md`](../docs/CONTENT.md#an-enemy) says how to add an enemy.

What a boss gives is in `../assets/data/bosses.json`. Everything else about it is code:
the numbers are constants at the top of its script. To add a boss, see [What still needs
code](../docs/CONTENT.md#what-still-needs-code).

[`fight.test.ts`](src/app/fight.test.ts) checks the rules of a fight with the real
enemies and with a boss, and each script has a test of its own beside it.
[`fightPlay.test.ts`](src/app/fightPlay.test.ts) checks what a fight does to the
[session](src/rules/session/session.ts): its quests, its Big Petals, and what each boss
gives.

## The backpack

The backpack is a [screen](#screens) with two tabs: one for everything the player holds,
and one for [the Sticker Book](#the-sticker-book).

**It opens** with the backpack button on the [HUD](#the-hud), Esc or Tab, or Start or Y on
a gamepad. It always opens on the things the player holds. It does not open over a
conversation, a celebration or a [mini-game](#befriending).

**It closes** with its close button, Esc, or a tap outside the panel. Tab does not close
it, but moves between the buttons as on any web page. A gamepad can open the backpack, but
can neither close it nor choose anything in it.

**The tiles** show the items first, hats among them, in the order of `items.json`, and
then the weapons. Each has a picture, a name in the player's language and, for more than
one of an item, a count such as ×3. An item without an icon, such as the plank, shows as a
star. With no items there is a text that says so, above the weapons.

What a tap on a tile does:

| Tile       | A tap                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------- |
| Hat        | The critter puts it on, and takes off the one it wore. A tap on the worn hat takes it off   |
| Weapon     | The critter uses it from now on                                                             |
| Other item | Nothing. A snack is not eaten, and the lantern, the boots and the like only have to be held |

The worn hat and the weapon in use look pressed and say "På dig" and "Används", in English
"Wearing" and "Using". Both are [saved](#saves).

Only the [fight pauses](#while-a-screen-is-open) behind the backpack. A walk that began
before it opened goes on, and what the critter picks up on the way shows among the tiles.
When the walk ends at a villager, no conversation starts, and at a wild critter no
mini-game opens.

### The weapon in use

The player always owns the Stick. The others are the Sturdy Stick and the Sparkle Wand. A
newly won weapon is in use at once, also when another one was chosen before. After that
the player can choose any weapon they own. [Swinging](#swinging) says what each one does.

**This replaces a rule of v1 on purpose.** There the newest weapon is always in use, so
there is no way to choose ([`docs/PLAN.md`](../docs/PLAN.md), §2.7).

The critter holds nothing in its paw, so the choice shows only in the backpack and in what a
swing does. The Grumbling Grub gives the Sturdy Stick and the Cranky Crab the Sparkle Wand,
the first time each is [fed](#feeding-a-boss). A [save from v1](#saves-from-v1) can bring
them too.

### What the backpack does not have yet

- **v1's pages for quests and hats.** They are left out by choice. The
  [tracker](#the-quest-tracker) shows the next step of each quest under way, and the hats
  are among the tiles. Finished quests are not listed anywhere.
- **The stickers of quests and bosses.** As in v1, they do not show in the
  [Sticker Book](#the-sticker-book), which has only those of the critters. The player finds
  them in the [sticker picker](#the-sticker-picker), at a wall of the house.

### The code for the backpack

| Where                                                                    | What it does                                                                       |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| [`src/rules/inventory/inventory.ts`](src/rules/inventory/inventory.ts)   | What the player carries: items, stickers, companion, weapons and the worn hat      |
| [`src/rules/session/sessionState.ts`](src/rules/session/sessionState.ts) | Turns that, with the rest of the session, into a value to [save](#saves), and back |
| [`src/rules/combat/weapons.ts`](src/rules/combat/weapons.ts)             | The weapons, oldest first, which one is in use, and what each does                 |
| [`src/rules/ui/backpack.ts`](src/rules/ui/backpack.ts)                   | Works out the tiles                                                                |
| [`src/ui/backpackView.ts`](src/ui/backpackView.ts)                       | Draws the screen and its tabs in HTML, and takes the taps and Esc                  |
| [`src/app/backpack.ts`](src/app/backpack.ts)                             | Opens and closes the backpack, and passes a tap on to the session                  |

`main.ts` connects them, and puts the worn hat on the critter. Only the
[session](src/rules/session/session.ts) changes the inventory, with `wearHat`,
`takeOffHat` and `equip` for the backpack, so every change can be saved. `main.ts` also
passes the Sticker Book to `createBackpackView` as `stickers`; without that option the
backpack has no tabs.

## Wild critters and the Sticker Book

Wild critters hop about on some of the maps. The player befriends one with the snack it
likes, finds it in the Sticker Book from then on, and can have it follow their own critter.
A critter of a species that is befriended already plays Follow the Bounce instead.

### Where critters appear

Critters live in the **spawn zones** of a map. The [Maps](../README.md#maps) section of the
root README says how to make one. A zone has a habitat, and the species of that habitat in
`../assets/critters.json` appear in it:

| Habitat | Maps               | Species                                     |
| ------- | ------------------ | ------------------------------------------- |
| Pond    | Village, meadow    | Firefly, frog, dragonfly                    |
| Meadow  | Meadow (two zones) | Snail, bird, squirrel\*, butterfly, ladybug |
| Woods   | Woods              | Caterpillar, fawn\*, raccoon                |
| Beach   | Pebble beach       | Turtle, seal\*                              |
| Cave    | Glow cave          | Bat, mole                                   |

\* Rare; the others are common or uncommon. A rare critter sparkles.

**The player can walk to all of these maps**, though something may have to
[open first](#travel). [`?map=`](#settings-in-the-url) with `meadow`, `woods`,
`pebble_beach` or `glow_cave` is only a shortcut.

**How many.** Each zone holds three critters at a time, because no map sets its `max`. They
are drawn at random, a common one twice as often as an uncommon one, and an uncommon one
three times as often as a rare one.

**When.** The zones fill as soon as the game runs on a map, and anew on every arrival;
nothing about them is [saved](#saves). The place of a critter that hopped off fills again
after 60 seconds of play, unless the zone sets another `respawn_s`.

**Conditions.** A species can ask for a time of day, a quest flag, a companion or a day on
which it is the daily visitor. The rules know all four, but the game only tells them
[the time of day](#day-and-night), and the only species with a condition is the firefly,
which appears at night. A critter whose condition no longer holds disappears at once.

A critter rests, hops a little and rests again, and never leaves its zone. When the
player's critter comes within 2 tiles, it stops and turns to it.

### Befriending

The player **meets** a wild critter in one of two ways:

- with paw, when the wild critter is within reach in front of the player's critter and
  nearer than every villager and item there
- with a tap on it. The player's critter walks up to it, also when it hops on in the
  meantime. If it is gone by then, nothing happens.

A mini-game then opens: [Snack Time](#snack-time) for a species that is not befriended yet,
and [Follow the Bounce](#follow-the-bounce) for one that is. Neither opens over another
screen, such as the backpack. The rules and the times of both are v1's, but only the
[fight pauses](#while-a-screen-is-open) behind them, where v1 pauses the whole world.

Both are played with a tap, or with a direction and paw: left and right move a highlight
one step at a time, starting in the middle, and paw picks what is highlighted. Holding a
direction moves it only once. A tap beside the snacks or the flowers does nothing.

**Both are silent until #143.** The rules already tell which sound plays when, by v1's
names, to the `sounds` that `createBefriender` can take. `main.ts` passes none yet.

#### Snack Time

The screen shows the critter's name, a dot for each of the three tries, and three snacks.
One of them is the snack that the species likes. The player does not have to hold any of
them, and giving one takes nothing from the [backpack](#the-backpack).

- **The right snack** befriends the critter at once: its sticker is in the [Sticker
  Book](#the-sticker-book), and it counts for a [quest](#quests) whose current step is to
  befriend that species. Hearts rise from the snack for 1.5 seconds. Then the screen closes,
  and a heart shows over the critter for a second.
- **A wrong snack** uses up a dot and wobbles for 0.8 seconds. The player can do nothing
  meanwhile, and then picks again from all three.
- **The third wrong snack** wobbles for 1.5 seconds. Then the screen closes, and the critter
  hops off: it is gone from the map.

There is no way to leave Snack Time: it has no close button, and Esc does nothing.

#### Follow the Bounce

The screen shows the critter's name and three flowers: red, yellow and blue.

1. After half a second the flowers bounce one at a time, in an order of three steps that is
   drawn at random for each round. The same flower can come more than once. Each bounce
   takes 0.6 seconds, with 0.25 seconds between two, so it is the player's turn after 2.8
   seconds. Taps, directions and paw do nothing until then.
2. The player presses the flowers in the same order, with no time limit. A flower that is
   pressed right bounces for 0.4 seconds, and the next one can be pressed meanwhile.

- **The third right flower in a row** wins, and befriends the critter again at once. That
  gives no second sticker, but it counts for a quest just as the right snack does. Hearts
  rise for 1.5 seconds. Then the screen closes, and a heart shows over the critter for a
  second.
- **A wrong flower** costs nothing. It sways for 0.8 seconds, and then the same order is
  shown again from the beginning, as many times as it takes.
- **Esc, Tab, or Start or Y on a gamepad** leaves at any time before the win. That changes
  nothing: the critter stays on the map, and the backpack does not open. As in v1, there is
  no way to leave with a finger or the mouse.

### The companion

One befriended critter can follow the player's critter. The player chooses it in the
[Sticker Book](#the-sticker-book), and another choice takes its place. It walks about a
step behind, exactly where the player's critter walked, so it needs no walls of its own.
It starts at that critter's feet when it is chosen, on every new map and after a
[nap](#the-nap). The choice is [saved](#saves), and one from [v1](#saves-from-v1) is kept.

Villagers can have lines for a companion, as Pip Mouse has for the
[firefly](#playing-scared-little-mouse). It also [helps in a
fight](#help-from-the-companion). A firefly lights up a [dark map](#dark-maps) around it.

**Paw pets it** when the critter faces it: three hearts rise from over its head. That comes
last in [what paw does](#controls), just before a swing, and also works in [Peaceful
mode](#peaceful-mode). A tap does nothing with the companion, and petting makes no sound
yet (#143).

### The Sticker Book

The Sticker Book is the second tab of the [backpack](#the-backpack), "Klistermärken" or
"Stickers". It opens in no other way.

**The first page** has a sticker for every species, in the order of `critters.json`, and
counts the befriended ones, such as 2/15. A species that is not befriended is a black
silhouette. The companion has a heart in the corner.

**A tap on a sticker** opens its page, and the arrow at the top leads back:

- A befriended critter has its name, its habitat, the snack it likes, a fun fact and a
  button: "Följ med" ("Follow me") makes it the companion, and "Stanna hemma" ("Stay home")
  sends it home.
- A silhouette gives a hint: "?" for a name, the habitat and a picture of the snack.

The stickers of quests and bosses neither show nor count here; the
[sticker picker](#the-sticker-picker) has them. Nothing is read aloud yet (#143).

### The code for wild critters

| Where                                                              | What it does                                                                                 |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| [`src/rules/critter/`](src/rules/critter)                          | The species, their conditions, the spawner that fills the zones, and the rules of Snack Time |
| [`src/rules/minigame/`](src/rules/minigame)                        | A round of each mini-game, with its times, and the rules of Follow the Bounce                |
| [`src/rules/entity/wild.ts`](src/rules/entity/wild.ts)             | How a wild critter rests, hops and notices the player                                        |
| [`src/rules/entity/follower.ts`](src/rules/entity/follower.ts)     | How the companion follows                                                                    |
| [`src/rules/ui/stickerBook.ts`](src/rules/ui/stickerBook.ts)       | What the Sticker Book shows, and what a silhouette hides                                     |
| [`src/app/speciesList.ts`](src/app/speciesList.ts)                 | Loads `critters.json`                                                                        |
| [`src/app/wildlife.ts`](src/app/wildlife.ts)                       | The wild critters of one map: puts them in their zones, moves them, cheers and removes them  |
| [`src/app/actors.ts`](src/app/actors.ts)                           | Tells which critter paw or a tap meets                                                       |
| [`src/app/befriend.ts`](src/app/befriend.ts)                       | The befriender: opens the right mini-game, runs it once per tick, and applies how it ends    |
| [`src/app/companion.ts`](src/app/companion.ts)                     | The companion on one map                                                                     |
| [`src/app/stickerBook.ts`](src/app/stickerBook.ts)                 | Opens the Sticker Book, and passes the choice of a companion on to the session               |
| [`src/ui/snackView.ts`](src/ui/snackView.ts)                       | Draws Snack Time in HTML, and takes the taps                                                 |
| [`src/ui/bounceView.ts`](src/ui/bounceView.ts)                     | Draws Follow the Bounce in HTML, and takes the taps                                          |
| [`src/ui/stickerBookView.ts`](src/ui/stickerBookView.ts)           | Draws the Sticker Book in HTML                                                               |
| [`src/ui/habitatIcons.ts`](src/ui/habitatIcons.ts)                 | Draws the habitats' icons                                                                    |
| [`src/render/world/wildModels.ts`](src/render/world/wildModels.ts) | Shows the models of the critters and the companion, with the heart and the sparkle           |

`main.ts` connects them. The two views only show how a round stands and tell what was
tapped, and [`ui.css`](src/ui/ui.css) animates them. The lengths of the animations there
repeat the times in `src/rules/minigame/`, so change both together.

The [session](src/rules/session/session.ts) keeps who is befriended and who follows, with
`befriend`, `setCompanion` and `clearCompanion`. The Sticker Book does not know what opens
it, so another screen could show it too.

[`befriendPlay.test.ts`](src/app/befriendPlay.test.ts) plays from the bed to a firefly that
follows the player's critter, with the real map and data files.

## Day and night

It is day when the page opens. **The bed** in the house changes that: with paw at the bed,
the critter sleeps, day turns into night, and night into day. Paw only reaches the bed when
there is nothing in front of the critter that it [goes to first](#controls). To try it, open
`?map=house`. A tap on the bed only walks the critter there.

The room then turns dark or light softly: the light, the fog and the sky move from one look
to the other in 0.4 seconds of game time. Everything else that goes by the time of day
changes at once, without waiting for the fade.

One time of day holds for the whole game. These go by it:

- the [wild critters](#where-critters-appear): the firefly only appears at night
- the [lines of the villagers](#talking) that ask for a time of day
- a quest step that asks for a talk at a certain time, as in [Scared Little
  Mouse](#playing-scared-little-mouse)
- the light of the map.

**It is not saved.** It stays the same from map to map, but it is day again each time the
page is opened.

**The night's look** is the day's look of the map with weaker, bluer light and a dark blue
fog and sky. Flat ground keeps a third to a half of its light, so that a child still sees
the way. Only maps with `dark` set, such as the glow cave, look the same day and night, as
in v1. A firefly companion gives light only on those [dark maps](#dark-maps), as in v1 too.
No lantern shines on a map at night, in v1 either.

| Where                                                          | What it does                                                                                            |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [`src/app/dayNight.ts`](src/app/dayNight.ts)                   | Holds the time of day: `now()` gives it, and `sleep()` changes it                                       |
| [`src/app/actors.ts`](src/app/actors.ts)                       | Calls `onSleep` when paw reaches a bed, which is any prop of the kind `bed`                             |
| [`src/render/world/biomes.ts`](src/render/world/biomes.ts)     | `nightLook` turns the look of a biome into that of the night, and `fadeLook` gives the looks in between |
| [`src/render/world/mapScene.ts`](src/render/world/mapScene.ts) | `setTimeOfDay` shows the map by day or by night at once, `fadeToTimeOfDay` softly                       |

`main.ts` makes one `dayNight` and passes its `now` to the session, the talker and the
wildlife of every map. Give the same `now` to whatever else depends on the time of day. On
every arrival, `main.ts` also calls `setTimeOfDay` on the [stage](src/app/stage.ts), and on
a sleep `fadeToTimeOfDay`, which `updateFade` moves on in every frame.

## The UI layer

The buttons, pictures and text over the 3D world are HTML and CSS, in one element
on top of the canvas: the overlay. It has a layer for the HUD and, above that, a
layer for screens, such as the box in which a villager [talks](#talking). Under both lies
the flat colour that covers the picture during [travel](#travel). A touch beside the HUD's
buttons goes through to the canvas.

| Where                                                        | What it does                                                                              |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| [`src/ui/overlay.ts`](src/ui/overlay.ts)                     | Makes the overlay with its two layers                                                     |
| [`src/ui/theme.ts`](src/ui/theme.ts)                         | Sets the CSS variables for the colours and pictures, and loads the font                   |
| [`src/ui/ui.css`](src/ui/ui.css)                             | The stylesheet of the whole overlay                                                       |
| [`src/ui/hud.ts`](src/ui/hud.ts)                             | Makes the HUD                                                                             |
| [`src/rules/ui/hudLayout.ts`](src/rules/ui/hudLayout.ts)     | Works out where each part of the HUD goes                                                 |
| [`src/ui/screens.ts`](src/ui/screens.ts)                     | Shows and hides screens                                                                   |
| [`src/ui/fadeView.ts`](src/ui/fadeView.ts)                   | Makes the cover for the fade between maps                                                 |
| [`src/ui/titleView.ts`](src/ui/titleView.ts)                 | Makes the [title](#the-titles-view)                                                       |
| [`src/ui/settingsView.ts`](src/ui/settingsView.ts)           | Makes the [settings screen](#the-settings-screen)                                         |
| [`src/ui/presetPickerView.ts`](src/ui/presetPickerView.ts)   | Makes the picker of the [age preset](#the-age-preset)                                     |
| [`src/ui/stickerPickerView.ts`](src/ui/stickerPickerView.ts) | Makes the [sticker picker](#the-sticker-picker)                                           |
| [`src/ui/habitatIcons.ts`](src/ui/habitatIcons.ts)           | Draws the icon of each habitat, for the [Sticker Book](#the-sticker-book)                 |
| [`src/ui/parts.ts`](src/ui/parts.ts)                         | Makes buttons, and finds the pictures of icons and portraits, for the HUD and the screens |

`main.ts` connects them. The joystick and the debug overlay are not in the
overlay; they are elements of their own on the page.

A test that needs the DOM starts with the line
`// @vitest-environment happy-dom`, as `hud.test.ts` does. happy-dom does no
layout, so how the UI looks has to be [checked by hand](#still-to-check-by-hand).

### The HUD

The HUD shows the petals (the player's health) top left, the backpack button top right with
the gear to the [settings](#the-settings-screen) under it, and the paw button bottom right.
During a [boss fight](#the-bosses) the stars of the boss are at the top, in the middle.
Under the petals is the [quest tracker](#the-quest-tracker), the element with
`data-slot="quest-tracker"`. The [speech bubble](#talking) and the [guide
arrow](#the-guide-arrow) are in the HUD too, under the other parts, and a tap on either
goes through to the canvas.

`main.ts` keeps the HUD up to date:

- **The petals** are those of the [fight](#petals-and-hearts): how many the critter has
  now, and how many it can have. They go to `hud.update()`, whenever either has changed.
- **The stars** go to `hud.update()` too: how many the boss has left, and of how many. They
  show from the moment the critter enters a map with a boss that still fights, and are gone
  once it is hungry or a friend. A screen reader hears "Boss stars: 3 of 5".
- **The tracker** gets its rows from `hud.showQuests()`, whenever they have changed.
- **The bubble and the arrow** are placed on every frame, with `hud.showBubble()` and
  `hud.showArrow()`.

`hudLayout` gives each part but the bubble and the arrow a rectangle, in CSS pixels, for
the size of the overlay. That of the tracker is its first row; `trackerRowBoxes` puts the
others below it, as big as the first. The parts keep the same size on every screen, except
that the tracker gets narrower where it would reach the backpack button and the gear.
Where the stars do not fit beside the petals, as on a phone in portrait, they go under
them, and the tracker goes under the stars. The tests hold the layout to phone and tablet
sizes in portrait and landscape, with up to 5 petals and 5 stars: 320 by 568, 568 by 320,
768 by 1024 and 1024 by 768.

**Everything to tap is at least 64 by 64 CSS pixels.** For a part of the HUD, use
`MIN_TOUCH_TARGET` in `hudLayout.ts`, and add the part to the check in
`hudLayout.test.ts`. The `.button` class sees to it for a button elsewhere.
`backpackStyle.test.ts` checks the sizes in `ui.css` for the [backpack](#the-backpack),
whose tiles are at least 96 by 96, and `snackView.test.ts` and `bounceView.test.ts` do so
for the snacks and the flowers of the [mini-games](#befriending). Nothing checks other
elements, such as those of the Sticker Book, so give those the size yourself.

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

`show` moves the focus to the element, and `hide` gives it back to what had it before. The
screens so far are the [title](#the-title) and the progress bar before it, the [start
button](#the-start-button), the box in which a villager [talks](#talking), the
[celebration](#the-celebration) of a finished quest, the [backpack](#the-backpack), the
two [mini-games](#befriending) with a wild critter, the [settings](#the-settings-screen),
the picker of the [age preset](#the-age-preset), the [sticker picker](#the-sticker-picker),
and the message for a browser [without WebGL](#the-title). The [Sticker
Book](#the-sticker-book) is no screen of its own, but a page of the backpack.

A screen can open while a finger is down: after paw or a tap on the map, or by itself when
something has loaded. The click that ends that tap would press what has come up under the
finger. The title, the picker of the age preset and the sticker picker call
`ignoreStrayClicks` in [`parts.ts`](src/ui/parts.ts), so that a tap counts only when it
begins and ends on the same part of the screen. The box in which a villager talks and Snack
Time have a check of their own.

#### While a screen is open

This is about the screens of a running game. While the title or the start button shows, no
game runs yet.

- **The world gets no commands**: no direction, no tap, no paw and no backpack,
  from any device. `main.ts` still reads the input on every tick and passes it
  through `worldCommands`, so a press is dropped and does not wait for the screen
  to close. The debug overlay does not count it either.
- **The screens layer takes every touch** over the overlay, so none reaches the
  HUD or the canvas.
- **The browser keeps the keys**, so Tab, Space and Enter work in the screen. The game
  does not close a screen on Esc; a screen has to listen for that itself, as the backpack,
  the settings and the sticker picker do with `closeOnEscape`. A walking key first pressed
  while the screen is open has to be pressed again after it closes. A
  [conversation](#talking), a celebration and the [mini-games](#befriending) are the
  exceptions: the game keeps its keys there, because paw works in all of them and the
  arrows pick an answer, a snack or a flower. `worldHasInput` in `main.ts` decides this.
- **Only the fight pauses.** The enemies and the bosses stand still and nothing can hurt
  the critter. The villagers and the wild critters go on, and so does a critter on its way
  to a spot that was tapped before the screen opened. The picker of the [age
  preset](#the-age-preset) is the exception: until the player picks, the game loop reads the
  input and does nothing else.

The world gets no commands while the critter is [leaving a map](#travel) either. The walk
stops then too, and the fight pauses.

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

The game does not run from the moment the page loads: choosing a game on the
[title](#the-title), or the press on the [start button](#the-start-button), starts it. The
drifting picture behind the title has a loop of its own, which stops then. From then on it
pauses while its page is hidden or does not have the focus. No frames are asked for, so no
rules run and nothing is drawn, except that a page that is still visible is redrawn when
it is resized. The game resumes once the page is visible and focused again, and does not
catch up on the time in between.

[`src/app/pause.ts`](src/app/pause.ts) does this for a list of targets. `main.ts` calls
it when a game starts, and that also starts the targets for the first time. The game
loop is the only one so far, because the game plays no sound yet. When it does,
pass `audioPauseTarget(context)` as another target in `src/app/main.ts` to pause
the sound too.

## Saves

The game saves to the browser's `localStorage`, and continues from there when you open
it again. A save holds:

- the map, and where the critter stands on it
- the critter (name, species and coat). You play as the saved species in its saved coat,
  and as the fox when the slot has no critter or one without a model.
- the [age preset](#the-age-preset), once the player has picked one. Without one the
  [enemies](#the-enemies) are those of Explorer.
- [the session](#what-a-save-holds): the quests, what the player holds, and what changed
  in the world.

It does not hold the [time of day](#day-and-night) or the wild critters on the map, and
nothing of a [fight](#fights): the game opens with every petal full and every enemy in its
place, and what enemies dropped is gone. A boss that was a friend [fights
again](#feeding-a-boss), but its sticker and what it gave are saved.

**When.** The game saves at every [save point](#save-points), and when its page is hidden,
which includes closing the tab, reloading and switching to another tab. Before a game is
chosen it saves nothing of a game. Choosing one on the [title](#the-title) writes which
slot was played last and, for a new game, the new critter.

**Which slot.** There are three slots, as in v1, and the player chooses one on the
[title](#the-title). The slot that was played last is `lastSlot` in the device settings,
which can come [from v1](#saves-from-v1) at first. Continue on the title goes by it, and so
does [`?title=0`](#the-start-button), which plays slot 1 when nothing was played yet.

**Where it starts.** The game opens the saved map at the saved position, or the village
when the slot has no position yet. If the critter cannot stand on the saved position, for
example because the map has changed, it starts at the map's default spawn.
[`?map=`](#settings-in-the-url) wins over the saved map and position, but keeps the rest
of the save. It is also the way out when the saved map no longer exists, which shows an
error message instead of the game.

**Keys.** v2 only writes keys that start with `critterkingdom.v2.save.`, never v1's
`critterkingdom.save.`, so you can play both without one overwriting the other:

| Key                                                              | What it holds                                                           |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `critterkingdom.v2.save.slot1` to `critterkingdom.v2.save.slot3` | The save in that slot, as JSON                                          |
| `critterkingdom.v2.save.slot1-broken` to `…slot3-broken`         | A copy of a save that the game [could not use](#when-saving-goes-wrong) |
| `critterkingdom.v2.save.settings`                                | The device settings: the language and `lastSlot`                        |
| `critterkingdom.v2.save.preferences`                             | The [preferences](#preferences), as JSON                                |

### Save points

A save point is a moment in play after which the game saves by itself:

- the critter arrives on another map; the map that the game opens on does not count
- a quest starts, moves on or ends. Each item that a quest counts moves it on
- the player puts on or takes off a hat, or chooses a weapon, in the
  [backpack](#the-backpack)
- the player [befriends](#befriending) a new species of critter, or feeds a
  [boss](#feeding-a-boss) for the first time
- the player has another [companion](#the-companion) follow the critter, or sends it home
- the player hangs another sticker on a wall slot, or takes one down
- the critter cuts a bramble.

Picking up an item or solving a puzzle is not a save point when it moves no quest on, and
opening a key door never is. The next save has them too.

The session has more save points that nothing in the game uses yet: a new weapon or an item
that is given by itself, not by a boss.

In the code, `session.onSavePoint()` calls `saving.markDirty()`, and so does an arrival.
`saving.flush()` runs at the end of every [tick](#ticks-and-frames) and writes the game if
there was a save point, so several in one tick become one write. For a new kind of save
point, either have the session reach it or call `markDirty()`.

### What a save holds

The session is saved in the same JSON shape as in v1, under `progress.session`:

| Key         | What it holds                                                                                         |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| `quests`    | Every quest that was started, with its step and count                                                 |
| `inventory` | The items and stickers the player has, the weapons and the one chosen, the companion and the worn hat |
| `picked`    | The items picked up from the maps, which do not come back                                             |
| `solved`    | The puzzles that are solved                                                                           |
| `opened`    | The key doors that are open                                                                           |
| `cut`       | The brambles that are cut                                                                             |
| `decor`     | The stickers on the walls                                                                             |

v2 adds one key that v1 does not have: `inventory.weapon`, the weapon the player chose,
which is left out while none is chosen. All the rest is read from a [v1
save](#saves-from-v1) too. Lists that are missing or `null` read as empty. A quest that no
longer has a file is dropped.

`session.snapshot()` gives this value, and `restoreSession()` makes a session that plays on
from it. Without a saved session `main.ts` calls `createSession()`.

### Starting over

Pick an empty slot on the [title](#the-title) to begin a new game. The other slots keep
theirs. To try something out without touching your saves, open the game in a private
window: it does not see them, and forgets its own when it closes.

The game has no button to empty a slot. To do that by hand:

1. Open the game and stay on the title. Once a game runs, it would save again when you
   leave the page.
2. In the browser's developer tools, delete the key of [the slot](#saves), such as
   `critterkingdom.v2.save.slot1`.
3. Reload the page.

If v1 has a save in the same slot, the slot then [has that one](#saves-from-v1) instead of
being empty.

### When saving goes wrong

None of these stops the game or shows the player a message, except that the
[title](#the-title) says so on a slot that it cannot open. The console logs why, but not
for such a slot.

- **The save is damaged, is from a newer version of the game, or the browser fails to read
  it.** The title shows the slot as one that cannot be opened, and leaves it alone. The
  other slots work.
- **The session does not fit the game's data**, for example because it holds an item that
  is not in `items.json`, a quest on a step that the quest does not have, or a worn hat
  that the player does not hold. The title does not check this, so the slot can be chosen.
  The game then copies the save unchanged to the slot's `-broken` key, and starts a new
  game in the slot with the same critter. If the copy cannot be written, the new game is
  not saved, so the save stays where it is. That is why `main.ts` loads the quests and the
  items before it opens the slot.
- **With [`?title=0`](#the-start-button)** nothing stops an unreadable slot from being
  opened. A damaged save is then treated like a session that does not fit, except that the
  new game has no critter and plays the fox. For a save from a newer version, or one that
  the browser fails to read, a new game starts that is not saved, and the slot is left
  alone.
- **The storage is blocked**, as in some private windows. The game keeps its saves in
  memory, so they are gone when the page closes, and it does not look for saves from
  v1.
- **The storage is full.** The last save that was written stays. The game tries again
  on every tick until a write succeeds, and logs the problem once until then.

Browsers may delete a site's data when the device runs low on space. After the first
save that succeeds on a page, the game asks the browser not to, with
`navigator.storage.persist()`, unless it already has that promise. Firefox shows the
player a question for this, so the game does not ask before there is something to
keep. The game works the same when the answer is no, or when the browser cannot be
asked, as on a page without https.

### Saves from v1

**Decision: v2 loads v1's saves.** The maps, quests and items have the same ids in
both, so a child can go on in v2 where they were in v1, with the same quests and items.

- When v2 has nothing under a key, it reads v1's key for the same slot, or for the
  device settings and the [preferences](#preferences). As soon as v2 has something
  there, v2's own is the one it reads, even when it is damaged. What is played in v1 after
  that does not reach v2.
- v2 never writes to v1's keys, and a `-broken` copy of a v1 save goes to v2's key
  too. So v1 goes on from its own save, and does not see what was played in v2.
- v1's save formats are versions 1 and 2, and v2 writes version 3. The only change
  from 2 to 3 is that the position is in [tiles](#maps) instead of v1's world pixels,
  of which a tile has 16.
- v2 ignores a v1 save in a format above version 2, and v1 device settings above
  version 1, as if there were none. v1's version 3 would not mean the same as v2's.

This only works when both games are served from the same origin: the same scheme, host
and port. Even then, a v2 that is [installed on an iPad](#installing-and-offline-play)
probably does not find v1's saves. During development the origins differ, because
`make serve` and `npm run dev` use different ports. To try a v1 save there:

1. Close the game in v2 and open `/loader-test.html` from the same address instead. A game
   that runs would save to its own key when you leave it, and v2 would read that.
2. In the browser's developer tools, copy the value of `critterkingdom.save.slot1` from
   v1's page to the same key on this page, and delete `critterkingdom.v2.save.slot1` if
   it is there.
3. Open the game and pick the first slot on the title.

### Where the save code is

| Where                                                                    | What it does                                                                  |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| [`src/rules/save/save.ts`](src/rules/save/save.ts)                       | The save format: `encode` and `decode`                                        |
| [`src/rules/save/migrate.ts`](src/rules/save/migrate.ts)                 | The step from each older version to the next; a new version needs a step here |
| [`src/rules/save/playthrough.ts`](src/rules/save/playthrough.ts)         | Loads and checks a slot, and decides whether the game may save to it          |
| [`src/rules/save/autosave.ts`](src/rules/save/autosave.ts)               | `markDirty()` and `flush()`                                                   |
| [`src/rules/save/v1Fallback.ts`](src/rules/save/v1Fallback.ts)           | Reads v1's save where v2 has none                                             |
| [`src/rules/session/sessionState.ts`](src/rules/session/sessionState.ts) | Turns the session into the value a save holds, and reads it back              |
| [`src/app/save/localStorageStore.ts`](src/app/save/localStorageStore.ts) | Keeps the saves in `localStorage`, or in memory when that is blocked          |
| [`src/app/save/persist.ts`](src/app/save/persist.ts)                     | Asks the browser to keep the saves                                            |
| [`src/app/save/saving.ts`](src/app/save/saving.ts)                       | Opens the slot and saves to it; `main.ts` calls it                            |

## Installing and offline play

A production build can be installed as an app and played without a network. That needs a
page with https, or `localhost`. Over plain http on the local network the game plays as
usual, but nothing is stored, and `npm run dev` has none of this.

**The app.** A web app manifest lets the browser put v2 on the home screen. The app is
called "Critter Kingdom 3D", and "Critters 3D" under its icon, because it has the same icon
as v1. It opens without the browser's bars.

**What is cached.** As soon as the first map is loaded, which is after a game is chosen on
the [title](#the-title), the page registers v2's
service worker, `sw.js`. On the first visit the worker downloads every file of the build,
with all maps, pictures and sounds and not only those of the open map. Once all of them are
stored, the game starts and plays without a network, also with
[settings in the URL](#settings-in-the-url). If the download breaks off, the game is not
stored, and the worker tries again the next time the game is opened online. In a browser
[without WebGL](#the-title) nothing is stored.

From then on the worker answers from its copies, also when there is a network.

**How an update arrives.** A new build shows on the start after every page of v2 was
closed, so on the second start after a deploy:

1. The first start still shows the stored build. Meanwhile the browser finds the new
   worker, which downloads the whole new build into a cache of its own. The open game keeps
   the build it started with, so it can still load the maps it has not shown yet.
2. The new worker waits until every tab with v2 and the installed app are closed. Reloading
   the page is not enough. Then it takes over and deletes the older build.
3. The next start shows the new build.

If the game is closed before the new build is stored, the old one stays, and the download is
tried again at the next start with a network.

**Beside v1.** The two games are on the same origin, but keep their caches and their saves
apart:

|                     | v1                                                                      | v2                                                                            |
| ------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Name of the app     | Critter Kingdom                                                         | Critter Kingdom 3D                                                            |
| Name under the icon | Critters                                                                | Critters 3D                                                                   |
| Service worker      | `sw.js` in the root of the site, which ignores `v2/`                    | `v2/sw.js`, which only covers `v2/`                                           |
| Cache               | `critter-kingdom-v2`: the second version of v1's cache, not of the game | `critterkingdom.v2.cache.<version>`, where the version is a hash of the build |
| Save keys           | `critterkingdom.save.*`                                                 | `critterkingdom.v2.save.*`                                                    |

Each worker deletes only caches that start with its own prefix. v1's prefix is
`critter-kingdom-`, so no cache of v2 may ever start with that. v2 only reads v1's save, and
only [when it has none itself](#saves-from-v1).

**On an iPad**, an app on the home screen has storage of its own, which
[WebKit keeps apart from Safari's by design](https://bugs.webkit.org/show_bug.cgi?id=181849).
So expect the installed app to download the game again when it is first opened, and to find
neither the saves from Safari nor those from v1. Nobody has tried this on the tablet yet.

| Where                                                                  | What it does                                                                                     |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| [`tools/pwa/vitePlugin.ts`](tools/pwa/vitePlugin.ts)                   | Adds the manifest, v1's icons from `../web/icons`, the tags in the page and `sw.js` to the build |
| [`src/sw/offlineCache.ts`](src/sw/offlineCache.ts)                     | Stores a build, answers from it and deletes the older ones                                       |
| [`src/sw/sw.ts`](src/sw/sw.ts)                                         | The worker itself, which connects `offlineCache.ts` to the browser's events                      |
| [`src/app/registerServiceWorker.ts`](src/app/registerServiceWorker.ts) | Registers the worker, in a production build only                                                 |

## The 3D world

`createMapScene(map)` in
[`src/render/world/mapScene.ts`](src/render/world/mapScene.ts) turns a
[`GameMap`](#maps) into a three.js scene: the ground, the props, the light, the fog
and the sky. All of it is in flat colours, without textures. Every colour comes
from `PALETTE` in [`src/render/palette.ts`](src/render/palette.ts), the Endesga 32
palette of the [art bible](../docs/ART-BIBLE.md). Its section
[3D art for v2](../docs/ART-BIBLE.md#3d-art-for-v2) has the rules for making models:
colours, shading, shapes and budgets.

The [ring around a boss](#the-arena-of-a-boss) is part of it too. Characters, items,
puzzle pieces, gates and the doors of rooms are not: [`stage.ts`](src/app/stage.ts) adds
them to the scene, the items as flat sprites and the others as 3D models. See
[Characters](#characters), [Items](#items-on-the-map) and [Puzzle pieces and
gates](#puzzle-pieces-and-gates-on-the-map).

### Ground

[`terrain.ts`](src/render/world/terrain.ts) merges the ground into one mesh for
each material, so each material on a map costs one draw call. The type of the tile
in the `ground` layer decides the material:

| Tile type                                 | Material | Colour in `PALETTE` |
| ----------------------------------------- | -------- | ------------------- |
| `grass`                                   | `grass`  | `meadowGreen`       |
| `path`, `roof`, `door`, `wall` of a house | `path`   | `lightTan`          |
| `wall` of a room or a cave                | `wall`   | `coolGrey`          |
| `sand`                                    | `sand`   | `peach`             |
| `floor`                                   | `floor`  | `lightTan`          |
| Starts with `water_`                      | `water`  | `pondBlue`          |

Any other type, or none, is drawn as `grass` too, but
[`shippedMaps.test.ts`](tools/content/shippedMaps.test.ts) fails when a shipped map has
such a ground tile.

The colours in the table are `GROUND_COLORS` in `mapScene.ts`. The [look of the
biome](#light-fog-and-sky) may set others:

| Map          | `path` or `sand`  | `wall`       |
| ------------ | ----------------- | ------------ |
| Glow Cave    | path: `slateBlue` | `duskIndigo` |
| Shell grotto | path: `warmTaupe` | `slateBlue`  |
| Tree roots   | path: `woodBrown` | `barkBrown`  |
| House        |                   | `barkBrown`  |
| Pebble beach | sand: `peach`     |              |

A cell without a ground tile is a hole. To add a material, add it to `GroundMaterial` in
`terrain.ts`, list its tile types in `MATERIAL_BY_TYPE` there, and give it a colour in
`GROUND_COLORS`.

The [`height` property](#maps) raises the ground. The top of a cell is flat, at the
cell's height. Where a neighbour is lower, a wall goes down to it, in the material
`cliff` (`warmTaupe`). Cells that rise a little at a time make steps. Outside the
map and in a hole the height counts as 0.

The walls of rooms and caves stand up as blocks: the top of such a cell is
`WALL_HEIGHT` (1 unit, in `terrain.ts`) above the ground plane, or at the cell's height
if that is more. Their sides are in the material `wall` too. A `wall` tile counts as one
of these unless it is part of a [house of tiles](#props). `GameMap.heightAt` does not
include `WALL_HEIGHT`, so make walls solid in the `collision` layer. `groundHeights()` in
`terrain.ts` does include it, for what lies on top of a wall.

### Props

[`propPlacement.ts`](src/render/world/propPlacement.ts) decides which models stand
where, and [`propModels.ts`](src/render/world/propModels.ts) builds the models in
code. All props with the same model are drawn with one `InstancedMesh`, so a
model costs one draw call however often it is used.

A prop in the `props` layer gets its model from its `model` property. Without one,
its kind decides, which is the type of its tile or else of the object. If the kind
has no model either, as for a `quest_prop`, its `sprite_after` decides once its `quest` is
done, and its `sprite_before` until then:

| Kind, `sprite_before` or `sprite_after` | Model            |
| --------------------------------------- | ---------------- |
| `tree`, `tree_small`                    | `tree`           |
| `big_tree_awake`                        | `big_tree_awake` |
| Starts with `big_tree` otherwise        | `big_tree`       |
| `bush`, or starts with `berry_bush_`    | `bush`           |
| `rock`, `rock_small`                    | `rock`           |
| `fence`, or starts with `fence_`        | `fence`          |
| `house`                                 | `house`          |
| `tuft`                                  | `tuft`           |
| `flower`                                | `flower`         |
| `bed`                                   | `bed`            |
| `table`                                 | `table`          |
| `shelf`                                 | `shelf`          |
| `rug`                                   | `rug`            |
| `sign`                                  | `sign`           |

A prop without a model is left out of the picture, and so is one whose `model` is not in
`PROP_MODELS`: the models of this table, `pot` and `sunflower`. The game names them in one
console warning, and those of a `quest_prop` for before and after its quest alike.

On every arrival, and when a quest is completed, `main.ts` tells `setQuestProps()` of the
map's scene which quests are done. So the Big Tree of the village wakes up, with a fuller,
brighter crown and golden lights, as soon as [The Sleepy Tree](#playing-the-sleepy-tree) is
done.

A prop stands in the middle of its rectangle, on top of the cell there. Each model
has a size of its own, which the prop's `scale` multiplies. Only the house is
stretched, to fill the rectangle. The furniture is built to the size that it has in the
house, in tiles across and down the map: the `bed` 1 by 2, the `table` and the `shelf`
2 by 1, and the `rug` 3 by 2. The rug lies lower than the ground shadow of a character,
which would otherwise vanish under it.

Some props are drawn with tiles in the map:

- A `tree`, `tuft`, `flower` or `rock` tile in the `decor` layer becomes that model, in
  the middle of its cell. Other decor tiles are not shown. The shipped maps have only
  `water_2` and `water_3` of those, v1's moving water, on ground that is water already.
- `roof`, `wall` and `door` tiles in the `ground` layer that touch along a side
  become one house, stretched over the rectangle around them, if at least one of
  them is a `roof`. Without a roof they are the walls and doors of a room or a cave:
  the walls [stand up as blocks](#ground) and the doors are flat `path` ground.
  [`houseTiles.ts`](src/render/world/houseTiles.ts) tells the two apart.

Every `pot` in the `objects` layer stands as the model `pot` in the middle of its cell.
On every frame `main.ts` tells `showPots()` of the map's scene which pots stand: a
lifted one is gone from its cell until the critter has napped. `showPotsInAir()` draws the
carried pot just over the critter and its hat, and the thrown one on its way down. The two
are one mesh, which costs a draw call only while there is one of them. Unlike in v1, a
thrown pot has no shadow.

A `sunflower`, two tiles tall, stands on the middle of the bottom edge of every
`checkpoint` in the `objects` layer. It marks where the critter [wakes from a
nap](#the-nap), which is in the middle of that area, and it does not block the way. All of
the model lies behind the edge, because a raised wall may begin there, as in the glow cave.

The `above` layer is not drawn, because the tree models have their own tops.

To add a model, first read the [rules for 3D art](../docs/ART-BIBLE.md#3d-art-for-v2).
A prop has at most 500 triangles. Then:

1. Add its name to `PROP_MODELS` in `propPlacement.ts`.
2. Build it from parts in `MODEL_PARTS` in `propModels.ts`, each part in one colour
   from `PALETTE`. One unit is the width of a tile, and the model stands on y = 0;
   anything lower is cut off flat.
3. Add the kinds of prop that use it to `MODEL_BY_NAME` in `propPlacement.ts`, or
   to `DECOR_MODELS` for a type of decor tile. A map can also ask for it by name
   with the `model` property.

### Items on the map

[`itemSprites.ts`](src/render/world/itemSprites.ts) makes one flat, upright sprite for
every item in the map's `objects` layer, on top of the cell it lies on. Its picture is
the item's `pickup` image from `items.json`, `sprites/ui/<pickup>.png`, or the star
`icons/star_64` for an item without one, such as the plank. The star pulses, as in v1.
What a pot can leave has a sprite on the pot's cell in the same way, with
`icons/heart_64` for a heart. What a defeated enemy drops gets its sprite when it falls,
at the enemy's feet, and loses it when it is picked up. All these images, also those of
everything that the map's enemies can drop, are loaded before the map is shown.

On every frame `main.ts` shows exactly the items that the
[session](src/rules/session/session.ts) says are there: those not picked up yet, and
those of a quest only while it is active. What a pot left shows from the lift until it
is picked up, which [`actors.ts`](src/app/actors.ts) keeps track of. Each one costs a
draw call while it is in view. Unlike in v1, an item has no shadow.

### Stickers on the walls

A `wall_slot` in the `objects` layer is one tile of a wall where a sticker can hang. Only
the house has any. [`wallStickers.ts`](src/render/world/wallStickers.ts) draws the sticker
that the [session](src/rules/session/session.ts) has on each slot, with the picture
`sprites/stickers/<id>.png`. An empty slot shows a faint dashed square, as in v1, which
is gone while a sticker hangs there.

Both lie flat on top of the [raised wall](#ground). The sticker is as large as fits in the
tile while still looking square to the camera, and the mark is a little smaller. A slot
costs one draw call while it is in view, with a sticker or without.

On every frame `main.ts` asks the session anew, so a changed sticker shows at once. For
that, a map with wall slots loads the pictures of all stickers before it is shown; other
maps load none.

#### The sticker picker

Paw in front of a wall slot, or a tap on it, opens the picker, a [screen](#screens) with
all the stickers in `../assets/sprites/stickers`: first those of the species, in the order
of `../assets/critters.json`, then the others by id. A sticker the player does not have
yet is a dark shape that cannot be pressed. The one on the slot has a check
mark.

A press on a sticker hangs it on the slot in place of the one there, and closes the
picker. While the slot holds a sticker, a button above them all takes it down. The close
button, Esc and a tap outside the panel close the picker and change nothing.

The stickers have names for a screen reader: that of the species, or for another one the
text `sticker.<id>` in the string tables. A locked one is called "?".

| Where                                                            | What it does                                              |
| ---------------------------------------------------------------- | --------------------------------------------------------- |
| [`src/app/actors.ts`](src/app/actors.ts)                         | Tells which wall slot the critter paws or walks to        |
| [`src/rules/ui/stickerPicker.ts`](src/rules/ui/stickerPicker.ts) | Lists the stickers in their order, and which are unlocked |
| [`src/ui/stickerPickerView.ts`](src/ui/stickerPickerView.ts)     | Draws the picker in HTML, and takes the taps and Esc      |
| [`src/app/decorate.ts`](src/app/decorate.ts)                     | Opens and closes it, and has the session hang the sticker |

### Puzzle pieces and gates on the map

[`pieceView.ts`](src/render/world/pieceView.ts) makes one mesh for every gate, every
door of a room and every puzzle piece except the pots, with the models of
[`pieceModels.ts`](src/render/world/pieceModels.ts). Each one costs a draw call while it is
in view, and none casts a shadow. The pots are drawn [with the props](#props).

On every frame `main.ts` brings them up to date with the board, the gates and the locked
rooms of [`actors.ts`](src/app/actors.ts):

- A pushed block slides to its new cell in 0.15 seconds. In the rules it is there at once.
- An open door, a cut bramble and an open gate are hidden.
- The doors of a [room that locks](#rooms-that-lock) show only while it is locked. The
  padlock always faces the camera, whichever way the door stands.
- A lit mushroom glows in its own colour. A pressed step tile sinks and glows yellow. A
  switch under a block glows pink and grows, so that its rim shows around the block.

[Puzzle pieces](#puzzle-pieces) says what the player does with them, and
[What closes the way](#travel) what opens each gate. A gate can close again, when the
firefly is no longer the companion, but never on the critter standing in it.

### The code for puzzle pieces, gates and lights

| Where                                                                | What it does                                                                 |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [`src/rules/world/puzzle.ts`](src/rules/world/puzzle.ts)             | Reads the pieces from the map                                                |
| [`src/rules/puzzle/sequence.ts`](src/rules/puzzle/sequence.ts)       | The order in which mushrooms and step tiles solve their puzzle               |
| [`src/rules/world/board.ts`](src/rules/world/board.ts)               | The pieces as they are now, and the walls they make                          |
| [`src/rules/world/pieceInFront.ts`](src/rules/world/pieceInFront.ts) | Finds the piece that paw acts on                                             |
| [`src/rules/world/pushHold.ts`](src/rules/world/pushHold.ts)         | Pushes a block by walking against it for `PUSH_HOLD` seconds                 |
| [`src/rules/world/pots.ts`](src/rules/world/pots.ts)                 | The [pots](#pots): lifting, carrying and throwing them                       |
| [`src/rules/world/gates.ts`](src/rules/world/gates.ts)               | What opens a gate, and which gates are closed now                            |
| [`src/rules/world/lights.ts`](src/rules/world/lights.ts)             | What gives light on a dark map, and which of those lights are on             |
| [`src/app/actors.ts`](src/app/actors.ts)                             | Lets the critter use the pieces, and runs the board and the gates every tick |
| [`src/app/sessionPieces.ts`](src/app/sessionPieces.ts)               | Connects the pieces and gates to the session, the items and the companion    |
| [`src/app/speciesList.ts`](src/app/speciesList.ts)                   | Loads `critters.json`, which says that the firefly gives light               |
| [`src/render/world/pieceModels.ts`](src/render/world/pieceModels.ts) | Builds the 3D models of the pieces, gates and room doors                     |
| [`src/render/world/pieceView.ts`](src/render/world/pieceView.ts)     | Draws them as they are now                                                   |
| [`src/render/world/lightPool.ts`](src/render/world/lightPool.ts)     | The [point lights](#dark-maps) of a dark map                                 |

[`meadowGates.test.ts`](tools/content/meadowGates.test.ts) walks to the cave and over the
bridge on the real meadow.

The pieces and gates make no sound yet (#143).

### The effects of a fight

[`effects.ts`](src/render/world/effects.ts) draws the images of `sprites/effects/` and the
heart of `sprites/emotes/` for what [`actors.ts`](src/app/actors.ts) says is going on:

| What                                                | Its image                                                                                        | Size in world pixels    |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------- |
| A swing                                             | `swoosh_arc`, level, turned along the swing, and fading                                          | 32                      |
| A hit, something picked up, and a companion's cheer | `hit_spark` for each particle                                                                    | 5, 6 and 6              |
| A defeated enemy                                    | `poof_cloud`, with `flower_burst` and `heart` flying outward                                     | 24, with 10 and 8       |
| A heart picked up, and a companion that is petted   | `heart` for each particle                                                                        | 8                       |
| A mushroom's spore                                  | `spore_cloud`                                                                                    | 10, as wide as it hurts |
| What a [boss](#the-bosses) throws                   | `poof_cloud`, tinted: glow-blobs yellow, pinecones brown, bubbles light blue, honey-blobs orange | 14, as wide as it hurts |
| A boss that is fed                                  | `heart` and `hit_spark` for each particle                                                        | 8, and 6                |
| The Sparkle Wand's sparkle                          | `hit_spark`                                                                                      | 16, which is one tile   |

They are half a unit above the ground, in the middle of a body, and those of a companion
half a unit farther back, so that they show over its head. All are drawn over a body
that is up to about a unit in front of them. What a boss throws is drawn over the boss too,
because it starts in the middle of it. Nothing tints the screen and the camera does
not move on a hit.

All pictures of one image are one mesh, and what bosses throw is a mesh of its own, so the
effects cost at most seven draw calls. Each mesh has room for a fixed number of pictures
(`POOL`). What does not fit is left out, but never a sparkle in flight, as long as there
are at most 64 of them.

### Light, fog and sky

On a map that is not [dark](#dark-maps), the `biome` property picks the look from
`LOOKS` in [`biomes.ts`](src/render/world/biomes.ts): the colour and strength of one sun
and one hemisphere light, the fog and the sky. The sun always shines from the top left
of the map. A look may also set the colours of [ground materials](#ground) in `ground`;
the others keep their usual colour. Every biome of the game's maps has an entry. A biome
without one gets `DEFAULT_LOOK`, which is the village's look, but
[`shippedMaps.test.ts`](tools/content/shippedMaps.test.ts) fails when a map in `assets/`
has such a biome, or when two biomes look the same. The boss rooms and most test maps
have the biome `test`.

At night `nightLook` in the same file makes the look darker and bluer; see [Day and
night](#day-and-night).

To add a look, add an entry to `LOOKS` with the name of the biome. Keep the
strengths of the two lights at about π together, between 3 and 4, so that flat ground
comes out close to its own palette colour.

### Dark maps

A map with the `dark` property set gets the look of its biome in `DARK_LOOKS` in
`biomes.ts`, which has `cave` and `grotto`. Any other biome gets `DARK_LOOK`, but
`shippedMaps.test.ts` fails when a dark map in `assets/` has one. A dark map has no sun,
only a dim hemisphere light, and the fog and the sky are `ink`. Of the game's maps these
are the Glow Cave and the shell grotto, and `dark_test` is one for testing.

On such a map these things give light, as [`lights.ts`](src/rules/world/lights.ts) says:

- **the critter**, always. It does not need the lantern for this. The light is cream and
  reaches 3.5 tiles over the ground.
- **every [boss](#the-bosses)** that fights or is hungry, but not a friend. The light is
  orange, reaches 5 tiles and moves along with the boss.
- **the [companion](#the-companion)**, if the `ability` of its species in `critters.json`
  is `light`, which also opens the gate of the Glow Cave. Only the firefly has it. The
  light is yellow, reaches 2.5 tiles as in v1, and is half as strong as the critter's,
  because both fall on the critter.
- **every lit mushroom**, in its own colour. It reaches 2.5 tiles. No dark map of the game
  has mushrooms yet.

Each light hangs 3 units above the ground at its source, that of a boss 4.5 units because
a boss is taller, and 1 unit towards the camera. So it is clear of the critter and its
hat, and falls on the sides that the camera sees. A light inside the head or close to it
would leave most of the critter black. Because it hangs towards the camera, it reaches 2
tiles farther on that side.

At most `MAX_LIGHTS` of them, which is 4, are on at once: the critter's, then those of the
bosses, and then the nearest to the critter. The others give no light, though a lit
mushroom still looks lit.

[`lightPool.ts`](src/render/world/lightPool.ts) makes the lights: always `MAX_LIGHTS` point
lights, of which the unused ones have strength 0. three.js compiles the shaders again when
the number of lights in a scene changes, which would make the game stutter. So never add a
light to a scene or remove one during play. A map that is not dark has no point lights. On
every frame `main.ts` calls `stage.setLights()`, so the lights move along with the critter,
the bosses and the companion.

These are starting values, to be [tuned on the tablet](#still-to-check-by-hand):

- the strength of the dim light, in `DARK_LOOKS`. The darker the ground, the more it needs.
- `MAX_LIGHTS` and the four distances, in `lights.ts`
- where a light hangs, `LIGHT_HEIGHT`, `BOSS_LIGHT_HEIGHT` and `LIGHT_TOWARDS_CAMERA`, in
  `lightPool.ts`. Keep it well above the tallest hat, which ends about 2 units above the
  ground, and that of a boss well above the tallest boss, which is 2.6 units high.
- how strong it is and how fast it fades, `LIGHT_INTENSITY`, `BOSS_LIGHT_INTENSITY`,
  `COMPANION_LIGHT_INTENSITY` and `LIGHT_DECAY`, in `lightPool.ts`. A light that hangs
  higher needs a higher intensity.

### The arena of a boss

On every map with a [boss](#the-bosses), dark or not, `mapScene.ts` draws a glowing yellow
ring flat on the ground, 6 tiles from the boss's marker on every side. That is how near
the critter must come before the boss begins. The ring stays where it is when the boss
moves and when it is a friend, gives no light, and costs one draw call. On a dark map the
boss also has [a light over it](#dark-maps).

### Shadows

On a [dark map](#dark-maps) nothing casts a shadow, because there is no sun; only the soft
shadow under each [character](#characters) is there. The rest of this section is about the
other maps.

The props cast shadows on the ground and on each other; raised ground casts none. Nothing
that casts a shadow moves, so the shadows are drawn once and then kept, until a pot is
lifted or the critter [sleeps](#day-and-night). The [renderer](src/render/renderer.ts) has
two methods for this:

- `enableStaticShadows()` turns the shadows on. `main.ts` calls it once.
- `renderShadowsNextFrame()` draws the shadows again in the next frame. **Call it
  after entering a scene, and again whenever something in the static scene that
  casts a shadow has changed**, such as a pot that is lifted. Without the call, the
  old shadows stay.

Do not let anything that moves cast a shadow this way: its shadow would stay
behind. A [character](#characters) brings a shadow of its own instead, and a
[pot](#pots) that is carried or thrown has none.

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

The camera follows the player's critter, except in [a boss fight](#the-camera-in-a-boss-fight)
and during a [conversation](#talking). It starts where [the save](#saves) says, or else at
the map's default spawn, or in the middle of a map without one, and after
[travel](#travel) on the spawn that the warp names, or next to it when that is blocked.
`main.ts` passes the critter's position to `setTarget()` on every tick. Call `snap()` after
that to jump there at once; `main.ts` does so whenever the critter enters a map, also the
first. During a conversation `main.ts` passes the villager's position instead, without
`snap()`, so the camera eases there and back.

#### The camera in a boss fight

While a boss fights and is at most 9 tiles from the critter, the camera looks at a point
40% of the way from the critter to the boss, but at most 3 tiles from the critter, so that
both are in the picture. It eases there and back like everywhere else. When the boss is
hungry, a friend or farther away, the camera follows the critter again, and a villager who
talks goes before the boss. The three numbers are in
[`arena.ts`](src/rules/world/arena.ts), to be tuned on the tablet as well.

The critter must never leave the picture for this. So `setTarget()` takes a second point
that has to stay in view, and where the picture is narrow, as on a phone held upright, the
camera moves less far to the side.

### The title's scene

[`src/render/title/titleScene.ts`](src/render/title/titleScene.ts) builds the picture
behind the title: the village without villagers, and on its default spawn one critter in
the species and coat that `setPreview()` is given. The camera of
[`titleCamera.ts`](src/render/title/titleCamera.ts) drifts round a closed path in
`DRIFT_PERIOD_SECONDS` and keeps looking at the critter. It looks less steeply down than
the game's camera, so the sky shows over the village. `main.ts` draws the scene while the
title is up, and frees it when a game is chosen.

### The title's view

[`src/ui/titleView.ts`](src/ui/titleView.ts) draws the title's buttons in HTML, as a
[screen](#screens): Continue and the save slots, and the steps to a new critter. `show()`
draws the screen that the [`Title`](src/rules/title/title.ts) is on. A tap is only
reported, so the caller passes it on to the `Title` and calls `show()` again. The steps to
a new critter leave the middle free for the critter of the [scene](#the-titles-scene).

[`src/app/titleFlow.ts`](src/app/titleFlow.ts) ties the two to the game.
`createTitleTaps()` passes each tap on to the `Title`, and then shows its screen and the
selected critter. Once a game is chosen, `openGame()` opens saving on its slot, brings the
session back and loads the map, and `main.ts` plays it. `?title=0` skips the title: the
game then waits behind the [start button](#the-start-button) and opens the slot that was
played last.

## Performance budget

The players use tablets, and the tablet's GPU is the first limit. Open the game
with [`?debug`](#the-debug-overlay) and choose a game to see the overlay that this table
refers to:

| What                                                                                              | Budget                                                       | How to read it                                                   |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------- |
| Frame rate on the test iPad (2048 by 1536 screen, exact model and iPadOS version to be filled in) | 60 FPS                                                       | `FPS` in the overlay                                             |
| Draw calls per frame                                                                              | At most 100                                                  | `Draw calls` in the overlay                                      |
| Texture memory on the GPU at once                                                                 | At most 64 MB                                                | Add up the textures; the overlay only counts them, as `Textures` |
| [Bundle size](#bundle-size)                                                                       | At most 250 000 bytes of gzipped JavaScript                  | `npm run size`; not in the overlay                               |
| Lights on a [dark map](#dark-maps)                                                                | 4 (`MAX_LIGHTS`), also when fewer are on; none on other maps | `npm test` checks it; not in the overlay                         |
| Pixel ratio cap                                                                                   | 1.5                                                          | Set it with `?dpr=`; not in the overlay                          |

A texture counts as width × height × 4 bytes, however small its file is, so one
of 1024 by 1024 pixels takes about 4 MB. The [shadows](#shadows) take two textures
of 2048 by 2048, about 34 MB together, which is over half of the budget; a dark map does
not have them. A [character](#what-a-character-costs) adds next to nothing.

Every light costs time on each pixel, so on a dark map watch the frame rate rather than
the draw calls. If the tablet cannot hold 60 FPS there, lower `MAX_LIGHTS` first. The tests
that expect 4 lights, in `mapScene.test.ts` and `shippedMaps.test.ts`, change with it.

These are starting values. A human has checked on the tablet that the game holds 60 FPS
with the fox and the villagers as 3D models, but not yet on a dark map. Nobody has
measured the draw calls and the texture memory on a device yet; tighten those after
measuring. `npm run size` checks the bundle size. `npm test` checks that the village and
the woods have at most 100 meshes with the critter and their villagers, each of which is one
draw call (`DRAW_CALL_BUDGET` in `src/render/world/mapScene.ts`); it does not count the
wild critters and the companion. It checks the same of the Glow Cave, the puzzle test map,
the tree roots, the shell grotto and the bramble thicket with their puzzle pieces and every
door of their rooms shut, and of the four maps with a [boss](#the-bosses) with the fox, the
boss and three things that it threw. It also limits
[all the PNGs together](#how-the-real-files-are-checked), but it does not see what is on the
GPU. The rest has to be measured by hand.

**The time to first frame, the download size and the memory have no budget yet.** They
are measured and compared with v1 first. [`docs/V2-SLICE.md`](../docs/V2-SLICE.md) says
how, and has the tables to write them down in, also for the budgets above and for the
iPad's exact model and iPadOS version.

### Leaving a map

three.js does not free GPU memory by itself. So when the critter [travels](#travel),
`main.ts` calls `dispose()` on the stage that `loadStage` in
[`src/app/stage.ts`](src/app/stage.ts) made of the map that is left. That frees the map's
scene, its item sprites, its wall stickers, its puzzle pieces, gates and room doors, the
model of each character, enemy and boss, also those of the wild critters and the companion,
the pictures around a boss, and the pictures of the [effects](#the-effects-of-a-fight). The
model of a wild critter that disappears before that is freed at once. The stage is freed
while the picture is covered, before the next map is drawn for the first time. The last
stage is freed when the page is closed. Whatever else puts something on the GPU for one map
has to free it in that `dispose()` too.

For anything else, call `disposeObject3D(root)` from
[`src/render/dispose.ts`](src/render/dispose.ts). It frees every geometry, every
material and every texture on a material under `root`. It leaves alone a texture
that is not on a material, such as a scene's background. It is not enough for a
map's scene, whose `dispose()` also frees the shadow map and the places of the
instanced props.

Only the copy on the GPU goes. The asset loader keeps its textures, and three.js
uploads them again when they are next drawn.

### Still to check by hand

These need a real browser or tablet, and none of them has been done yet. They are apart
from the playthrough of both games, which [the parity
checklist](../docs/V2-PARITY.md#what-a-human-still-does) begins with. Each time you
open the game for one of them, choose a game on the [title](#the-title) first, or add
`title=0` and press the [start button](#the-start-button). The memory test, characters test
and art spike pages have neither.

- [The title](#the-title) looks right on a phone and on the tablet, in portrait and
  landscape: the first screen with and without games in the slots, and the three steps to a
  new critter. The critter stays in view on each step, no button covers it, and the longest
  names, such as "Utforskare", fit on their buttons.
- The village drifts by calmly and smoothly behind the title, and nothing flashes between
  the title and the game.
- On the tablet, a name can be typed on the title with the keyboard on the screen, and its
  Enter key starts the game.
- With `?title=0` the start button looks right on a phone and on the tablet, in portrait
  and landscape: pale while the game loads, and then clearly ready to press.
- A hidden tab draws nothing. Start a recording in the performance panel of a
  desktop browser once a game runs, then click the page, because the game is also paused
  while the browser's developer tools have the focus. Switch to another tab for a while
  and come back. The recording shows no frames while the tab was hidden, and frames
  again after it. Do it once more just after a tap far away: the critter walks on from
  where it was, without a jump.
- Walk somewhere, close the tab, open the game again and press Continue on the title: it
  [continues](#saves) on the same map at the same spot, with the same quests in the
  tracker, the same things in the backpack and the same hat on the critter. Do it on the
  tablet too, also by closing the whole browser.
- [Travel](#travel) from the village into the house, out again and to the meadow, on the
  tablet too. The fade is soft and covers the whole picture, also beside a notch, and the
  HUD stays readable on it. The new map has its shadows, and a finger held through the
  fade does not move the critter.
- `Textures` and `Geometries` in the `?debug` overlay do not keep growing while you go in
  and out of the house ten times.
- The village and the woods (`?map=woods`) look right and calm on the tablet: the
  colours, the light, the shadows, the fog and the angle of the camera.
- The meadow, the bramble thicket, the pebble beach, the tree roots, the house and the four
  boss rooms (`?map=grubroom`) look right on the tablet too, each clearly different from the
  village, and the critter, the enemies and the puzzle pieces stand out from the ground. If
  not, tune `LOOKS` in `biomes.ts`.
- The Glow Cave holds 60 FPS on the tablet. Open `?map=glow_cave&debug` and watch `FPS`
  and `Frame time` while you walk through all five rooms: up from the start, right to the
  room with the block, down through the door there, and right to the last room. The door
  opens when you push the block two cells to the right, onto the switch. The first room
  above the start and the one below the block [lock](#rooms-that-lock) until you defeat
  their enemies: their doors, with a padlock on top, are easy to see from inside the room,
  and gone when it is cleared. Write the result down in
  [`docs/V2-SLICE.md`](../docs/V2-SLICE.md#the-numbers).
- The dark of the Glow Cave and of the shell grotto looks right on the tablet: cosy and
  not scary, with walls, pots and doors that can still be told apart outside the light. The light around the
  critter is soft at its edge and moves along smoothly. The critter itself is well lit
  from every side, also with a hat on: its face is not dark, and nothing on it is glaring.
  With a firefly as companion there is a second, yellow light around the firefly, and the
  critter in front of it is still not glaring.
  If not, tune the values that [Dark maps](#dark-maps) names.
- The raised walls of the house, the caves and the boss rooms look right on the tablet,
  and the critter can still be followed where it walks right behind a wall, at the bottom
  of a room. If not, tune `WALL_HEIGHT` in `terrain.ts`.
- The dashed squares on the wall of the house are faint but easy to find on the tablet, by
  day and by night, and so are the stickers. If not, tune `MARK` and `MARK_OPACITY` in
  `wallStickers.ts`.
- The furniture of the house, and the sign and the rocks of the pebble beach, are easy to
  recognise on the tablet. The rug does not flicker, and the critter's shadow shows on it.
- The Big Tree looks awake on the tablet after The Sleepy Tree, and clearly different from
  before.
- The banks of the village and the meadow, the rise beside the meadow's cave mouth and
  the raised forest of the woods and the bramble thicket look right on the tablet, and the
  critter can still be followed where it walks right behind one. If not, tune the `height`
  of the `height_area`s in the [map](#maps), and the test that expects it.
- All the [puzzle pieces](#puzzle-pieces) work on the tablet with `?map=puzzle_test`, and
  are easy to recognise. Its rooms, from left to right: push the block onto the switch,
  both with paw and by holding a finger on the ground beyond it; light the mushrooms in
  the order of the painting, red, blue and yellow, and once in a wrong order; step on the
  tiles in the order of their dots; lift the three pots, and throw each before the next, of
  which the middle one hides a key; and open the last door with that key. Each door is gone
  once it is open.
- The critter and its shadow look at home in the village and the woods, both
  while it stands and with `?demo=walk`.
- A character behind a tree, a house or a fence is hidden by it, and one in front of
  it is not.
- All 41 characters look right on the
  [characters test page](#the-characters-test-page), in every animation, with every face
  and from every side, on the tablet too.
- On the [art spike page](#the-art-spike-page) the fox looks right in the light of the
  village, on the tablet too: its colours, its flat faces and its soft shadow. All 30 are
  in the picture with `?count=30`.
- `Draw calls` in the `?debug` overlay stays under 100 in the village. It should be at
  most 20: about 10 for the map, one for each character in view, which are the critter,
  the villagers, up to three wild critters and the companion, and one for the heart over a
  befriended critter.
- The shadows do not move the draw calls after the first frame. The overlay's first
  reading includes drawing the shadows; half a second later `Draw calls` goes down.
  Then it changes only when a character comes into or goes out of view or a heart shows, as
  long as the page is not resized. A sleep in the bed draws the shadows once more.
- The [memory test page](#the-memory-test-page) ends in `PASS`, on the tablet too
  if possible.
- On the tablet, tapping the ground walks the critter there, around obstacles such as the
  house. Tapping a villager walks the critter up to it and starts a conversation.
- [Talking](#talking) to Mayor Owl plays the same conversation as in v1, in Swedish and
  with `?lang=en`: once with taps only, once with the keyboard and once with a gamepad.
  The bubble sits over the mayor's head before it, and the camera eases to the mayor
  and back.
- [Fix the Bridge](#playing-fix-the-bridge) can be played to the end on the tablet, as
  Little Explorer. The arrow points the right way and bobs over the planks and the Beaver,
  the tracker is easy to read, and the confetti falls smoothly.
- The celebration looks right on a phone and on the tablet, in portrait and landscape.
- [The backpack](#the-backpack) looks right on a phone and on the tablet, in portrait and
  landscape. With more tiles than fit, a finger scrolls them without choosing one. The
  close button, a tap outside and Esc close it, and Tab shows which tile has the focus.
- A hat from the backpack sits right on the critter while it stands and walks, and comes
  off with a second tap. To get one, accept [The Missing Hat](#playing-across-maps) in the
  village and pick it up with `?map=meadow`.
- A [pot](#pots) in `?map=testroom` and `?map=glow_cave` can be lifted with paw and with a
  tap, and what it left is easy to see. In the test room, which is not dark, its shadow
  disappears from its cell. The carried pot sits right over the critter's head, also over a
  hat, and the thrown one is easy to follow in every direction.
- The [effects of a fight](#the-effects-of-a-fight) in `?map=testroom` and `?map=meadow`
  are easy to see on the tablet: the arc of a swing in each direction, the sparks of a
  hit, the poof of a defeated enemy and the spores of a mushroom. No body hides them, the
  first poof does not make the picture stutter, and what an enemy dropped lies where it
  stood.
- [Fights](#fights) are kind and easy to follow on the tablet, in the same two maps.
  Tapping an enemy walks the critter up to it and swings until it is defeated. Every
  attack can be seen coming in time to walk away from it. The petals in the HUD go down
  with a hit, up with a heart, and grow back away from the enemies. At zero petals the
  critter naps, and wakes where it came in.
- [Peaceful mode](#peaceful-mode), turned on in the middle of a fight in
  `?map=testroom`, puts the enemies to sleep at once, and it is easy to see that they
  sleep. In `?map=grubroom` it makes the boss hungry.
- [Slimes in the Berry Patch](#playing-across-maps) can be played to the end on the
  tablet.
- Each [boss](#the-bosses) is kind and easy to follow on the tablet, in its test room and
  on its own map. It is easy to see what is coming in time to step aside, when it can be
  hit, and that it is hungry. The five stars, the petals and the tracker do not overlap,
  also on a phone in portrait.
- [The camera](#the-camera-in-a-boss-fight) moves calmly in a boss fight and keeps the
  critter and the boss in the picture, on the tablet and on a phone held upright.
- [The ring](#the-arena-of-a-boss) around a boss is easy to see and does not flicker
  against the ground. In the Glow Cave and the shell grotto the light over the boss shows
  its face and does not burn it out, and the game holds 60 FPS there.
- [The Sleepy Tree](#playing-the-sleepy-tree) can be played to the end on the tablet.
- The Sturdy Stick and the Sparkle Wand work as [Swinging](#swinging) says. The Grub in
  `?map=grubroom` gives the first and the Crab in `?map=crabroom` the second.
- With `?map=meadow`, [wild critters](#wild-critters-and-the-sticker-book) hop about, and
  stop to look at your critter when it comes near. A tap on one walks your critter up to
  it, also while it hops, and opens [Snack Time](#snack-time). The right snack leaves a
  heart over it, and after three wrong ones it is gone. A rare one, such as the squirrel,
  sparkles.
- A tap on a critter of a species that is befriended already opens [Follow the
  Bounce](#follow-the-bounce). It is easy to see which flower bounces, also when the same
  one comes twice in a row. Win it, press a wrong flower, and leave it with Esc.
- Both mini-games can be played with taps only, with the keyboard only and with a gamepad
  only, and it is easy to see what is highlighted.
- Both mini-games and [the Sticker Book](#the-sticker-book) look right on a phone and on the
  tablet, in portrait and landscape. The wobbles, the bounces and the hearts are smooth. A
  finger scrolls the stickers without opening one.
- A critter that is asked to follow walks behind yours, also on the next map and after a
  reload.
- [The night](#day-and-night) looks right on the tablet, in the house, the village, the
  meadow and the woods: clearly night, but light enough to find the way. After a sleep the
  house turns dark, and light again, softly.
- [Scared Little Mouse](#playing-scared-little-mouse) can be played to the end on the
  tablet.
- [The settings screen](#the-settings-screen) looks right on a phone and on the tablet, in
  portrait and landscape, from the title and from the HUD. Closing it with a tap outside
  presses nothing on the title behind it, and after a tap on a flag the game opens in that
  language.
- The picker of the [age preset](#the-age-preset) looks right on a phone and on the tablet,
  in portrait and landscape, also in Swedish with its longer names. The village stands
  still behind it, and a tap beside the buttons and Esc do nothing. Start in an empty slot
  to see it.
- [The sticker picker](#the-sticker-picker) looks right on a phone and on the tablet, in
  portrait and landscape: a finger scrolls the stickers without choosing one, and the
  locked ones are dark but easy to recognise. Open it at the wall of `?map=house`, with
  paw and with a tap on a slot; the three slots side by side are easy to tell apart. The
  tap that opens it, also a long one, neither closes it nor hangs a sticker. To have some
  to hang, [befriend](#befriending) a few critters first.
- The dialogue box looks right on a phone and on the tablet, in portrait and landscape,
  also with two choices.
- On the tablet, nothing scrolls, zooms or opens a long-press menu on the canvas:
  slide, pinch, double-tap and hold.
- A keyboard and a gamepad both move the critter, and each press of their [backpack
  buttons](#controls) adds one to the count in the `?debug` overlay and opens the
  backpack. Close it before the next press, with Esc or a tap outside: presses while it is
  open do not count.
- With `?pad`, [the joystick](#the-joystick) shows under a finger on the left half,
  steers the critter, and disappears when the finger lifts.
- [The HUD](#the-hud) looks right on a phone and on the tablet, in portrait and
  landscape: the pictures are sharp, the text is in Fredoka, and nothing overlaps.
- The paw button and the backpack button each add one to their count in the
  `?debug` overlay per tap, also while another finger is held on the ground. Stand
  away from the villagers and close the backpack after each press for this: the overlay
  does not count presses while a screen is open.
- The same tiles and props stop the player as in v1. Walk around the village in both
  versions, into houses, bushes, trees, rocks and the brook.
  [`villageWalk.test.ts`](tools/content/villageWalk.test.ts) checks a few such walks
  without a browser.

**The installed app and offline play.** Do these in this order. The first five need the
[deployed](#preview-build) game, because on a tablet the worker only runs with https.

1. Open v2 once on the tablet in Safari, with a network, choose a game on the title, and
   wait until the worker has stored the build. To tell, turn on flight mode and reload the
   page: the game only starts if everything is stored. If it does not, turn flight mode
   off, reload and wait longer. With a Mac, [Web Inspector](../docs/V2-SLICE.md#memory)
   tells it too: this line in its console gives an address that ends in `/v2/sw.js` once
   the build is stored:

   ```js
   (await navigator.serviceWorker.getRegistration())?.active?.scriptURL;
   ```

2. Install it from Safari's share menu with "Add to Home Screen". Safari suggests the name
   "Critters 3D". Open the app once with a network and wait in the same way, because it
   [may have to store the game again](#installing-and-offline-play).
3. Close the app, turn on flight mode and start it from the home screen. Choose a game and
   [travel](#travel) to another map.
4. Install v1 beside it. There are two apps, "Critters" and "Critters 3D". Play a little in
   both, close them and open them again: each goes on from its own save.
5. Deploy a change that is easy to see. The first start with a network still shows the old
   build. Wait at least as long as in step 1, close the app and every tab with v2, and start
   it again: the second start shows the change.
6. The progress bar looks right on a phone and on the tablet, in portrait and landscape:
   before the title, after choosing a game, and with `?title=0`. There it fills under the
   start button, and the button does not move when the bar goes away. A slow
   network, which the developer tools of a desktop browser can imitate, makes it easier to
   see.
7. The message for a browser [without WebGL](#the-title) looks right and is easy to read,
   in Swedish and with `?lang=en`, and there is no title and no start button. In Firefox,
   set `webgl.disabled` to true in `about:config` to see it.

## Bundle size

`npm run size` gzips every `.js` file in `dist/` and fails when they add up to
more than 250 000 bytes. It also fails when there is no bundle to measure, so
run `npm run build` first.

The budget is `BUDGET_BYTES` in [`tools/size/budget.ts`](tools/size/budget.ts).
To try another limit without changing it, run `npm run size -- --limit 200000`.

## Preview build

To try v2 on a tablet, put a build of it on the GitHub Pages site, in a `v2/` folder
beside v1. Nothing does this by itself yet.

**First confirm that the Pages deploy from `main` exists and works**, by opening v1 at
its public address and checking Settings > Pages in the repository on GitHub.
[`docs/PLAN.md`](../docs/PLAN.md) still has "Deployed to a URL from CI" unticked.

The job that deploys `build/web` needs these steps, which a human still has to add:

1. Set up Node, 22.18 or later.
2. Build v2, in the folder `v2/`:

   ```sh
   npm ci
   npm run build -- --base=<pages base>/v2/
   ```

   The base has to match the folder's path and end with a slash, or the game does not find
   its files. For `https://elpulgo.github.io/critterkingdom/` it is `/critterkingdom/v2/`,
   and for a custom domain with v1 at its root it is `/v2/`. It is best to take
   `<pages base>` from the `base_path` output of `actions/configure-pages`, if the workflow
   uses that action. It is right in both cases, and has no slash at its end.

3. Copy the content of `v2/dist/`, not the folder itself, into `build/web/v2/`. Do it after
   `make web` and before the upload to Pages. `make web` ends with a size check that counts
   every file in `build/web`, and v2's would count towards v1's budget.

Three more things to get right in the workflow:

- **A failure of v2's build must fail the deploy.** Otherwise the site goes live without v2.
- **Pull requests must still build v2**, but not deploy it.
- **The change goes in with or after the one that gave v2 its service worker (#144), never
  before it.** An older v1 worker stores v2's files among its own.

After the deploy, open `v2/` under v1's address. The
[settings in the URL](#settings-in-the-url) work there too.
[Still to check by hand](#still-to-check-by-hand) says how to check the installed app, and
[`docs/V2-SLICE.md`](../docs/V2-SLICE.md) which addresses to open and what to measure.

**Saves.** [v1's saves](#saves-from-v1) only load when v2 has the same origin as v1.
That is why v2 goes beside v1 and not on a host of its own.

**Service workers.** v1's worker is served from the root of the site, but it ignores
`v2/`. v2 has [its own](#installing-and-offline-play).

### A first look without a deploy

For a first look and a reading of the frame rate, serve a build from your computer and
open the `Network` address it prints on a tablet in the same network:

```sh
npm run build
npm run preview -- --host
```

Build without `--base` here. A build for the Pages folder shows a blank page, unless
`npm run preview` gets the same `--base`.

Do not measure load times this way, because the local network is not the real host.
The page has no https either, so the browser cannot be asked to
[keep the saves](#when-saving-goes-wrong) and may offer no [gamepads](#controls). The game
cannot be [installed or played offline](#installing-and-offline-play) from there. v1's
saves do not load, because the origin is another one.

On the computer itself, at `localhost`, the service worker does run. So after a new build
the first start still shows the old one: wait a moment, close every tab with the game and
open it again.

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
  to it and the bare files of the others, while a pack has to be downloaded whole
- a file's name changes whenever its content does, so browsers can cache it
  forever
- the [service worker](#installing-and-offline-play) can store every file by itself for
  offline play. It gets its list from the files in `dist/`, not from this manifest, and
  downloads all of them again for a new build
- building the pack needs Go, and v2 does not

`npm run dev` serves the files under their own names and reads them again on
every request.

### Adding assets to the allowlist

Only files that match `ASSET_ALLOWLIST` in
[`tools/assets/assetList.ts`](tools/assets/assetList.ts) are served and built. A
new map, picture or font (`fonts/<name>.ttf`) in a folder that is already listed
needs no change. When v2 starts using another folder, add a pattern for it there. The
drawings of the characters, in `sprites/critters/`, `sprites/npcs/` and
`sprites/enemies/`, are left out on purpose: only v1 uses them, and v2 has
[3D models](#characters) instead.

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

The [progress bar](#the-title) counts a file that was replaced as loaded.

The browser itself fetches the pictures and the [font](#colours-pictures-and-font) of the
UI, so in both modes a broken picture is only left out, and without the font the text is
shown in another one. A picture of the HUD that is not in the manifest stops the game from
starting, but an icon of a quest, a reward or a thing in the backpack that is not there
shows as a star. A villager's portrait is only fetched when a conversation or a
celebration shows it. A face without a portrait shows the `neutral` one; without that one
too, the conversation does not open, or closes, the celebration is skipped, and the
console logs the error. The Sticker Book does not open when the manifest has no sticker
picture for one of the species, which [`npm test`](#how-the-real-files-are-checked) rules
out.

Maps and rigs have no fallback, so a map does not load in production either when its own
file is missing or broken. The title does not show without the village's map and the rigs
of all the playable critters, and with `?title=0` the game does not start without the rig
of the critter that is played. A map that fails while it is only being preloaded gives a
warning in both modes, and is tried again when the player [travels](#travel) to it. If it
fails then too, the game stops. A map that cannot be loaded for the
[guide arrow](#the-guide-arrow) gives a warning too, and the arrow leads neither to it nor
through it.

The texts and what the villagers say have no fallback either: neither the title nor the
start button can be used when a string table, any dialogue, any quest, `items.json`,
`critters.json`, `pots.json` or `enemies.json` is broken or cannot be loaded, or when a
dialogue names a quest without a file. Only a villager without any dialogue file is let
through, and has nothing to say.

When the game cannot load any of this, or cannot show the map it opens on or its
characters, in either mode, the page shows the error's message instead, and the console
logs the error. For a map that opens after the title, the message shows on top of the
title's last picture. When it cannot show a map that the player travels to, the message
shows on top of the covered picture, and the game does not go on until the page is
reloaded.

A browser without WebGL 2 is not an error of this kind: the player gets a
[friendly message](#the-title) instead of the title or the start button, in both modes.

### The test page

Run `npm run dev` and open `/loader-test.html` at the address it prints. The page
loads the village with its music and `items.json` behind a progress bar, then shows a
summary, or the error if something fails to load. It is not part of the production
build.

### The memory test page

This page checks that [leaving a map](#leaving-a-map) frees its GPU memory. Run
`npm run dev` and open `/memory-test.html` at the address it prints. To open it
from the tablet, on the same network, run this instead and use the network
address it prints:

```sh
npm run dev -- --host
```

The page makes the 3D models of the village's villagers, draws them once and calls
their `dispose()`, ten times over. It prints how many geometries and textures are left
on the GPU after each round. The textures are small ones in which three.js keeps the
places of a model's bones. The page does not test the `dispose()` of a map's scene. It
ends in `PASS` when round 10 leaves as many as round 1 and leaving has freed
textures, and otherwise in `FAIL`.

It is not part of the production build.

### The characters test page

This page shows every [character](#characters) that has a 3D model, without a map around
them. Run `npm run dev` and open `/characters-test.html` at the address it prints; the
[memory test page](#the-memory-test-page) says how to open it from the tablet. The 41
characters of [`roster.ts`](src/render/models/roster.ts) stand on flat grass in the light
of the village, with a row for each kind. The page scrolls in a window that is smaller
than the rows, and names everybody above them.

All of them play the same, one after the other: idle for 4 seconds with the usual face,
which ends with a blink, idle with the happy and with the closed face, and then walk,
swing, hurt and nap. After these 16 seconds they turn to the next side, so a round of all
four sides takes 64 seconds. The page names what plays now. A character without that
animation keeps idling: only the playable critters have swing, hurt and nap. The enemies
show their attacks [in another way](#how-an-enemy-shows-what-it-does), and so do the
[bosses](#how-a-boss-shows-what-it-does), which this page does not play.

| Setting           | What it does                                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- |
| `?kind=boss`      | Shows only that kind: `playable`, `villager`, `wild`, `enemy` or `boss`; anything else shows all of them         |
| `?coat=grey`      | Shows the 12 playable critters in another coat: `grey`, `pink` or `yellow`; anything else gives their first coat |
| `?hat=leaf_crown` | Puts that hat on everybody with a head: `glow_hat`, `grandmas_hat` or `leaf_crown`                               |
| `?emote=heart`    | Shows `sprites/emotes/heart.png` above everybody                                                                 |

`?dpr=` works as [in the game](#settings-in-the-url). A hat or an emote that does not
exist gives an error instead of the characters.

The page is not part of the production build.

### The art spike page

This page shows what characters cost, with the fox as the example: `FOX` in
[`playable.ts`](src/render/models/playable.ts), the same 3D model as in the game. Run
`npm run dev` and open `/art-spike.html` at the address it prints; the
[memory test page](#the-memory-test-page) says how to open it from the tablet. The foxes
walk on the spot in the village, in its light, seen from the angle and distance of the
[game's camera](#camera).

| Setting     | What it does                                                                              |
| ----------- | ----------------------------------------------------------------------------------------- |
| `?count=30` | Shows 30 foxes, spread over the picture; anything but a whole number from 1 to 30 gives 1 |

`?dpr=` works as [in the game](#settings-in-the-url).

The text in the corner changes at most twice a second. `Frame time` and `FPS` are averages
over the last half second, from one frame to the next. A browser draws no faster than the
screen shows, so on a screen of 60 Hz the frame time does not go below about 16.7 ms: show
more foxes to see what they cost. `Draw calls` and `Triangles` are for the whole picture,
with the village; the first reading includes drawing the shadows. To get the numbers of one
fox alone, subtract the reading with `?count=1` from the one with `?count=2`.

Every fox has a geometry of its own, as different characters on a map would have.

The page once compared this fox with the flat sprite.
[`docs/ART-DIRECTION.md`](../docs/ART-DIRECTION.md) has the decision that came out of it
and the numbers of both.

The page is not part of the production build.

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
[`src/rules/content/fields.ts`](src/rules/content/fields.ts). So far the game itself uses
only `parseMap`, `parseCharacter`, for [talking](#talking) and the quests `parseDialogue`,
`parseQuest`, `parseTable` and `parseCatalog`, for the [pots](#pots) `parsePotDrops`, for
the [fights](#fights) `parseEnemies` and `parseBossRewards`, and for the [wild
critters](#wild-critters-and-the-sticker-book), the companion that opens a gate and the
[sticker picker](#the-sticker-picker) `parseSpecies`; the tests use them all.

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
wherever a position goes from the map to the scene, and `toFloorPlan(point)` beside
it for the way back, so that the axes are decided in one place.

These custom properties are for 3D only. They are all optional, and v1 ignores them.
Four shipped maps have `height_area`s, listed below the table. The shipped maps do not use
`rotation`, `scale` or `model`:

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

The raised ground of the shipped maps:

- `village` and `meadow`: a bank of 0.5 on the cells at the edge of the map, except
  where a path leaves it. In `meadow` the two cells above and the two below the cave
  mouth are a rise of 1.5.
- `woods` and `bramble_thicket`: the solid cells with a `tree` in the `decor` layer are
  0.5, so the paths and the rooms lie lower than the forest.

A height does not block the way, so every raised cell must be solid in the `collision`
layer. These heights are starting values for the check on the tablet.

[`shippedMaps.test.ts`](tools/content/shippedMaps.test.ts) parses every map in
`../assets/maps` and compares their names with a list, so add a new map to that
list. It also expects that every raised cell is solid, that only the four maps above have
raised cells, in the places listed there, that no prop sets `rotation`, `scale` or
`model`, and that every prop has a [model](#props), except on the four test maps. Change
that test together with the maps.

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
  part sheet. It stops at the first one that is missing or broken, also at a map that is
  [broken in itself](#maps). `shippedMaps.test.ts` checks more of the maps.
- [`lint.ts`](tools/content/lint.ts) then checks that the files fit together. For example,
  a quest may only name items, villagers, critters, enemies and maps that exist, every
  villager on a map needs a 3D model, every critter needs a sticker image and a spawn zone
  of its habitat on some map, and every text must be in both Swedish and English. A boss in
  `bosses.json` must be in `BOSS_KINDS` in [`entity/boss.ts`](src/rules/entity/boss.ts), and
  the weapon it gives in `WEAPONS` in
  [`combat/weapons.ts`](src/rules/combat/weapons.ts). On a map, every warp must lead to a
  map and a spawn that exist, and every spawn, villager, enemy and boss must stand on open
  ground. It lists all the problems it finds.
- [`shippedContent.test.ts`](tools/content/shippedContent.test.ts) runs both on the real
  files. It also walks through the warps from the start of the village, and checks which
  maps the critter gets to before anything is opened and once [every way is open](#travel).
  Only the boss rooms and the test maps, which open with `?map=`, may be out of reach.
- [`playthrough.test.ts`](tools/content/playthrough.test.ts) plays all six quests in one
  game, from Mayor Owl's offer until The Sleepy Tree is done, with a save and a load on
  the way. It has no screen: it checks that the critter can walk to everything it needs at
  that moment, and tells the session that the fights and puzzles are won.
- [`artBudget.ts`](tools/content/artBudget.ts) checks that all the PNGs together
  take at most 64 000 000 bytes of memory once decoded.
- [`shippedModels.test.ts`](tools/content/shippedModels.test.ts) checks that every
  playable critter, villager, wild critter, enemy and boss of the data has a 3D model
  in [`roster.ts`](src/render/models/roster.ts), and that no other character has one.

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
after changing content. They notice mistakes that v2 does not, above all this one:

- **Two nodes with the same id in one dialogue file.** `JSON.parse` keeps only the
  last of them, so v2 never sees the first.

## Characters

The game draws your critter, the villagers, the enemies, the bosses and the wild critters as 3D
models, built in code from round primitives and moved as in v1. Each turns to the way it
faces, except that a boss always shows its face, as in v1. The art bible tells [how they
are built](../docs/ART-BIBLE.md#how-3d-characters-are-built), and
[`docs/ART-DIRECTION.md`](../docs/ART-DIRECTION.md) why.

| Folder                                      | What it does                                                                                                                            |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| [`src/rules/entity/`](src/rules/entity)     | Where a character is and which way it faces                                                                                             |
| [`src/rules/anim/`](src/rules/anim)         | Where each part is at a moment, from the character's bones and rig                                                                      |
| [`src/rules/avatar/`](src/rules/avatar)     | The playable species, their coats and their names                                                                                       |
| [`src/render/models/`](src/render/models)   | The 3D models, with every character by kind and id in `roster.ts`                                                                       |
| [`src/render/sprites/`](src/render/sprites) | The flat pictures of items, stickers, emotes and effects                                                                                |
| [`src/app/`](src/app)                       | `actors.ts` moves the critter, the villagers and the enemies on a map, `wildlife.ts` the wild critters and `companion.ts` the companion |

`main.ts` ties them together. On every [tick](#ticks-and-frames) it moves the actors, then
the wild critters and then the companion. On every frame it passes each one's place,
facing and whether it walks to its model's `update()`, which also advances the animations
by the ticks since the last frame. The player's model also gets what the critter does,
such as a swing, and the [enemies](#how-an-enemy-shows-what-it-does) and the
[bosses](#how-a-boss-shows-what-it-does) have a look of their own.

### How a character moves

[`src/rules/entity/`](src/rules/entity) holds how the player, the villagers, the enemies,
the bosses, the follower and the wild critters move, and picks what the player can
interact with. `createActors(map, rng)` in [`src/app/actors.ts`](src/app/actors.ts) puts
the player's critter, the villagers, the enemies and the bosses on a map, and on every tick
makes the critter do what the [controls](#controls) ask for. `createWildlife` in
[`src/app/wildlife.ts`](src/app/wildlife.ts) and `createCompanion` in
[`src/app/companion.ts`](src/app/companion.ts) do the same for the [wild critters and the
follower](#wild-critters-and-the-sticker-book).

**Units.** Positions, sizes and distances are in world units, like
[the maps](#maps), and speeds in world units per second. v1 measures them in world
pixels, 16 to a tile, so divide a length or speed from v1 by 16: its walking speed
of 72 is 4.5 here. Times are in seconds in both. Rigs, part sheets and
the `lift` of a character do keep world pixels; `WORLD_PIXELS_PER_UNIT` in
[`anim/pose.ts`](src/rules/anim/pose.ts) is that 16.

**Randomness.** Villagers and wild critters take a random source, an `Rng`, when they are
made, and what pots and enemies leave is rolled with one. Enemies and bosses choose nothing
at random. The game passes `Math.random`. A test passes `seededRng(seed)` from
[`src/rules/random.ts`](src/rules/random.ts), which gives the same numbers every time for
the same seed. Do not call `Math.random` in the rules themselves, because a test cannot
repeat its numbers.

**Walls.** `standingWalls(map)` in [`world/walls.ts`](src/rules/world/walls.ts) gives the
walls of a map as play starts. In play they come from the map's board instead,
`createBoard(map, start).walls` in [`world/board.ts`](src/rules/world/board.ts), because
puzzle pieces and gates move, open and close. Set them as the `walls` of the player, the
villagers, the enemies, the bosses and the wild critters; without them they walk through
everything. The `update()` of the player, of an enemy and of a boss also takes the area
its feet may not leave, which is `walkableArea(map)`. The follower needs neither, because
it only walks where the player has walked.

### How a character is built

A character is a `CharacterDescription`: its id, its bones, and `pieces()`, which makes its
parts. A piece is a round shape on one bone, in one colour of the palette. Most pieces come
from the **kit** in [`kit.ts`](src/render/models/kit.ts), which has balls, drops, ears,
tails, eyes, mouths, feet and the ground shadow, so a new character is mostly a list of
parts and colours.

`createCharacterModel` in [`characterModel.ts`](src/render/models/characterModel.ts)
merges the pieces into one mesh and moves its bones. The art bible lists
[the files and the steps](../docs/ART-BIBLE.md#how-3d-characters-are-built), and the
[triangle budget](../docs/ART-BIBLE.md#polygon-budgets) of each kind.

### Animations and faces

| Animation              | Who has it             | How it plays                                                               |
| ---------------------- | ---------------------- | -------------------------------------------------------------------------- |
| `idle`, with a blink   | Everybody              | While `walking` is false                                                   |
| `walk`                 | Everybody              | While `walking` is true; idle and walk blend into each other in 0.1 second |
| `swing`, `hurt`, `nap` | Every playable critter | While the state has an `action` with that name                             |

A playable critter gets its idle and walk from its rig in `../assets/data/rigs/`, the same
file that v1 uses. Pass it as `rig`, or the critter does not idle or walk. Everybody else
has no rig, and has the idle and the walk in its description. A character without the
animation that `action` names goes on with its idle or walk. Whoever sets an `action` also
counts its `seconds`; for the player's critter in the game that is `action()` of the actors.

In a swing a playable critter leans over and back. While it is hurt, it is squashed for a
moment and flashes white, and its hat too. In a nap it is lower and has its eyes closed. Of
the rigs only the fox's has these three. The other critters move the same way by
`CRITTER_ACTIONS` in [`critter.ts`](src/render/models/critter.ts), which is under `actions`
in their descriptions; a rig that has one of the three goes before it. v1 has only the
rigs, so there the other critters do not move for them.

The `face` in the state is `default`, `happy` or `closed`. In the game a defeated enemy has
the happy one, and so has a [boss](#how-a-boss-shows-what-it-does) that is hungry or a
friend. A boss that can be hit has the closed one, and everybody else the usual one. The
[characters test page](#the-characters-test-page) shows all of them.

### How an enemy shows what it does

An enemy has no `action`. Instead, `enemyLook` in
[`combat/look.ts`](src/rules/combat/look.ts) says how it differs from its idle and walk:

| When                 | What it looks like                                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| It winds up          | The slime squashes, the mushroom swells, and the thistle beast, the pinecone and the bee shake from side to side, 12 times a second |
| It attacks           | The slime stretches and is in the air                                                                                               |
| It has just been hit | It is white for 0.1 second                                                                                                          |
| It is defeated       | It looks happy while it runs off                                                                                                    |
| It sleeps            | It stands still with its eyes closed, and has a "Zzz" above it                                                                      |

[`enemyModels.ts`](src/app/enemyModels.ts) makes one model for each enemy marker of the map
and shows those whose enemy is there now. The "Zzz" is the [emote](#hats-emotes-and-effects)
`zzz`, which also shows that an enemy sleeps when it faces away. It costs one draw call
while it shows.

### How a boss shows what it does

`bossLook`, in the same file as `enemyLook`, does this for the [bosses](#the-bosses):

| When                                | What it looks like                                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------------- |
| It winds up to roll, scuttle or fly | It shakes from side to side, 12 times a second                                               |
| It winds up to spit                 | It swells                                                                                    |
| It rolls                            | It turns over and over                                                                       |
| It can be hit                       | It is squashed and still, with its eyes closed, and has a drop of sweat and a "Zzz" above it |
| It is hungry                        | It stands still and looks happy                                                              |
| It is a friend                      | The same, with a ring of six flowers around it                                               |

A hit does not make it white: the closed eyes, the sweat and the "Zzz" go away at once
instead, and the HUD shows one star less.

[`bossModels.ts`](src/app/bossModels.ts) makes one model for each boss marker of the map,
and [`bossPictures.ts`](src/render/models/bossPictures.ts) the pictures around it: `sweat`
and `zzz` from `sprites/emotes/`, and the middle of `flower_burst` from
`sprites/effects/`. The sweat and the "Zzz" cost one draw call each while they show, and
the flowers one together.

### Coats

A playable critter's fur can have other colours. Pass the coat when you make the model:

```ts
const model = createCharacterModel(describeCharacter("playable", "bunny"), {
  rig,
  coat: { species: "bunny", coatId: "grey" },
});
```

Every critter has a first coat of its own, and also `grey`, `pink` and `yellow`; they are
in [`coats.ts`](src/rules/avatar/coats.ts). Without a `coat`, or with one that does not
exist, it has its first one. A model keeps its coat, so make a new model to change it.

### Hats, emotes and effects

A model has a method for each. A hat is a small 3D model, taken by its id. An emote and
an effect are flat pictures: pass a texture from the asset loader. Pass `undefined` to
take any of them off again:

```ts
model.setHat("leaf_crown");
model.setEmote(await loader.loadImage("sprites/emotes/heart.png"));
model.setEffect(await loader.loadImage("sprites/effects/dust_puff.png"), 16);
model.setEmote(undefined);
```

| What   | Where it shows                                                                                     | Size in world pixels          |
| ------ | -------------------------------------------------------------------------------------------------- | ----------------------------- |
| Hat    | On the bone `head`, and moves with it; a character without that bone shows none                    | That of its model             |
| Emote  | Above the character, its top edge 10 world pixels over the character and its hat                   | 8 by 8                        |
| Effect | Flat on the ground with its middle at the feet, drawn over the character; `lift` does not raise it | A square of the size you pass |

The model never frees the textures, because characters share them. In the game the
player's critter wears the hat chosen in the [backpack](#the-backpack). A [wild
critter](#wild-critters-and-the-sticker-book) has the emote `heart` for a second when it
is befriended, and a rare one has the effect `hit_spark`, its sparkle, all the time. The
[characters test page](#the-characters-test-page) shows hats and emotes.

The two pictures are drawn like the [items on the map](#items-on-the-map), with
[`spriteGeometry.ts`](src/render/sprites/spriteGeometry.ts) and
[`spriteMesh.ts`](src/render/sprites/spriteMesh.ts). An emote and an item stand upright,
and a camera that looks down sees an upright thing too short, so they are stretched
upwards by 1 / cos(pitch) and show at the height they are drawn at.

### What a character costs

**One draw call** while it is in view, and no texture but a tiny one in which three.js
keeps the places of its bones. A hat, an emote and an effect cost one more draw call each
while they show.

Its triangles have [a budget for each kind](../docs/ART-BIBLE.md#polygon-budgets), which
`npm test` checks. Its code counts towards the [bundle size](#bundle-size), but little,
because characters share the kit: the 11 playable critters after the fox added 3 566 bytes
[together](../docs/ART-DIRECTION.md#the-bundle-with-more-critters).

### Adding a character

Every playable critter, villager, wild critter, enemy and boss in the game's data needs
a 3D model, or `npm test` fails. The game also does not start on a map with a villager, an
enemy or a boss that has none, and stops when the player travels to one.
[`docs/CONTENT.md`](../docs/CONTENT.md) lists what else each kind needs. For the model:

1. [Describe it](../docs/ART-BIBLE.md#how-3d-characters-are-built) in the file of its kind
   in [`src/render/models/`](src/render/models): `playable.ts`, `villagers.ts`,
   `wildCritters.ts`, `enemies.ts` or `bosses.ts`.
2. List it under its kind in [`roster.ts`](src/render/models/roster.ts).
3. Correct the number of characters in
   [`shippedModels.test.ts`](tools/content/shippedModels.test.ts). Add a villager to
   `villagerIds` in [`roster.test.ts`](src/render/models/roster.test.ts) too. That test
   finds the other kinds in the data, and checks the colours, the draw call and the
   triangles of each model.
4. Look at it on the [characters test page](#the-characters-test-page), which shows
   everybody in the roster.

A **playable critter** needs its drawing, part sheet, rig and names first; see
[A playable character](../docs/CONTENT.md#a-playable-character). Its description needs a
bone for each part that the rig names, and `actions: CRITTER_ACTIONS` unless the rig has
swing, hurt and nap. Also add its id to `SPECIES` in
[`avatar.ts`](src/rules/avatar/avatar.ts), and its first coat to `FIRST_COATS` in
[`coats.ts`](src/rules/avatar/coats.ts), with the colours that v1 has in `internal/avatar`.
Without the coat, the critter is orange like the fox, whatever its coat.

The tests find the new rig and part sheet by themselves. In the game, the player's
critter is the one in [the save](#saves); `describePlayer` in `roster.ts` picks its model
and its coat.

To **show a character** in the game, make a model of it, with its rig if it has one:

```ts
const rig = await loader.loadJson("data/rigs/fox.json");
const model = createCharacterModel(describeCharacter("playable", "fox"), {
  rig,
});
scene.add(model.object);
```

Call `model.update(state)` on every frame, and `model.dispose()` when [leaving the
map](#leaving-a-map). A character that `createActors` moves also needs its model in
`loadStage` in `stage.ts`, in the same order; the enemies and the bosses have theirs
already, by their markers on the map. For wild critters and the companion,
[`wildModels.ts`](src/render/world/wildModels.ts) makes and frees the models as they come
and go.

`CharacterState` in [`characterModel.ts`](src/render/models/characterModel.ts) says
what goes into the state.

## Folder layout

| Folder                | What belongs there                                                                                                                                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/rules/`          | The rules of the game, as plain TypeScript that can be tested without a page                                                                                                              |
| `src/render/`         | Drawing with three.js: scenes, cameras, lights and models                                                                                                                                 |
| `src/render/world/`   | The [3D world](#the-3d-world) of a map, and the models of its [wild critters](#wild-critters-and-the-sticker-book)                                                                        |
| `src/render/title/`   | The 3D [scene](#the-titles-scene) behind the title                                                                                                                                        |
| `src/render/sprites/` | The flat pictures of items, stickers, emotes and effects                                                                                                                                  |
| `src/render/models/`  | The 3D models of the [characters](#characters)                                                                                                                                            |
| `src/ui/`             | [UI layer](#the-ui-layer): HUD, screens such as the [title](#the-title) and the [mini-games](#befriending), [Sticker Book](#the-sticker-book), joystick, debug overlay, and `fadeView.ts` |
| `src/assets/`         | Loading maps, data, images and sound from [`../assets`](#assets)                                                                                                                          |
| `src/app/`            | The entry point, `main.ts`, and what it connects, such as `titleFlow.ts`, `stage.ts`, `travel.ts`, `wildlife.ts`, `fight.ts`, `befriend.ts`, `companion.ts` and `dayNight.ts`             |
| `src/app/input/`      | Listening to the page for the [controls](#controls)                                                                                                                                       |
| `src/app/save/`       | Keeping [saves](#saves) in the browser, and when the game saves                                                                                                                           |
| `src/sw/`             | The [service worker](#installing-and-offline-play) that stores the game for offline play                                                                                                  |
| `tools/`              | Scripts for development that are not part of the game                                                                                                                                     |
| `tools/content/`      | Reading and checking the [content data](#content-data) in the tests                                                                                                                       |
| `tools/pwa/`          | The Vite plugin that makes the build [installable](#installing-and-offline-play)                                                                                                          |

**`src/rules/` must not import three.js or anything from `src/render/`, `src/ui/`,
`src/app/` or `src/assets/`, and must not touch the DOM.** The other folders may import
from `src/rules/`. For example, `src/rules/entity/player.ts` says where the critter is,
`src/render/followCamera.ts` works out the camera's focus, the point it looks at, and
`src/app/main.ts` passes the position of the critter, of the villager who [talks](#talking) or
of a point [towards a boss](#the-camera-in-a-boss-fight) to the camera and moves the focus
on every tick and, on every frame, draws with a focus between the last two.

`npm run lint` enforces this with the `src/rules/**` block in
[`eslint.config.js`](eslint.config.js). It catches the DOM through the globals
`window`, `document`, `navigator` and `localStorage`; add others to that list
when they come up.

The folders in `src/rules/` have the names of the v1 packages in
[`../internal`](../internal) that they port, except for two. v1's
`internal/content` holds its lint, which is in `tools/content/` here, and what
`input/` ports is part of v1's `internal/engine`. `save/` ports `internal/save` and
also the slot loading of [`cmd/game/load.go`](../cmd/game/load.go).

| Folder in `src/rules/` | What it holds                                                                                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `geom/`                | Vectors and rectangles                                                                                                                                                            |
| `entity/`              | The player, villagers, enemies, bosses, the follower and wild critters                                                                                                            |
| `input/`               | The commands, and how each device gives them                                                                                                                                      |
| `i18n/`                | The texts in Swedish and English, and switching between them                                                                                                                      |
| `inventory/`           | The item catalog, and what the player carries                                                                                                                                     |
| `combat/`              | [Fights](#fights): enemies, the scripts of the [bosses](#the-bosses), petals, weapons, effects, and what pots and bosses give                                                     |
| `critter/`             | The critter species, when and where they [appear](#where-critters-appear), and Snack Time                                                                                         |
| `minigame/`            | A round of [Snack Time](#snack-time) and of [Follow the Bounce](#follow-the-bounce), and the rules of the latter                                                                  |
| `puzzle/`              | The order in which the steps of a [puzzle](#puzzle-pieces) solve it                                                                                                               |
| `quest/`               | The [quests](#quests), and where each one stands                                                                                                                                  |
| `guide/`               | The place on the map, or the way out of it, that a quest step leads to                                                                                                            |
| `dialogue/`            | The conversations with villagers, and stepping through one                                                                                                                        |
| `session/`             | The state of one playthrough, and what is saved of it                                                                                                                             |
| `ui/`                  | The rules of the [HUD](#the-hud) and the screens, such as the [backpack](#the-backpack), the [Sticker Book](#the-sticker-book) and the [sticker picker](#the-sticker-picker)      |
| `anim/`                | Part sheets, rigs, and posing a character's parts over time                                                                                                                       |
| `avatar/`              | The playable species, the coats and preset names on offer, and the typed name rule                                                                                                |
| `preset/`              | What each age preset turns on, such as easier enemies and the guide arrow                                                                                                         |
| `settings/`            | The player's choices for the device, such as sound and the controls                                                                                                               |
| `title/`               | The steps of the title: the save slots, and making a new critter                                                                                                                  |
| `world/`               | The maps, walls, [pots](#pots), tapped routes, puzzle pieces, gates, lights, where the camera looks [in a boss fight](#the-camera-in-a-boss-fight), and `transition.ts`: the fade |
| `save/`                | The [save](#saves) format, the save slots and the autosaver                                                                                                                       |
| `content/`             | The helper that the parsers read fields with                                                                                                                                      |
