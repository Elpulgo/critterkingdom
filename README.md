# Critter Kingdom

A cosy top-down adventure for children aged 5 to 9, written in Go with
[Ebitengine](https://ebitengine.org/). It runs in a browser on a tablet and as
a desktop game. The plan, the roadmap and the reasons behind them are in
[docs/PLAN.md](docs/PLAN.md).

Status: an early playable prototype. A fox, built from parts animated in
code, starts in a small village, walks into a
house and out to the meadow, talks to the villagers and swings its stick at
grumpy enemies.

## Getting started

You need Go 1.25 or later and nothing else: no C compiler and no Node.
The exceptions are `make art`, which also needs Inkscape (see [Art](#art)),
and `make audio`, which also needs ffmpeg with libvorbis.

```sh
make run              # play on the desktop
make run TAGS=debug   # with the debug overlay, F3 hides it
make run ARGS=-pad    # with the touch pad instead of tap-to-walk, for this run
make run ARGS=-lang=en # in English instead of Swedish
make run ARGS='-map meadow'  # start on another map from assets/maps
make run ARGS='-map dark_test'  # start on the dark test map, lit by the lantern
make run ARGS='-map testroom'  # start in the test room with one of each enemy
make run ARGS='-map grubroom'  # the Grumbling Grub's boss room, to boss music; swing at it while it sulks
make run ARGS='-map puzzle_test'  # start on the puzzle test map, one room per puzzle
make run ARGS='-preset little-explorer'  # gentler, fewer enemies (default explorer)
make run ARGS=-peaceful  # every enemy sleeps and never attacks, for this run
make run ARGS=-arrow=on  # helper arrow to the next goal (default on for little-explorer only)
make run ARGS='-map testroom -peaceful'  # swing at sleeping enemies as test dummies
make run ARGS='-slot 2'  # play in save slot 2 (1 to 3, default 1)
make serve            # play in a browser at http://localhost:8080/web/
make test             # run the tests
make check            # what CI runs: gofmt, go mod tidy, vet and tests
make web              # build the browser bundle into build/web
make art              # export changed drawings to PNG (needs Inkscape)
make audio            # render every sound to OGG in assets/audio (needs ffmpeg)
make                  # list every command
```

Without make, use `go run ./cmd/game` and `go tool wasmserve ./cmd/game`.
In the browser, add `?preset=little-explorer`, `?peaceful=1`, `?arrow=1`
or `?slot=2` to the address for the same as `-preset little-explorer`,
`-peaceful`, `-arrow=on` and `-slot 2`.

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

## Saving

The game autosaves into one of three save slots and resumes that slot when
it starts again, so a reload carries on where you left off. Pick the slot
with `-slot 1`, `-slot 2` or `-slot 3` on the desktop and `?slot=1` to
`?slot=3` in the browser; without one, or with anything else, the game uses
slot 1. There is no slot picker or "Continue" button yet: they come with the
title screen.

It saves after every quest step, when a quest is accepted, when a new
sticker is unlocked and when the critter walks onto another map. A save
holds the map, where the critter stands, the quests, the inventory, the
items already picked up from the maps, the solved puzzles and the unlocked
key doors. Time of day, petals, enemies, wild critters and the pieces of
unsolved puzzles are not saved.

Desktop saves are JSON files in `critterkingdom/saves` under the user
config directory, one per slot (`slot1.json` to `slot3.json`); on Linux that
is `~/.config/critterkingdom/saves`, on a Mac
`~/Library/Application Support/critterkingdom/saves`. The browser keeps
them in localStorage under `critterkingdom.save.slot1` to
`critterkingdom.save.slot3`, so clearing the site's data deletes them.

`-map` still starts on the map you name, at its usual spawn point, but keeps
the slot's quests and inventory. If a slot holds a save the game cannot
read, it keeps a copy under `slot<N>-broken` (`slot1-broken.json`, or
`critterkingdom.save.slot1-broken`) and starts a new game in the slot. A
save from a newer version of the game is left alone, and that run does not
save at all.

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
5. Add `?lang=en` to play in English instead of Swedish, or both at once:
   `?pad=1&lang=en`.
6. Add `?preset=little-explorer` for the gentler Little Explorer enemies
   and the helper arrow, and `?peaceful=1` to put every enemy to sleep for
   that run, for example `?preset=little-explorer&peaceful=1`. An unknown
   preset name keeps Explorer. Peaceful mode can also be turned on and off
   in the settings, which the tablet remembers.
7. Add `?arrow=1` or `?arrow=0` to show or hide the helper arrow whatever
   the preset.
8. Add `?slot=2` or `?slot=3` to play in another save slot; see
   [Saving](#saving).

Every reload rebuilds the game, so edit, save and reload the tablet.

## Controls

| Input | Move | Paw: talk, act, Snack Time or swing | Backpack |
|---|---|---|---|
| Touch | Tap where to walk, or hold and lead the critter. It walks around anything in the way, and if you tap something solid or out of reach it walks as near as it can get. Tap a villager to walk up and talk, or tap an enemy to walk straight up to it and swing until it is defeated. With the pad chosen in the settings (or `?pad=1`), drag on the left half. | The paw button at the bottom right, shown after the first touch | The backpack button at the top right |
| Keyboard | Arrows or WASD | Space, Enter or E | Esc or Tab |
| Gamepad | Left stick or d-pad | A, the bottom face button | Start or Y |
| Mouse | Click where to walk, or hold and lead, the same as touch | | Click the backpack button at the top right |

Paw talks to the villager in front of the critter, picks up the item in
front of it, or opens Snack Time with the wild critter in front of it (see
[Wild critters](#wild-critters)). Otherwise it acts on the puzzle piece in
front of it: it pushes a block one cell, lights a mushroom, lifts a pot to
carry over its head, or opens a key door by using up a key the critter has
picked up. Otherwise it
sleeps in the bed in front of it, which turns day into night and back. With
none of these in front it swings the stick down, up or to the side, turning
toward the nearest enemy a little ahead of it. A swing never hits a
villager. While the critter carries a pot, the paw always throws it the way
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

The backpack opens on its quest page: one row per quest you have started,
with a picture for each step and a checkmark on each step done. The same
menu button, its close button or a tap outside it closes it again. While
you play, the top left, below the gear button, shows the step to do next of
each quest underway, as a picture with a count such as 2/5 when the step
needs more than one.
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
`critterkingdom.save.settings`, and on the desktop in `settings.json` in
`critterkingdom/saves` in the user's config folder. If they cannot be read,
the game starts with the defaults; if they cannot be stored, as in some
private browsing windows, the choices last until the game closes.

## Maps

The maps are made in [Tiled](https://www.mapeditor.org/) and saved as JSON
in `assets/maps/`, one `.tmj` file per map. Section 6 of
[docs/PLAN.md](docs/PLAN.md) lists the layers they use.

Wild critters appear in `spawn_zone` objects. A spawn zone is a rectangle in
the `objects` layer with these custom properties:

| Property | Type | Needed | Meaning |
|---|---|---|---|
| `habitat` | string | yes | Which critters appear here: those in `assets/critters.json` with the same `habitat`, for example `pond` or `meadow` |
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
cell under the middle of its rectangle; a door covers every cell its
rectangle touches. Pieces of one puzzle share the same `puzzle` id, and a
door with that id opens when the puzzle is solved. These are the types and
their custom properties:

| Type | Properties | What it is |
|---|---|---|
| `push_block` | `puzzle` (string, optional) | A block the critter pushes one cell at a time. It stops at a wall, the map's edge, another block, a mushroom, a standing pot or a closed door, and it may stand on a switch or a step tile. With `puzzle`, it starts on that puzzle's switches when the puzzle is already solved |
| `flower_switch` | `puzzle` (string) | Pressed while a block stands on it. The puzzle is solved when all its switches are pressed at once, and stays solved |
| `mushroom` | `puzzle` (string), `order` (int), `colour` (string: `red`, `blue`, `yellow`, `green` or `purple`) | Lit by the paw. Lit in `order` it solves the puzzle. A wrong one puts out every mushroom of the puzzle, unless it is the first in the `order`: then it stays lit as the start of a new try |
| `painting` | `puzzle` (string) | Shows the colours of its puzzle's mushrooms from left to right in `order` |
| `step_tile` | `puzzle` (string), `order` (int) | Pressed by walking onto it, drawn with as many dots as its `order`. Pressed in `order` it solves the puzzle. A wrong one lets up every tile of the puzzle, unless it is the first in the `order`: then it stays pressed as the start of a new try |
| `pot` | `holds` (string, optional: `heart` or an item id) | Lifted by the paw and thrown with the next paw. What it hides is left on its cell; a heart restores one petal |
| `door` | `key` (bool) or `puzzle` (string) | Closes off the cells it covers. A `key` door opens when the critter paws it with a `key` picked up, and uses the key up; a `puzzle` door opens when its puzzle is solved |

Blocks, mushrooms, standing pots and closed doors are solid; switches, step
tiles, paintings and open doors are not. The map stops loading, with an
error naming the object id, when a piece lies outside the map; a
`flower_switch`, `mushroom`,
`painting` or `step_tile` has no `puzzle`; an `order` is not a whole number of
at least 1, or the orders of one puzzle repeat or skip a number; a `mushroom`
has no known `colour` or one already used in its puzzle; one puzzle mixes
switches, mushrooms and step tiles; a `push_block`'s puzzle has no switch; a
`painting`'s puzzle has no mushroom; a `door` has no area, has both or
neither of `key` and `puzzle`, or names a puzzle no switch, mushroom or step
tile has; or two solid pieces share a cell. `make test` also checks the real
maps: each pot holds `heart` or an item in `assets/data/items.json`, and no
piece stands on a solid cell of the collision layer or on a player spawn.

Solved puzzles, opened key doors and collected keys are remembered, and kept
in the save. A puzzle that is not solved yet, and every pot, starts over
each time the critter enters the map or wakes from a nap, so a block pushed
into a corner comes back. The `puzzle_test` map has one room of each:
a block and a switch, three mushrooms and a painting, step tiles, pots of
which one hides the key, and a room behind a key door.

In a debug build (`make run TAGS=debug`) the overlay outlines every spawn
zone of the current map in red, next to the outline of where you may walk,
and counts the wild critters present.

## Wild critters

Walk up to a wild critter and press paw in front of it to open Snack Time:
the world pauses and three big snack icons appear, with the critter's name
above them and a row of three dots for the tries left. Tap a snack to offer
it, or move the highlight left and right and press paw. The right snack is
the one the species `likes` in `assets/critters.json`: hearts rise, the
critter is befriended and its sticker is unlocked. A wrong snack makes it
giggle and empties one dot, and you pick again from all three. After three
wrong snacks it hops off: it leaves the map, and its place in the spawn zone
fills again after the zone's `respawn_s`. Snack Time takes nothing from the
backpack, and a species you have already befriended can be befriended
again; it keeps its one sticker.

## Art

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
frames. The fox, villagers, enemies, boss and wild critters use exported parts;
villagers also have dialogue portraits. The existing maps use exported ground
tiles, decor and props where matching art exists. Dialogue panels and buttons,
touch controls, boss stars, item icons and the talk indicator use exported UI
art. The stick swing, flower and sparkle effects and the Grub's sweat emote
also use exported art. Unmatched graphics such as the Grub's projectiles, map
roofs and doors, and the dialogue close cross are still drawn in code, as are
dynamic lighting and shadows. Replaced character, scenery and interface
artwork requires its PNGs; the old shape fallbacks are removed.

A character's own data file, `assets/data/rigs/<id>.json`, picks its motions,
sizes and speeds. Making another player selectable still requires game work. Its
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

## Licence

The code is under the MIT licence in [LICENSE](LICENSE). Fonts and other
assets keep their own licences, listed in [docs/CREDITS.md](docs/CREDITS.md).
