# Critter Kingdom

A cosy adventure for children aged 5 to 9, seen from above. This repository
holds two versions of the game:

- **v1** is the 2D game, written in Go with
  [Ebitengine](https://ebitengine.org/). It runs in a browser on a tablet and
  as a desktop game. It has been frozen for new features since 23 December
  2026 and only gets bug fixes.
- **v2** is the rebuild in 3D, for the browser only, written in TypeScript with
  [three.js](https://threejs.org/). It lives in [`v2/`](v2/README.md), and new
  features go there. v1 stays playable beside it until v2 replaces it;
  the [decision log](docs/PLAN.md#9-decision-log) says when that is.

The two share no code, but both read the maps, data, art and sound in
`assets/`. How to add an item, a quest, a villager, a map, a critter, a
playable character, an enemy or a boss reward, mostly without touching code,
is in [docs/CONTENT.md](docs/CONTENT.md). The plan and the roadmap of v1, and
the decisions behind both versions, are in [docs/PLAN.md](docs/PLAN.md).

Status of v1: an early playable prototype. The game opens on a title screen
where a child continues with their critter or picks one of three slots and
makes a new one from twelve playable characters: a fox, a bunny, a hedgehog,
two horses, three dolls and four little monsters. The critter, built from
parts animated in code, starts in a small village, walks into a house and out
to the meadow, talks to the villagers and swings its stick at grumpy enemies.

Status of v2: playable from beginning to end, but not finished. It has every map,
quest and character of v1, but no sound yet, and nobody has checked it against
v1 by playing both. [docs/V2-PARITY.md](docs/V2-PARITY.md) compares the two, and
[v2/README.md](v2/README.md) describes v2.

## Getting started

Each version is built and run by itself: [v1](#running-v1) needs Go, and
[v2](#running-v2) needs Node.

### Running v1

v1 needs Go 1.25 or later and nothing else: no C compiler and no Node.
The exceptions are `make art`, which also needs Inkscape (see [Art](#art)),
and `make audio`, which also needs ffmpeg with libvorbis.

```sh
make run              # play on the desktop
make run TAGS=debug   # with the debug overlay (fps, memory, allocations per frame), F3 hides it
make run ARGS=-pad    # with the touch pad instead of tap-to-walk, for this run (Explorer only)
make run ARGS=-lang=en # in English instead of Swedish
make run ARGS='-map meadow'  # start on another map from assets/maps
make run ARGS='-map dark_test'  # start on the dark test map, lit by the lantern
make run ARGS='-map testroom'  # start in the test room with one of each enemy
make run ARGS='-map grubroom'  # the Grumbling Grub's boss room, to boss music; swing at it while it sulks
make run ARGS='-map bristleconeroom'  # the Bristlecone's boss room, to boss music; bump it into a wall
make run ARGS='-map crabroom'  # the Cranky Crab's boss room, to boss music; wait out its bubble spit
make run ARGS='-map queenroom'  # the Queen Grumblebee's boss room, to boss music; wait out her honey-blob spit
make run ARGS='-map puzzle_test'  # start on the puzzle test map, one room per puzzle
make run ARGS='-map glow_cave'  # start in the dark Glow Cave: five rooms, two that lock, a sunflower and the Grub
make run ARGS='-map gate_test'  # start on the gate test map: Snippers cut the bramble, Splash Boots wade the shallow water
make run ARGS='-preset little-explorer'  # play on Little Explorer and save it to the slot (default: the slot's saved preset, else ask)
make run ARGS=-peaceful  # every enemy sleeps and never attacks, for this run
make run ARGS=-arrow=on  # helper arrow to the next goal (default on for little-explorer only)
make run ARGS='-map testroom -peaceful'  # swing at sleeping enemies as test dummies
make run ARGS=-title=false  # skip the title, start in the world in save slot 1
make run ARGS='-title=false -slot 2'  # skip the title and play in save slot 2 (1 to 3)
make serve            # play in a browser at http://localhost:8080/web/
make test             # run the tests
make check            # what CI runs: gofmt, go mod tidy, vet and tests
make web              # build the browser bundle (main.wasm and assets.pack) into build/web, then make size
make size             # fail if build/web gzips to more than 15 MB
make art              # export changed drawings to PNG (needs Inkscape)
make artopt           # shrink the PNGs already in assets/ and web/icons/ (no Inkscape)
make audio            # render every sound to OGG in assets/audio (needs ffmpeg)
make                  # list every command
```

Without make, use `go run ./cmd/game` and `go tool wasmserve ./cmd/game`.
In the browser, add `?preset=little-explorer`, `?peaceful=1`, `?arrow=1`,
`?title=0` or `?title=0&slot=2` to the address for the same as
`-preset little-explorer`, `-peaceful`, `-arrow=on`, `-title=false` and
`-title=false -slot 2`.

The game starts on the title screen. Its language is the one given with
`-lang` or `?lang=` for that run (not remembered), else the one last chosen
with a flag on the title, else Swedish. `-title=false` and `?title=0` skip
the title and start straight in the world in the slot `-slot` or `?slot=`
names (slot 1 by default), with the critter saved in it, or the fox in its
orange coat when it holds none; the saved language still applies.

The helper arrow points from the edge of the screen towards the next goal,
and bobs over the goal once it is in view. It moves out from under the
tracker, the backpack button and the gear button, still pointing at the
goal. It is on for Little Explorer and off for Explorer; `-arrow=on` or `-arrow=off` (`?arrow=1` or `?arrow=0`)
turns it on or off whatever the preset. It shows for the top step of the
tracker when that step is to talk to someone, bring them something, go
somewhere or pick something up; when the goal is on another map it points
to the door or path that leads there. It hides while the backpack, the
settings, a dialogue or a celebration is open.

The touch pad and Peaceful mode are normally chosen in the game's settings
(see [Settings](#settings)). `-pad` and `-peaceful`, or `?pad=` and
`?peaceful=` in the address, override the stored choice for one run only and
do not change it: `-pad=false`, or any value other than `1` in the address,
turns the setting off for that run. Leave the flag out to use the stored
choice.

### Running v2

v2 needs Node 22.18 or later, and no Go. Start in the root folder:

```sh
cd v2
npm install   # once, and again when package.json changes
npm run dev   # then open the address it prints
npm test      # run the tests
```

The game opens on its title, where you go on with a critter or make a new one.
Add `?map=meadow` to the address to start on another map, `?lang=en` to play in
English, and `?title=0` to skip the title.
See [Getting started](v2/README.md#getting-started) in v2's README for more,
[Commands](v2/README.md#commands) for the build and the other commands, and
[Settings in the URL](v2/README.md#settings-in-the-url) for every setting.

The rest of this page is about v1, except where it names v2. For how v2 is
played, saved and built, read [its README](v2/README.md).

## Age presets

The game has two age presets, Little Explorer for 5 to 6 and Explorer for 7
to 9. The first time a save slot starts, a picker asks "Who is playing?"
with two big buttons, Little Explorer on the left and Explorer on the right.
Tap one, or move the highlight left or right and press paw. The world waits
under the picker, and it cannot be closed without a pick: Menu and taps
outside the buttons do nothing.

The pick is saved in the slot, so each slot has its own preset, and the next
start in that slot uses it without asking. A slot saved before presets
existed, or holding a saved value that is not a preset, gets the picker on
its next start. `-preset explorer` or `-preset little-explorer` on the
desktop, and `?preset=explorer` or `?preset=little-explorer` in the
browser, skip the picker and play on that preset; it replaces the slot's
saved preset at the next autosave. An unknown preset name gives Explorer,
which is then saved too. Until the title screen and settings screen arrive,
the start option is the only way to change a slot's preset.

| | Little Explorer | Explorer |
|---|---|---|
| Enemies | Gentler (`littleExplorer` in `assets/data/enemies.json`), and enemies marked `explorer_only` are left out | The base values, every enemy |
| Helper arrow | On | Off |
| Touch controls | Tap-to-walk, even with `-pad` or `?pad=1` | Left as they are: tap-to-walk, or the pad with `-pad` or `?pad=1` |
| Hints | More | Fewer |

`-arrow` and `?arrow=` still turn the helper arrow on or off whatever the
preset. The hint level is only recorded for now: no hint reads it yet.

## Saving

The game autosaves into one of three save slots and resumes that slot when
it starts again, so a reload carries on where you left off. Pick the slot
on the title: Continue plays the slot played last, and a filled slot plays
that slot. With the title skipped, `-slot 1`, `-slot 2` or `-slot 3` on the
desktop and `?slot=1` to `?slot=3` in the browser pick it; without one, or
with anything else, the game uses slot 1. With the title shown, `-slot` and
`?slot=` change nothing, and the game logs one line saying it ignored them.

It saves after every quest step, when a quest is accepted, when a new
sticker is unlocked, when the critter walks onto another map and when the
age preset is picked or given as a start option. A save holds the map,
where the critter stands, the quests, the inventory, the items already
picked up from the maps, the solved puzzles, the unlocked key doors and the
age preset. Time of day, petals, enemies, wild critters and the pieces of
unsolved puzzles are not saved.

The store keeps every record under a key. Desktop saves are JSON files
named `<key>.json` in `critterkingdom/saves` under the user config
directory; on Linux that is `~/.config/critterkingdom/saves`, on a Mac
`~/Library/Application Support/critterkingdom/saves`. The browser keeps
them in localStorage under `critterkingdom.save.<key>`, so clearing the
site's data deletes them.

| Key | Desktop file | What it holds |
|---|---|---|
| `slot1`, `slot2`, `slot3` | `slot1.json` to `slot3.json` | One save slot: the critter (name, species and coat id, such as `"species":"bunny","colour":"pink"`; empty for a slot first played with the title skipped) and, once the first autosave has run, the progress above |
| `settings` | `settings.json` | The device's choices, such as `{"version":1,"lang":"en","lastSlot":2}`: the language picked with a flag on the title (empty until one is) and the slot played last (0 for none) |
| `preferences` | `preferences.json` | The settings screen's choices: sound, read-aloud, controls and Peaceful mode (see [Settings](#settings)) |
| `slot1-broken` to `slot3-broken` | `slot1-broken.json` to `slot3-broken.json` | A byte-for-byte copy of a slot's save the game could not read, kept before it starts a new game in that slot |

A new critter made on the title is written to its slot, with no progress
yet, when its name is confirmed, before the world starts; its first autosave
adds the progress. Continue and a filled slot resume that slot's map, spot,
quests and inventory with its critter; a slot with a critter but no progress
starts a new game on the start map with that critter. Continue opens the
slot played last, or the first filled slot when that one is not filled, and
is not shown when no slot is filled.

`-map` still starts on the map you name, at its usual spawn point, but keeps
the slot's quests and inventory. A slot the title cannot read (a damaged
save, or one from a newer version of the game) is shown with a warning mark
and cannot be picked. When the slot a run starts in holds a save the game
cannot use (a damaged save, which only `-title=false` can start in, or a
save whose quests or items the game data refuses), it keeps a copy under
`slot<N>-broken` and starts a new game in the slot. A save from a newer
version is left alone, and a run started in it with `-title=false` does not
save at all.
When the store cannot be opened (private browsing, for example) the game
logs why and keeps saves in memory until it quits.

## Playing on a tablet during development

1. Run `make serve` on your computer.
2. Find the computer's address on the local network. On a Mac,
   `ipconfig getifaddr en0` prints it.
3. On a tablet on the same Wi-Fi, open `http://<address>:8080/web/`. Keep the
   trailing slash, because `/web/index.html` gets wasmserve's plain page
   instead of the game's.
4. Add `?pad=1` to the address to steer with a pad on the left half of the
   screen instead of tapping where to walk, for that run. To keep the pad,
   choose it in the settings instead (the gear button at the top left).
   Little Explorer starts in tap-to-walk either way.
5. Add `?lang=en` to play in English instead of Swedish, or both at once:
   `?pad=1&lang=en`. Without it the title's flags pick the language, and the
   game remembers the choice.
6. Add `?preset=little-explorer` or `?preset=explorer` to skip the preset
   picker and play on that preset, which is then saved to the slot (see
   [Age presets](#age-presets)), and `?peaceful=1` to put every enemy to
   sleep for that run, for example `?preset=little-explorer&peaceful=1`. An
   unknown preset name gives Explorer. Peaceful mode can also be turned on
   and off in the settings, which the tablet remembers.
7. Add `?arrow=1` or `?arrow=0` to show or hide the helper arrow whatever
   the preset.
8. Add `?title=0` to skip the title and start in the world, and with it
   `?slot=2` or `?slot=3` to play in another save slot; see
   [Saving](#saving).

Every reload rebuilds the game, so edit, save and reload the tablet.
`make serve` builds the game with its art and audio embedded, so it serves no
`assets.pack` and the page starts without one. The bundle from `make web`
embeds nothing and fetches `assets.pack` beside `main.wasm` instead (see
section 4.4 of [docs/PLAN.md](docs/PLAN.md)).

To read the frame rate and memory on the tablet, run `make serve TAGS=debug`
instead. It serves a debug build, whose overlay is shown from the start
(there is no F3 on a tablet). Its first line is the frame rate,
`fps 60  tps 60` when the game keeps up. Its second line,
`heap … MB  sys … MB  allocs/frame …`, is refreshed once a second:

- `heap` is the Go heap in use and `sys` all the memory Go has taken from
  the browser, in MB (millions of bytes). Keep `sys` under about 300 MB on
  an iPad.
- `allocs/frame` is the heap allocations per drawn frame over the last
  second (`-` until the second reading). The game's own steady frame
  allocates nothing; what it counts is the overlay rebuilding its text once
  a second and Ebitengine's own drawing. A number that grows with what is
  on screen points to a new per-frame allocation in the game.

Read them on the busiest maps: the village, whose south-west view holds the
most things to draw (42), and the meadow, the busiest map with wild critters
and enemies that move. The browser has no `-map`, so walk there: the meadow
is through the village. The overlay's `map` line names the map you are on. A room that cannot
hold 60 fps or keep memory under about 300 MB is worth an issue with its
name and readings.

## Controls

| Input | Move | Paw: talk, act, Snack Time, Follow the Bounce or swing | Backpack |
|---|---|---|---|
| Touch | Tap where to walk, or hold and lead the critter. It walks around anything in the way, and if you tap something solid or out of reach it walks as near as it can get. Tap a villager to walk up and talk, or tap an enemy to walk straight up to it and swing until it is defeated. With the pad chosen in the settings (or `?pad=1`), drag on the left half. | The paw button at the bottom right, shown after the first touch | The backpack button at the top right |
| Keyboard | Arrows or WASD | Space, Enter or E | Esc or Tab |
| Gamepad | Left stick or d-pad | A, the bottom face button | Start or Y |
| Mouse | Click where to walk, or hold and lead, the same as touch | | Click the backpack button at the top right |

On the title, tap or click a button, or step a highlight through the buttons
with Move and press it with Paw; the menu buttons (Esc, Tab, Start and Y)
step one screen back. "Type a name" asks for the name in the browser's own
text box (`window.prompt`), which brings up the on-screen keyboard on a
tablet; OK confirms the name and Cancel goes back to the preset names. On the
desktop, and in a browser page without `window.prompt`, it reads the
keyboard instead: Backspace takes a letter off, and
Enter or pressing the button again confirms the name. A name keeps at most
12 letters, and an empty one becomes Pip.

Paw talks to the villager in front of the critter, picks up the item in
front of it, or opens Snack Time, or Follow the Bounce for a species already
befriended, with the wild critter in front of it (see
[Wild critters](#wild-critters)). Otherwise it acts on the puzzle piece in
front of it: it pushes a block one cell, lights a mushroom, lifts a pot to
carry over its head, or opens a key door by using up a key the critter has
picked up. Otherwise it
opens the sticker picker for the wall slot in front of it (see
[Maps](#maps)), or else
sleeps in the bed in front of it, which turns day into night and back, the
night tint softly fading in or out over 0.4 seconds rather than snapping. With
none of these in front it swings the stick down, up or to the side, turning
toward the nearest enemy a little ahead of it. Once the critter has the
Sparkle Wand, the Cranky Crab's reward, it swings the wand instead, with a
soft rising chime, and the swing shoots a slow sparkle that flies ahead and
hits the first enemy or boss it meets, even one out of the stick's reach. A
swing never hits a villager. While the critter carries a pot, the paw always throws it the way
the critter faces, and the pot breaks where it lands. Walking straight into
a block for a moment (0.3 seconds), with the stick, the keys or a held
finger, also pushes it one cell, and again after each further moment, but
not while carrying a pot. Walking onto a step tile presses it, and walking
onto what a lifted pot hid picks it up.

A swing that lands on an enemy flashes it white with a pop of little dots, a
soft pop sound and a short pause, and a defeated enemy poofs into flowers
and hearts and runs off smiling. When the critter loses a petal it blinks
white with a pop and a soft "oof". Hits never flash red or shake the
screen.

Rewards sparkle too: an item the critter picks up sends out a ring of
sparkles where it lay, and a heart from a pot sends up little hearts. A boss
that is fed, and a wild critter befriended in Snack Time or cheered by a
Follow the Bounce win, get hearts and sparkles in the world; for the wild
critter they play as the mini-game closes.
Walking through a warp to another map, and sleeping in a bed, dissolve the
old picture into the new one over 0.4 seconds instead of cutting; the map
and the time of day still change straight away, and the buttons and the
quest tracker stay put. Nothing in the game fills the screen with white or
red, strobes or shakes it: the only white flashes are the hit enemy and the
blinking critter themselves.

The backpack opens on its quest page: one row per quest you have started,
with a picture for each step and a checkmark on each step done. The same
menu button, its close button or a tap outside it closes it again. While
you play, the top left, below the gear button, shows the step to do next of
each quest underway, as a picture with a count such as 2/5 when the step
needs more than one.
A step that asks you to bring items to a villager, such as the three planks
for the Beaver Woodcutter, is done by talking to that villager while holding
all of them: they are handed over at once, and with fewer nothing is.
When you finish a quest, a fanfare plays and confetti falls over the
giver's happy face and your reward; tap or paw after a moment to go on.

The gear button in the top-left corner opens the settings, with a tap or a
click. It is the only way in: Esc, Tab, Start and Y open the backpack. In a
debug build, F3 shows and hides the overlay.

## Settings

The settings screen has four big picture buttons and no text. Tap or click a
button to switch it, or move left and right with the arrows, WASD, stick or
d-pad to highlight one and press paw to switch it. A setting that is on is
bright with a green check; one that is off is grey with a red slash. The
controls button always shows the picture of the current choice. Sound,
controls and Peaceful mode change the game at once:

| Button | Picture | What it does | Default |
|---|---|---|---|
| Sound | A speaker | Off silences the music and every sound effect; on brings the music back where it is | On |
| Read-aloud | A speech bubble | Nothing yet; it will turn reading the text aloud on and off | On |
| Controls | A joystick (pad) or a finger tapping (tap) | Switches between tap-to-walk and the touch pad on the left half of the screen | Tap |
| Peaceful mode | A sleeping face | On puts every enemy on the current map to sleep at once, and enemies on later maps appear asleep; off wakes the sleeping ones, and later enemies appear awake. On also makes a boss still fighting on the current map hungry where it stands, so one paw befriends it; off leaves a hungry boss hungry until the critter comes back or naps | Off |

The read-aloud button is only a stored switch: it changes nothing until
issue #44 lands.

The close button (a red cross), Esc, Tab, Start, Y or a tap outside the
panel closes the screen. The game stores the settings at every change and
loads them at start, so they survive a reload. They belong to the device,
not to a save slot: in the browser they are kept in localStorage under
`critterkingdom.save.preferences`, and on the desktop in `preferences.json` in
`critterkingdom/saves` in the user's config folder. If they cannot be read,
the game starts with the defaults; if they cannot be stored, as in some
private browsing windows, the choices last until the game closes.

## Maps

The maps are made in [Tiled](https://www.mapeditor.org/) and saved as JSON
in `assets/maps/`, one `.tmj` file per map. Section 6 of
[docs/PLAN.md](docs/PLAN.md) lists the layers they use.

Both versions read the same maps. This section lists the objects and their
properties, and says how v1 shows them. The properties `height`, `rotation`,
`scale` and `model` change only how v2 shows a map, and v1 ignores them: they
are under [A map](docs/CONTENT.md#a-map) in the content guide, which also says
what v2 does not show yet.

Wild critters appear in `spawn_zone` objects. A spawn zone is a rectangle in
the `objects` layer with these custom properties:

| Property | Type | Needed | Meaning |
|---|---|---|---|
| `habitat` | string | yes | Which critters appear here: those in `assets/critters.json` with the same `habitat`, for example `pond`, `meadow`, `woods`, `beach` or `cave` |
| `max` | int | no, 3 | How many critters the zone holds at once, at least 1 |
| `respawn_s` | float | no, 60 | Seconds a freed place waits before a new critter fills it, at least 0 |

The object's name is the zone's id. A zone without a name is called
`zone-<object id>`, and two zones on one map may not share a name. Critters
appear on open ground inside the zone and stay in it as they hop about. A
zone without area or without `habitat`, or with a bad `max` or `respawn_s`,
stops the map from loading. `make test` also checks the zones on the real
maps: each zone has to lie inside its map, keep clear of warps and player
spawns, have open ground you can walk to, and have a habitat that at least
one species in `critters.json` lives in by day.

Enemies stand on `enemy` point objects in the `objects` layer, with these
custom properties:

| Property | Type | Needed | Meaning |
|---|---|---|---|
| `enemy` | string | yes | Which enemy stands here: an `id` from `assets/data/enemies.json`, for example `sulky_slime` |
| `explorer_only` | bool | no, false | Leave this enemy out on Little Explorer, so rooms hold fewer enemies for younger players |

An enemy object without `enemy` stops the map from loading. On Explorer
every enemy object appears; on Little Explorer those with `explorer_only`
set to true are left out, at the start, after a warp and after a nap. After
a nap the enemies of a cleared room (see below) do not come back either.

A room is a rectangle of type `room` in the `objects` layer. Its name is the
room's id, which is required and may not be used by another room on the same
map. One custom property:

| Property | Type | Needed | Meaning |
|---|---|---|---|
| `locks_doors` | bool | no, false | Lock the room's doors while any of its enemies is undefeated |

The enemies of a room are those standing on `enemy` objects inside its
rectangle; an enemy inside two rooms belongs to the first in the layer. A
room is cleared when every one of its enemies is defeated. A room with
`locks_doors` locks its doors, with the `room_lock` chime, as soon as the
critter is wholly inside it and clear of its doors, and opens them, with the
`room_unlock` chime, once the last of its enemies is defeated. A room with
no enemies never locks, for example on Little Explorer when all its enemies
are `explorer_only`, and in Peaceful mode no room locks at all. A cleared
room stays open, and stays cleared through a nap, so its enemies do not come
back. A nap in a locked room opens its doors without a chime and brings its
enemies back, and the room locks again when the critter walks back in.
Leaving the map and coming back resets every room: its enemies are back and
it locks again.

A door is a rectangle of type `room_door` in the `objects` layer, with a
string property `room` naming a room of the same map that has `locks_doors`.
A room may have several doors, and a door may come before its room in the
layer. While the room is locked, every tile the door covers is solid to the
critter, to enemies and to tap-to-walk. The game draws it as a locked or
open door filling its rectangle.

A checkpoint is a rectangle of type `checkpoint` in the `objects` layer,
drawn as a sunflower one tile wide and two tiles tall standing on the middle
of its bottom edge. When the critter's feet step inside it, the critter
wakes from a nap at its centre instead of at the spot where it came onto the
map. A newer checkpoint replaces the older one, and leaving the map forgets
it, so a nap wakes at the entrance until the critter touches a checkpoint on
the current map.

A room without a name, with a name already used, or without area; a door
without area or without `room`, or naming a room that does not exist or has
no `locks_doors`; and a checkpoint without area all stop the map from
loading.

Puzzle pieces are objects in the `objects` layer too. A piece stands on the
cell under the middle of its rectangle; a door and shallow water cover every
cell their rectangle touches. Pieces of one puzzle share the same `puzzle`
id, and a door with that id opens when the puzzle is solved. These are the types and
their custom properties:

| Type | Properties | What it is |
|---|---|---|
| `push_block` | `puzzle` (string, optional) | A block the critter pushes one cell at a time. It stops at a wall, the map's edge, another block, a mushroom, a standing pot, a closed door, a standing bramble or shallow water the critter cannot wade yet, and it may stand on a switch or a step tile. With `puzzle`, it starts on that puzzle's switches when the puzzle is already solved |
| `flower_switch` | `puzzle` (string) | Pressed while a block stands on it. The puzzle is solved when all its switches are pressed at once, and stays solved |
| `mushroom` | `puzzle` (string), `order` (int), `colour` (string: `red`, `blue`, `yellow`, `green` or `purple`) | Lit by the paw. Lit in `order` it solves the puzzle. A wrong one puts out every mushroom of the puzzle, unless it is the first in the `order`: then it stays lit as the start of a new try |
| `painting` | `puzzle` (string) | Shows the colours of its puzzle's mushrooms from left to right in `order` |
| `step_tile` | `puzzle` (string), `order` (int) | Pressed by walking onto it, drawn with as many dots as its `order`. Pressed in `order` it solves the puzzle. A wrong one lets up every tile of the puzzle, unless it is the first in the `order`: then it stays pressed as the start of a new try |
| `pot` | `holds` (string, optional: `heart` or an item id) | Lifted by the paw and thrown with the next paw. What it hides is left on its cell; a heart restores one petal. A pot without `holds` rolls the shared drop table in `assets/data/pots.json` when it is lifted and leaves what it rolls on its cell |
| `door` | `key` (bool) or `puzzle` (string) | Closes off the cells it covers. A `key` door opens when the critter paws it with a `key` picked up, and uses the key up; a `puzzle` door opens when its puzzle is solved |
| `bramble` | none | A gate on its cell. The critter cuts it by pawing it while carrying the `snippers` (or any item with the `cut_bramble` ability), which are not used up, and a cut bramble stays cut |
| `shallow_water` | none | A gate on every cell it covers. It is open whenever the critter carries the `splash_boots` (or any item with the `wade` ability): from entering the map, and from the tick they are picked up. Once open it does not close while the critter is on the map |

Blocks, mushrooms, standing pots, closed doors, standing brambles and shallow
water the critter cannot wade yet are solid; switches, step tiles, paintings,
open doors, cut brambles and waded water are not. The map stops loading,
with an error naming the object id, when a piece lies outside the map; a
`flower_switch`, `mushroom`,
`painting` or `step_tile` has no `puzzle`; an `order` is not a whole number of
at least 1, or the orders of one puzzle repeat or skip a number; a `mushroom`
has no known `colour` or one already used in its puzzle; one puzzle mixes
switches, mushrooms and step tiles; a `push_block`'s puzzle has no switch; a
`painting`'s puzzle has no mushroom; a `shallow_water` has no area; a
`door` has no area, has both or
neither of `key` and `puzzle`, or names a puzzle no switch, mushroom or step
tile has; or two solid pieces share a cell. `make test` also checks the real
maps: each pot's `holds`, if set, is `heart` or an item in
`assets/data/items.json` (a pot without one rolls `pots.json`), and no
piece stands on a solid cell of the collision layer or on a player spawn.

A gate is a rectangle of type `gate` in the `objects` layer that blocks the
way until the game says it is open, with these custom properties:

| Property | Type | Needed | Meaning |
|---|---|---|---|
| `needs` | string | yes | What opens it: `light` opens for a companion that lights the dark (the firefly) or a `lantern` (or any item with the `light` ability) in the inventory; `quest` opens once the quest named by `quest` is done |
| `quest` | string | with `needs: quest` | The id of the quest whose end opens the gate |

While closed, every tile the gate covers is solid, and the game draws a
rock pile (`light`) or a broken bridge (`quest`) over it, with a lantern or
a plank above it to show what opens it. The game asks again every moment,
so a gate opens or closes as soon as the companion changes or the quest is
done, but it never closes while the critter stands in it. A gate without
area, with any other `needs`, or with `needs: quest` and no `quest` stops
the map from loading. On the meadow a `light` gate closes the way into
`glow_cave`, and a `quest` gate for `fix_bridge` the bridge to `woods`.

Solved puzzles, opened key doors and collected keys are remembered, and kept
in the save. A puzzle that is not solved yet, and every pot, starts over
each time the critter enters the map or wakes from a nap, so a block pushed
into a corner comes back. The `puzzle_test` map has one room of each:
a block and a switch, three mushrooms and a painting, step tiles, three
pots (one hides the key, one a heart, and one without `holds` rolls
`pots.json`), and a room behind a key door.

Brambles and shallow water are gates for the gating items. A bramble blocks
the way until the critter paws it with the Snippers, and a cut bramble is
remembered and kept in the save like an opened key door. Shallow water blocks
the way until the critter carries the Splash Boots; it needs no saved state,
since the boots are never used up. The `gate_test` map has a hall with the
Snippers and the Splash Boots in it and two passages out of it, one closed by
a bramble and one by shallow water, each leading to a room. For now the items
lie only on `gate_test`, they show a placeholder star instead of an icon, and
shallow water is a flat light-blue placeholder drawn in code.

A wall slot is a rectangle of type `wall_slot` in the `objects` layer: a
place on a wall where the player can put up a sticker. It has no custom
properties. It must be exactly one tile in size and lie on one cell of the
map, and it hangs above a walkable cell: the critter stands on the cell
below the slot and paws up at it. A paw reaches a slot in front of the
critter the way it reaches the bed, aiming at the point of the slot nearest
the critter's feet; villagers, items, wild critters, a hungry boss and
puzzle pieces in reach come first, and the slot comes before the bed. The
game draws an empty slot as a faint dashed square and a decorated one with
its sticker, and the stickers put up are kept in the save. A wall slot of
another size, or not lying on a cell inside the map, stops the map from
loading, and `make test` checks that the cell below every slot on the real
maps is open ground that can be walked to from the map's first spawn. The
house has four slots on its back wall.

In a debug build (`make run TAGS=debug`) the overlay outlines every spawn
zone of the current map in red, next to the outline of where you may walk,
and counts the wild critters present.

## Wild critters

Walk up to a wild critter of a species you have not befriended yet and
press paw in front of it to open Snack Time:
the world pauses and three big snack icons appear, with the critter's name
above them and a row of three dots for the tries left. Tap a snack to offer
it, or move the highlight left and right and press paw. The right snack is
the one the species `likes` in `assets/critters.json`: hearts rise, the
critter is befriended and its sticker is unlocked. A wrong snack makes it
giggle and empties one dot, and you pick again from all three. After three
wrong snacks it hops off: it leaves the map, and its place in the spawn zone
fills again after the zone's `respawn_s`. Snack Time takes nothing from the
backpack.

Pawing a wild critter of a species whose sticker you already hold opens
Follow the Bounce instead of Snack Time. Three flowers, red, yellow and blue,
stand under the critter's name, each with its own note. They bounce one after
another in a three-step order, and a flower may come up more than once; then
tap them, or move the highlight and press paw, in the same order. A wrong
flower wobbles and the same order is shown again, as often as it takes, with
no time limit. Menu leaves the game. A win brings hearts, in the game and on
the critter in the world, and nothing else: no item and no new sticker. A
mistake or leaving takes nothing, and the critter stays on the map. A win
still counts as befriending the species for a quest that asks for it.

## Art

This section is about the 2D art. The 3D models of v2 are built in code; see
[3D art for v2](docs/ART-BIBLE.md#3d-art-for-v2) in the Art Bible.

Some effects and map elements are still drawn in code with smooth shapes at
full screen resolution. Exported art is drawn in
[Inkscape](https://inkscape.org/) and exported to PNG at 8 px per world pixel
by `make art`;
[docs/ART-BIBLE.md](docs/ART-BIBLE.md) sets the palette, sizes and shape rules,
and section 6 of [docs/PLAN.md](docs/PLAN.md) has the asset pipeline plan.

`make art` runs Inkscape 1.x's command line on every drawing that changed
since its last export:

- Characters go in `assets-src/sprites/critters/`, `npcs/` or `enemies/`, one
  file per character, for example `assets-src/sprites/critters/fox.svg`. Each
  part is an object with an id named `<view>_<part>`, where the view is
  `down`, `up` or `side` (`down_head`, `down_ear_left`). A tiny circle named
  `<view>_<part>_pivot` marks where a part turns, and one named `<view>_feet`
  marks the feet. Every part becomes its own PNG in
  `assets/sprites/critters/fox/`, next to `fox.json`, which says where each
  part sits and turns. Only give whole parts a `<view>_` id: a named object
  inside a part, such as `down_head_shine`, is exported as a part of its own.
  Draw the `side` view facing right; the game mirrors it about the feet for
  a character facing left.
- Every other drawing under `assets-src/sprites/` (props, decor, effects, ui,
  emotes, stickers, portraits) and `assets-src/tiles/` is exported whole, as
  one PNG of its page at the same path under `assets/`.

The exported drawings are in the repository. The Art Bible's
[Characters, stickers and portraits](docs/ART-BIBLE.md#characters-stickers-and-portraits)
section lists every character drawing and what a human checks after
exporting.

Characters are built from parts that the game moves in code, not from drawn
frames. The twelve playable characters, villagers, enemies, boss and wild
critters use exported parts (the nine characters added after the fox, bunny
and hedgehog still use placeholder exports until `make art` runs, see the Art
Bible's [Playable critters](docs/ART-BIBLE.md#playable-critters)); villagers
also have dialogue portraits. The existing maps use exported ground tiles,
decor and props where matching art exists. Dialogue panels and buttons, touch
controls, boss stars, item icons and the talk indicator use exported UI art.
The stick swing, flower and sparkle effects and the Grub's sweat emote also
use exported art. Unmatched graphics such as the Grub's projectiles, map roofs
and doors, and the dialogue close cross are still drawn in code, as are
dynamic lighting and shadows. Replaced character, scenery and interface
artwork requires its PNGs; the old shape fallbacks are removed.

The player critter's coat is not drawn separately: each species' PNGs are
drawn in its first coat (the fox orange, the bunny cream, the hedgehog brown,
and so on; a doll's coat is her outfit), and for another coat picked on the
title (grey, pink or yellow) the game recolours the fur parts' images once,
when it loads them. A fur pixel on the blend from the art's fur colour to its
outline colour becomes the same blend of the coat's fur and outline colours,
keeping its alpha; every other pixel, such as the eyes, a cream belly or the
hedgehog's dark spines, keeps its colour. The fur parts are `body`, `head`,
the ears, `tail`, the feet and `spines`; the eyes, muzzle and nose are never
recoloured. The title's critter pictures use the same recoloured images. The
coats are listed in `internal/avatar`.

A character's own data file, `assets/data/rigs/<id>.json`, picks its motions,
sizes and speeds. The twelve playable species are listed in
`internal/avatar`; making another one selectable needs a drawing, a rig, a
part sheet, names and an entry there (see
[A playable character](docs/CONTENT.md#a-playable-character)). The rig's
`sprite` names the part sheet (`"critters/fox"` reads
`sprites/critters/fox/fox.json`), and its `animations` have an `idle` and a
`walk` list. Each entry is a shared motion with `parts` (the part names it
moves, in every view that has them; none means the whole character),
`period` (seconds), `phase` (a fraction of a period) and:

- `breathe`: squashes its parts about their pivots, taller and thinner, then
  shorter and wider; `size` is the scale fraction.
- `blink`: closes its parts for the last `duration` seconds of each period.
- `bob`: lifts its parts smoothly by up to `size` world pixels once per
  period.
- `patter`: lifts its parts by up to `size` world pixels for the first half
  of each period and rests them for the second half.
- `wiggle`: turns its parts about their pivots by up to `size` degrees each
  way.

The game plays idle while the critter stands and walk while it moves, and
blends between the two over a tenth of a second.

A drawing is exported again when its SVG is newer than its JSON or PNG;
`make art ART_ARGS=-force` exports everything. If Inkscape is not on your
`PATH`, give its path, for example on a Mac
`make art INKSCAPE=/Applications/Inkscape.app/Contents/MacOS/inkscape`.

Every PNG `make art` exports is reduced to 256 colours and compressed as
tightly as it goes, which keeps the browser download small; its size, shape
and transparency never change. A PNG whose path is listed in
`tools/art/lossless.txt` (one path or glob per line, relative to `assets/`)
keeps every colour instead. `make artopt` does the same to the PNGs already
in `assets/`, and keeps every colour of the install icons in `web/icons/`,
without Inkscape: it rewrites only the PNGs that get smaller and prints the
files changed and the bytes saved.

## Licence

The code is under the MIT licence in [LICENSE](LICENSE). Fonts and other
assets keep their own licences, listed in [docs/CREDITS.md](docs/CREDITS.md).
