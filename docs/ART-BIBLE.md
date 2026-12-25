# Art Bible

This is the one-page rulebook for Critter Kingdom's art, expanded from section
6.1 of [PLAN.md](PLAN.md). Read it before drawing a tile, a prop, a critter, an
enemy or a UI piece. For 2D art, keep the palette and the style sheet open next
to Inkscape while you work.

**2D or 3D?** The 2D art is all the art of v1, and in [v2](../v2/README.md) the
UI, the items, the portraits, the stickers, the emotes and the effects. The 3D
models of v2, which are its characters, hats, props, puzzle pieces, gates and room
doors, have their own section, [3D art for v2](#3d-art-for-v2), which also says
which of the other rules hold for them. Everything outside that section is
written for 2D art.

## Mood

Five words set the feel of every drawing: **sunny, soft, round, friendly,
storybook**. The world is a warm afternoon in a picture book for
5-to-9-year-olds. Even the caves and the grumpy enemies belong to the same
gentle world.

## Look

This section is about 2D art; for models see [3D art for v2](#3d-art-for-v2).

Smooth vector shapes drawn at full screen resolution, never scaled-up pixels.
Real art is drawn in Inkscape at **8 px per world pixel** and exported to PNG,
which is 1:1 at scale 8 (a 2048 by 1536 iPad) and a little softer at other
scales. UI and text are drawn at full screen resolution too, with UI art exported
at **2 px per CSS pixel**. `make art` reduces every exported PNG to at most
**256 colours** (no dithering) to keep the browser download small; size,
shape and transparency never change, and a PNG listed in
`tools/art/lossless.txt` keeps every colour (see [Export](#export)).

## Palette

Every colour in the game comes from **Endesga 32** by ENDESGA, stored in the
repo at [`assets-src/palettes/endesga_32.gpl`](../assets-src/palettes/endesga_32.gpl).
Never eyedrop colours from outside the palette, never type an off-palette hex
code, and never use gradients or blur filters. Soft shadows use palette ink
`#181425` with lowered opacity (`opacity` or `fill-opacity`).

### Loading the palette into Inkscape as swatches

1. Find your user palettes folder in Inkscape under **Edit > Preferences >
   System > User palettes**:
   - Linux: `~/.config/inkscape/palettes/`
   - macOS: `~/Library/Application Support/org.inkscape.Inkscape/config/inkscape/palettes/`
   - Windows: `%APPDATA%\inkscape\palettes\`
2. Copy `assets-src/palettes/endesga_32.gpl` into that folder.
3. Restart Inkscape.
4. Open **View > Swatches** (or click the tiny arrow at the right end of the
   bottom palette bar) and pick **Endesga 32**.

### All 32 colours, their roles and their outlines

In 2D, characters and props get an 8 px outline (1 world pixel) in a darker
palette colour from the same family, never `#181425` ink and never black. Ground
tiles get no outline. The table below lists all 32 colours in palette order, gives
each colour its role (or marks it as spare for later biomes and costumes), and
pairs each fill with its darker outline colour.

| # | Hex | Swatch name | Role | Paired darker outline |
|---|---|---|---|---|
| 1 | `#be4a2f` | Rust red | Fox fur outline, terracotta roof shade, warm dark accent | `#733e39` (when used as a fill) |
| 2 | `#d77643` | Warm ochre | Fox fur shade, dirt path shade, terracotta pot fill | `#be4a2f` |
| 3 | `#ead4aa` | Cream | Fox belly and muzzle, bunny fur highlight, UI panel fill, dialogue card | `#c28569` (UI panel) or `#be4a2f` (on fox) |
| 4 | `#e4a672` | Light tan | Dirt path fill, wooden plank fill, fox fur highlight, sand shade | `#b86f50` |
| 5 | `#b86f50` | Wood brown | Tree trunk fill, fence and sign fill, bridge planks, UI frame accent | `#733e39` |
| 6 | `#733e39` | Bark brown | Tree trunk outline and deep shade, dark wood fill, hedgehog quills | `#3e2731` (when used as a fill) |
| 7 | `#3e2731` | Cocoa | Dialogue text, nose and mouth lines, darkest warm outline for bark | — (line and text colour) |
| 8 | `#a22633` | Berry crimson | Berry outline, apple and red mushroom cap outline, heart icon outline | `#3e2731` (when used as a fill) |
| 9 | `#e43b44` | Poppy red | Berry fill, red mushroom cap, heart icon fill | `#a22633` |
| 10 | `#f77622` | Fox orange | Fox critter primary fur fill, autumn leaf fill | `#be4a2f` |
| 11 | `#feae34` | Marigold | Flower heart fill, fox ear/cheek warm highlight, star and coin shade | `#d77643` |
| 12 | `#fee761` | Sunny yellow | Star fill, firefly glow, sunflower petals, tree canopy highlight dab | `#feae34` |
| 13 | `#63c74d` | Meadow green | Base grass tile fill, tree canopy highlight, frog fill | `#265c42` (on props/critters; none on ground) |
| 14 | `#3e8948` | Leaf green | Tree canopy fill, bush fill, grass tuft and blade detail on ground | `#265c42` (none on ground tufts) |
| 15 | `#265c42` | Pine green | Tree and bush outline, canopy shade, hedge fill | `#193c3e` (when used as a hedge fill) |
| 16 | `#193c3e` | Deep teal | Deep forest and hedge outline, cave moss shade | — (dark outline colour) |
| 17 | `#124e89` | Deep water blue | Pond water outline and deep water shade, night tint | `#262b44` (when used as a fill) |
| 18 | `#0099db` | Pond blue | Water tile fill, Splash Boots fill, bluebird feathers | `#124e89` |
| 19 | `#2ce8f5` | Sky cyan | Water ripple highlight, crystal and magic wand sparkle | `#0099db` |
| 20 | `#ffffff` | White | Eye highlight, daisy petals, sticker border, speech bubble fill, cloud | `#c0cbdc` (or `#c28569` on warm UI) |
| 21 | `#c0cbdc` | Pale slate | Stone and pebble highlight, white fur shade, metal blade fill | `#5a6988` |
| 22 | `#8b9bb4` | Cool grey | Rock and boulder fill, pebble fill, stone wall fill | `#5a6988` |
| 23 | `#5a6988` | Slate blue | Rock outline and shade, cave floor fill | `#3a4466` (when used as a fill) |
| 24 | `#3a4466` | Dusk indigo | Cave wall fill, slate rock dark outline | `#262b44` (when used as a fill) |
| 25 | `#262b44` | Midnight blue | Cave wall outline and deep shadow fill, night sky | — (dark outline colour) |
| 26 | `#181425` | Ink | Pupils, eye shapes, soft ground and UI drop shadows (with opacity) | — (never used as a character/prop outline) |
| 27 | `#ff0044` | Bright magenta | Spare (rare flower accent, magic berry) | `#a22633` |
| 28 | `#68386c` | Plum purple | Grumpy enemy (Sulky Slime / Thistle Beast) outline and shade | `#3e2731` (when used as a fill) |
| 29 | `#b55088` | Orchid purple | Grumpy enemy (Sulky Slime) body fill, thistle flower fill | `#68386c` |
| 30 | `#f6757a` | Blossom pink | Pink flower petals, inner ear fill, rosy cheeks, slime highlight | `#b55088` (on enemy) or `#a22633` (on props) |
| 31 | `#e8b796` | Peach | Inner ear highlight, portrait background card fill, sandy beach fill | `#c28569` |
| 32 | `#c28569` | Warm taupe | UI panel and portrait frame outline, path pebble, bunny fur shade | `#733e39` (when used as a fill) |

## Sizes

World art is measured in **world pixels** and drawn in Inkscape at **8 px per
world pixel** (set Inkscape's Document Properties to `px` units with scale `1`,
so 1 px in the drawing is 1 pixel in the exported PNG). UI art is measured in
**CSS pixels** (like the 64 CSS px minimum touch target in PLAN §3) and drawn at
**2 px per CSS pixel**.

### World sizes (at 8 px per world pixel)

| Item | World pixels | Drawing pixels (px) | Notes |
|---|---|---|---|
| Terrain tile | 16 by 16 | 128 by 128 px | Seamless wrap across all four edges |
| Player and villagers | 32 by 32 box | 256 by 256 px | Feet at bottom centre; collision box about 12 by 10 world px (96 by 80 px) at the feet |
| Small critters and enemies | 16 by 16 or 24 by 24 | 128 by 128 px or 192 by 192 px | Sulky Slime fits 16 or 24 world px; birds and frogs use 16, larger critters 24 |
| Hat | 16 by 16 | 128 by 128 px | Worn on the playable critter's head; the bottom quarter of the page overlaps the top of the head (see [Hats](#hats)) |
| Boss (Grumbling Grub) | 48 by 48 | 384 by 384 px | Glow Cave mini-dungeon boss |
| Tree | 32 by 48 | 256 by 384 px | Canopy in the upper two thirds, trunk base at bottom centre |
| House | 64 by 64 | 512 by 512 px | Village exterior prop |
| Mock screen (16:9 view) | 320 by 180 | 2560 by 1440 px | Standard 16:9 world view used by the style sheet |

### UI sizes (at 2 px per CSS pixel)

| Item | CSS pixels | Drawing pixels (px) | Notes |
|---|---|---|---|
| Minimum touch target | 64 by 64 CSS px | 128 by 128 px | About 1 cm on a tablet |
| Portrait | 160 by 160 CSS px | 320 by 320 px | Three expressions (`neutral`, `happy`, `sad`) by swapping eyes and mouth |
| Sticker | 96 by 96 CSS px | 192 by 192 px | Includes a white (`#ffffff`) sticker border |
| HUD icon | 32 by 32 CSS px | 64 by 64 px | Quest tracker, petals, counters |
| Menu icon | 64 by 64 CSS px | 128 by 128 px | Backpack, Snack Time choices, dialogue choices |

## Shapes

- **Build everything from simple shapes**: circles, ellipses and rounded
  rectangles or rounded triangles, just like the style sheet's fox and the
  playable critters built from it.
- **Proportions**: big heads (about half the character's total height, roughly
  16 world pixels / 128 px across in a 32 by 32 box), compact round bodies
  (about 10 world pixels / 80 px across), small paws and feet at the bottom
  centre of the box.
- **Faces**: big dark eyes (`#181425`) with a crisp white (`#ffffff`) highlight
  dot near the top-left. Rounded noses and ears; no sharp angles anywhere.
- **Enemies look grumpy, never scary**: furrowed eyebrows tilted inward and a
  little pout. No fangs, no claws, no blood, no glowing red eyes. When an enemy
  is defeated, its grumpy face swaps to a happy smile as it poofs into flowers
  and runs off.

## Lines and shading

These rules are for 2D art. A 3D model has no outline, and the light of the map
shades it: see [3D shading](#3d-shading).

- **Outlines**: characters and props get an outline **1 world pixel thick (8 px
  in the drawing)** in a darker version of their fill colour from the palette
  (for example, `#f77622` fox fur outlined in `#be4a2f`, `#3e8948` tree canopy
  outlined in `#265c42`, `#b55088` enemy outlined in `#68386c`). Never outline
  characters or props in `#181425` ink or black.
- **Ground tiles get no outline**: grass, dirt, sand and water meet with soft,
  flat shapes so the ground stays calm underneath the characters.
- **Stroke joins and caps**: always round (`stroke-linejoin="round"` and
  `stroke-linecap="round"`).
- **Minimum thickness**: nothing thinner than **half a world pixel (4 px in the
  drawing)**, so eyebrows, mouths, grass blades and small details survive on a
  small laptop screen.
- **Shading**: flat fills with at most **one shade and one highlight** per
  material. Light comes from the **top-left**: highlights sit on the upper-left
  curve, shades sit on the lower-right curve, and a soft ellipse shadow
  (`#181425` at low opacity) sits under the feet. No textures, gradients or
  airbrushing, so young children get an instant, clean read.

## Contrast

Ground tiles are lighter and less saturated than characters, so characters pop
at a glance.

In Endesga 32, `#63c74d` is the lightest green available for meadow grass. Do
not invent an off-palette pale green tint. Instead, keep the `#63c74d` ground
completely flat and outline-free, keep `#3e8948` grass tufts small and sparse,
and make characters and props pop against the meadow through:

1. **Warm and contrasting hues** (orange `#f77622`, cream `#ead4aa`, orchid
   purple `#b55088`) against the green ground.
2. **Their 8 px darker outlines** (2D only), which separate every character and
   prop from the un-outlined ground.
3. **A soft dark ground shadow** (`#181425` with `fill-opacity`) beneath their
   feet or base.

## Animation

This section is about 2D characters; for models see
[How 3D characters are built](#how-3d-characters-are-built).

Characters are **sets of vector parts** (head, body, ears, tail, feet, eyes,
mouth, stick) that the game engine moves, turns and squashes in code instead of
frame-by-frame sprite sheets:

- **Views**: draw `down`, `up` and `side` views for movable characters. Draw
  the `side` view facing right; the engine mirrors it horizontally about the
  feet (`flipX`) for a character facing left.
- **Part naming and pivots**: each part is an Inkscape object with an id named
  `<view>_<part>` (such as `down_head`, `down_body`, `down_ear_left`,
  `down_tail`), plus spare expression parts (`down_eyes_closed`,
  `down_eyes_happy`). Mark the point each part turns around with a tiny circle
  named `<view>_<part>_pivot`, and the feet anchor with `<view>_feet`.
- **Player and villager motions**:
  - *Idle*: a slow breathing squash and a blink every few seconds.
  - *Walk*: a gentle vertical bob with pattering feet and bouncing ears.
  - *Swing*: a forward lean with the stick swept through an arc.
  - *Hurt*: a white flash and a brief squash.
  - *Small critters*: hop in an arc and squash on landing.
- **Enemy motions**: `idle`, `move`, `telegraph`, `attack`, `hurt` and `poof`,
  built from parts the same way. The **telegraph** is the most important
  animation in the game (at least 0.6 seconds of puffing up, shaking or
  flashing) so a 5-year-old clearly sees the attack coming.
- **Shared emotes**: floating icons above any character (heart, exclamation,
  zzz, sweat drop, music note).
- **Part budget**: playable critter about 30 parts across 3 views (roughly 8
  parts per view plus spare eyes, mouths and the stick); villagers about 20 (or
  8 if they only face down); small critters 5 to 10; enemies about 12; the boss
  about 20.

## 3D art for v2

[v2](../v2/README.md) shows the world in 3D. Its props are 3D models, and so are all its
characters and their hats. [ART-DIRECTION.md](ART-DIRECTION.md) has that decision and the
numbers behind it.

Every model is built in code, from primitives. No model is made in Blender or another
3D program.

### Which 2D rules hold in 3D

| Rule | In 3D |
|---|---|
| [Mood](#mood): sunny, soft, round, friendly, storybook | Holds |
| [Palette](#palette): Endesga 32 and nothing else | Holds, see [3D colours](#3d-colours) |
| [Proportions](#shapes): big head, compact round body, small feet | Holds. 16 world pixels are 1 unit, so a 32 by 32 character is about 2 units tall. The 48 by 48 bosses are up to about 2.4 units tall |
| [Faces](#shapes): big ink eyes with a white dot near the top-left, rounded nose and ears | Holds. The dot is a small piece of the model |
| [Enemies look grumpy, never scary](#shapes) | Holds |
| [Light](#lines-and-shading) from the top-left | Holds, but the map's sun does it; a [dark map](../v2/README.md#dark-maps) has none. Do not paint light or shade on a model |
| [Ground shadow](#lines-and-shading): a soft ink ellipse under the feet | Holds for characters. Props cast a real shadow instead, except on a dark map |
| 8 px per world pixel, and at least 4 px thick | 2D only |
| [Outlines](#lines-and-shading) | 2D only, see [3D shading](#3d-shading) |
| Inkscape, `make art` and its [export](#export) | 2D only |
| Drawing `down`, `up` and `side` [views](#animation) | 2D only. One model turns to face any way |

### 3D colours

- Every colour comes from [Endesga 32](#all-32-colours-their-roles-and-their-outlines),
  with the same roles as in 2D. In code, take it from `PALETTE` in
  [`palette.ts`](../v2/src/render/palette.ts), and never type a hex number.
- Each part of a model has **one flat colour**: no gradients and no patterns.
- A part's darker outline colour from the table may be used for small details.
  It is not used for an outline.

### 3D shading

**Flat shading**: each face of the model has one even tone. The colour is flat, and
the light of the map makes the faces turned to it lighter and the others
darker. That takes the place of the one shade and one highlight that a 2D drawing
has. The props are shaded this way too, so characters and props look like one world.

- **No toon ramp.** The props have none, and the light on the faces is enough.
- **No outline.** It would cost a second draw call for every character.

In 2D the outline makes a character stand out from the ground. In 3D two other
things from [Contrast](#contrast) do that:

1. **Colour**: warm character colours on calm ground.
2. **The ground shadow**: the soft ellipse in `#181425` under the feet.

### 3D shapes

- Build a living thing from **balls, capsules and cones** with blunt tips. Never use
  a box with sharp corners for it. Things that people built, such as a house or a
  fence, may have boxes.
- Give a shape enough faces to look round **from the game's camera**, and no more.
  Large shapes, such as the head, need the most. A nose needs very few.
- A model stands on y = 0, with the point between its feet at the origin and its
  front towards positive z, which is down the map.

### Polygon budgets

| Model | Triangles, at most | The largest so far |
|---|---|---|
| Playable critter or villager | 1 500 | Playable critter: `hedgehog`, 1 500. Villager: `mayor_owl`, 1 491 |
| Wild critter or enemy | 800 | Wild critter: `raccoon`, 799. Enemy: `thistle_beast`, 762 |
| Boss | 2 500 | `cranky_crab`, 2 208 |
| Hat, on top of what its wearer has | 150 | `leaf_crown`, 148 |
| Prop | 500 | `big_tree_awake`, 488 |
| Puzzle piece or closed gate | 500 | `bramble`, 364 |

The numbers of the characters include their ground shadow. The budgets of the characters
and the hats are also in [`budgets.ts`](../v2/src/render/models/budgets.ts): change both
together. `npm test` in `v2/` checks every character, hat, prop, puzzle piece and closed
gate against its budget.

The budgets are starting values. A human has checked on the tablet that the game holds
60 FPS with the fox and the villagers as 3D models. The game now also shows the
[other 11 playable critters](../v2/README.md#the-title),
[enemies](../v2/README.md#fights),
[wild critters](../v2/README.md#wild-critters-and-the-sticker-book) and
[the companion](../v2/README.md#the-companion). No check on the tablet with them is
recorded yet.

A character is also **one mesh with one material**, so that it costs one draw call.
It has one bone for each part that moves, and each corner of a face follows one bone.
A hat, an emote and an effect each cost one more draw call while they show.

### 3D texture budget

**Models have no texture.** The colours are stored in the corners of the faces.

### How 3D characters are built

**From primitives in code, like the props.** This is settled;
[ART-DIRECTION.md](ART-DIRECTION.md#the-decision) says when and why.

A character is a **description**: its bones, and its pieces with their colours. Most
pieces come from a **kit** of parts that all characters share. The files are in
[`v2/src/render/models/`](../v2/src/render/models):

| File | What it holds |
|---|---|
| [`playable.ts`](../v2/src/render/models/playable.ts), [`villagers.ts`](../v2/src/render/models/villagers.ts), [`wildCritters.ts`](../v2/src/render/models/wildCritters.ts), [`enemies.ts`](../v2/src/render/models/enemies.ts), [`bosses.ts`](../v2/src/render/models/bosses.ts) | The descriptions, one file for each kind |
| [`kit.ts`](../v2/src/render/models/kit.ts) | The kit: balls, drops, cones and tubes, and ears, tails, eyes with the white dot, mouths, cheeks, feet and the ground shadow |
| [`critter.ts`](../v2/src/render/models/critter.ts) | What most playable critters and villagers share: the bones, the round body, the head and the muzzle |
| [`unrigged.ts`](../v2/src/render/models/unrigged.ts) | What wild critters, enemies and bosses share: the bones and the motions, and wings, feelers and spots |
| [`roster.ts`](../v2/src/render/models/roster.ts) | The list of every character. `npm test` checks that these are exactly the characters in the game's data |
| [`characterModel.ts`](../v2/src/render/models/characterModel.ts) | Makes a model from a description, and moves it |

To describe a character:

1. **Start from one of the same kind**, and use the kit before you make a new shape. Code
   that characters share also keeps the game's download small.
2. **Give it a bone for each part that moves**, with the part names of the 2D drawing:
   `body`, `head`, `ear_left`, `tail` and so on. Left is the viewer's left when the
   character faces down. A bone can hang on another: the ears and the eyes hang on the
   head, and move with it.
3. **Build its pieces**, each on one bone and in one colour, with `groundShadow` first;
   `roundBody` brings one. Pieces may reach a little below the ground, where they are cut
   off flat.
4. **List it in `roster.ts`.** The README of v2 has
   [the other steps](../v2/README.md#adding-a-character).

`characterModel.ts` merges the pieces into one `SkinnedMesh`, with a `MeshLambertMaterial`
that has `flatShading` on.

**Motions.** A playable critter moves by its rig in `assets/data/rigs/`, the same one that
moves its drawing in v1, so it needs a bone for each part that the rig names. All rigs have
idle, with a blink, and walk. Only the fox's rig also has swing, hurt and nap, so the
other playable critters have those under `actions` in their description:
`CRITTER_ACTIONS` of `critter.ts`, which moves them as the fox's rig moves the fox. The
other characters have no rig, and have their idle and walk under `motions` in their
description. A motion that names the head and an ear turns only the head, because the ear
hangs on it.

**Faces** show or hide bones. `eyes` and `eyes_happy` are two bones, and only one of them
shows. The closed face presses `eyes` flat. An enemy or a boss also has `mouth` with its
pout, `mouth_happy` with a smile for its happy face, and `brows` that show on its usual
face only.

**Coats.** A playable critter's fur takes its colours from the coat. Give such a piece the
colour `"fur"`, which becomes the coat's fill, or `"furDetail"`, which becomes its darker
outline colour, as on the fox's feet. A doll's coat is her outfit. The coats are in
[`coats.ts`](../v2/src/rules/avatar/coats.ts). All other pieces have a colour from
`PALETTE` and keep it in every coat: the belly, the face, the inside of the ears and the
markings.

**Hats** are in [`hats.ts`](../v2/src/render/models/hats.ts), by their id in
`assets/data/items.json`. Each is a mesh of its own that hangs on the `head` bone, so it
moves with the head. It sits a little below the top of the head. When it does not fit
there, because of thick hair or a pointed head, give the description of the character a
`hatAt`. Tip a hat or a cap to the back, so that the high camera sees the face below it.

**Emotes and effects** are not models: they stay the flat 2D drawings from
`assets/sprites/`. An emote floats above the character and its hat. An effect that belongs
to a character, such as the sparkle of a rare critter, lies on the ground at its feet.
[The effects of a fight](../v2/README.md#the-effects-of-a-fight), such as the arc of a
swing, are half a unit above the ground instead, as high as the middle of a body.

### How 3D props are built

In code, from parts in `MODEL_PARTS` in
[`propModels.ts`](../v2/src/render/world/propModels.ts), each in one palette colour.
The parts are merged into one geometry for each model. All props with the same model
are drawn with one `InstancedMesh`, so a model costs one draw call however often it
stands on the map. A prop has no texture and no bones. The README of v2 has
[the steps to add one](../v2/README.md#props).

## References

- **Cozy Grove** and **Spiritfarer**: soft, hand-drawn, warm storybook coziness.
- **Sago Mini** and **Toca Boca**: bold, simple rounded shapes and big friendly
  faces that young children read at a glance.
- **Animal Crossing**: toy-like proportions (big heads, stubby limbs, expressive
  eyes) and cheerful village warmth.
- **The Legend of Zelda: Link's Awakening (Switch)** and **Tunic**: clean
  top-down readability, bright saturated colour against calm ground, and clear
  silhouettes.

When gathering visual references locally, drop screenshots into a PureRef board
next to Inkscape (PureRef files stay local and are not committed to the repo).

## Style sheet

Before drawing individual character part files or tilesets, we test the look on
one mock screen at [`assets-src/style/style_sheet.svg`](../assets-src/style/style_sheet.svg).
It places all six core elements on a **320 by 180 world pixel mock screen**
(**2560 by 1440 px** at 8 px per world pixel):

1. `grass_tile`: one 128 by 128 px seamless grass tile repeated across the ground.
2. `tree`: one 256 by 384 px (32 by 48 world px) rounded tree.
3. `critter`: the fox player critter inside a 256 by 256 px (32 by 32 world px)
   box, with big head, cream belly and muzzle, 8 px `#be4a2f` outline and big
   highlighted eyes.
4. `enemy`: a grumpy Sulky Slime inside a 192 by 192 px (24 by 24 world px) box,
   in orchid purple `#b55088` with a `#68386c` outline, furrowed eyebrows and a
   pout (no fangs).
5. `ui_panel`: a rounded dialogue box across the bottom with a soft offset
   shadow and two short lines of Fredoka dialogue text.
6. `portrait`: a 320 by 320 px (160 by 160 CSS px) character portrait framed on
   the left side of the dialogue panel.

### Viewing the style sheet on the tablet

The SVG references the game's embedded font at `../../assets/fonts/Fredoka.ttf`,
so serve it from the repository root with any static file server (note:
`make serve` runs `wasmserve` for the Go game, not static files under
`assets-src/`):

1. In a terminal at the repository root, run:
   ```sh
   python3 -m http.server 8080
   ```
2. Find your computer's LAN IP address (for example `ipconfig getifaddr en0` on
   macOS or `hostname -I` on Linux).
3. On the tablet's browser on the same Wi-Fi, open:
   ```text
   http://<computer-ip>:8080/assets-src/style/style_sheet.svg
   ```

### Human sign-off checklist

- [ ] Copy `assets-src/palettes/endesga_32.gpl` into Inkscape's user `palettes`
      folder and select **Endesga 32** in the Swatches panel.
- [ ] Open `assets-src/style/style_sheet.svg` on the tablet over Wi-Fi and check
      that the outlines, eyes and text read cleanly at arm's length.
- [ ] Show the style sheet on the tablet to the kids and ask which parts they
      like best.
- [ ] Iterate on the shapes and proportions in Inkscape until the sheet feels
      cute, keeping `go test ./assets-src/...` green so every colour stays on
      the palette.

## UI, effects and emotes

The UI pieces, icons, petals, stars, touch pad, logo, effects and shared emotes
from PLAN §6.5 are hand-written SVGs under `assets-src/sprites/`, one drawing
per piece. `make art` exports each one as one PNG of its page at the mirrored
path (for example `assets-src/sprites/ui/icons/berry_32.svg` becomes
`assets/sprites/ui/icons/berry_32.png`) at 1 drawing px per PNG px. So each
SVG's page is the piece's exact size: UI art at 2 px per CSS pixel, effects
and emotes at 8 px per world pixel, with a transparent background.

### Pieces

Paths are under `assets-src/sprites/`. This table lists the UI, effect and
emote rows of the `uiArt` manifest in
[`assets-src/sprites/ui_art_test.go`](../assets-src/sprites/ui_art_test.go), in
the same order; change both together. The manifest's sticker and portrait rows
are listed under [Stickers](#stickers) and [Portraits](#portraits).

| Drawing | Drawing size | CSS or world size | Notes |
|---|---|---|---|
| `ui/panel.svg` | 96 by 96 px | 48 by 48 CSS px | 9-slice panel |
| `ui/button.svg` | 96 by 96 px | 48 by 48 CSS px | 9-slice button, normal |
| `ui/button_pressed.svg` | 96 by 96 px | 48 by 48 CSS px | 9-slice button, pressed: the same shape 4 px lower, no drop shadow, the shade colour as fill |
| `ui/arrow_next.svg` | 64 by 64 px | 32 by 32 CSS px | "Next" arrow, HUD size |
| `ui/checkmark.svg` | 64 by 64 px | 32 by 32 CSS px | Checkmark, HUD size |
| `ui/petal_full.svg` | 64 by 64 px | 32 by 32 CSS px | Petals HUD |
| `ui/petal_empty.svg` | 64 by 64 px | 32 by 32 CSS px | Same outline as the full petal, muted fill |
| `ui/star_full.svg` | 96 by 96 px | 48 by 48 CSS px | The boss's row of stars |
| `ui/star_empty.svg` | 96 by 96 px | 48 by 48 CSS px | Same outline as the full star, muted fill |
| `ui/joystick_ring.svg` | 256 by 256 px | 128 by 128 CSS px | `padRadius` 64 CSS px; transparent centre so the world shows through |
| `ui/joystick_knob.svg` | 112 by 112 px | 56 by 56 CSS px | `padKnobRadius` 28 CSS px |
| `ui/paw_button.svg` | 192 by 192 px | 96 by 96 CSS px | `pawButtonRadius` 48 CSS px; no pressed drawing |
| `ui/logo.svg` | 256 by 256 px | 128 by 128 CSS px | Emblem only: a crowned paw print in a leafy badge; the engine sets the title in Fredoka |
| `ui/icons/speech_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/footsteps_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/berry_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/hat_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/heart_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/star_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/sticker_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/backpack_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/gear_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/speaker_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/flag_sv_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/flag_en_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/snacks_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/key_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/lantern_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/zzz_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/stick_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/sturdy_stick_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/snippers_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/wand_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/boots_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/leaf_crown_32.svg` | 64 by 64 px | 32 by 32 CSS px | HUD icon, a simplified redraw of the `_64` drawing |
| `ui/icons/speech_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/footsteps_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/berry_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/hat_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/heart_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/star_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/sticker_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/backpack_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/gear_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/speaker_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/flag_sv_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/flag_en_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/snacks_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/key_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/lantern_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/zzz_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/stick_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/sturdy_stick_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/snippers_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/wand_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/boots_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `ui/icons/leaf_crown_64.svg` | 128 by 128 px | 64 by 64 CSS px | Menu icon |
| `effects/swoosh_arc.svg` | 256 by 256 px | 32 by 32 world px | The player's box; drawn for a swing to the right |
| `effects/poof_cloud.svg` | 192 by 192 px | 24 by 24 world px | The largest normal enemy |
| `effects/flower_burst.svg` | 192 by 192 px | 24 by 24 world px | The largest normal enemy |
| `effects/spore_cloud.svg` | 192 by 192 px | 24 by 24 world px | The largest normal enemy |
| `effects/hit_spark.svg` | 128 by 128 px | 16 by 16 world px | One tile |
| `effects/dust_puff.svg` | 128 by 128 px | 16 by 16 world px | One tile |
| `emotes/heart.svg` | 128 by 128 px | 16 by 16 world px | Floats above a 32 world px character |
| `emotes/exclamation.svg` | 128 by 128 px | 16 by 16 world px | Floats above a 32 world px character |
| `emotes/zzz.svg` | 128 by 128 px | 16 by 16 world px | Floats above a 32 world px character |
| `emotes/sweat.svg` | 128 by 128 px | 16 by 16 world px | Floats above a 32 world px character |
| `emotes/music_note.svg` | 128 by 128 px | 16 by 16 world px | Floats above a 32 world px character |

### 9-slice insets

`ui/panel.svg`, `ui/button.svg` and `ui/button_pressed.svg` are 9-slice
sources with **32 px (16 CSS px) insets on all four sides**. The corners,
outline, highlight and shade strips and drop shadow stay inside the insets, so
the middle 32 by 32 px is plain fill. A 9-slice draw keeps the four 32 by
32 px corners as they are, stretches the edges along their length and the
middle both ways, so one drawing makes a panel or button of any size. Nothing
in the game draws these images yet; the UI code that loads them must use
these insets.

### Effects are single drawings

Each effect is **one drawing, not a set of frames**, centred on its page. The
engine animates it in code: it scales, turns and fades the drawing about the
page centre (the same idea as characters, which are parts animated in code).
`effects/swoosh_arc.svg` is drawn for a swing to the right; the engine turns
or mirrors it for the other directions. Emotes are single drawings too,
centred on their pages, and float above a character.

### Lint

`go test ./assets-src/...` (part of `make test`) lints every drawing in the
manifest with `tools/art/artlint`. A test fails when:

- a listed drawing is missing, or its page is not its listed size (`width`
  and `height` must be whole numbers matching the row, with
  `viewBox="0 0 w h"`);
- a `fill`, `stroke`, `stop-color`, `flood-color` or `color` (as an attribute
  or inside `style`) is not `none` or an Endesga 32 colour;
- it has a `linearGradient`, `radialGradient`, `filter`, `image`, `text` or
  `pattern` element;
- a `stroke-width` is thinner than 4 px;
- an `.svg` under `ui/`, `effects/`, `emotes/`, `stickers/` or `portraits/`
  is not in the manifest.

So when you add or resize a piece, add or change its manifest row and its row
in the table above. The lint can't judge how a drawing looks; the checklist
below is for that.

### Human sign-off checklist for UI, effects and emotes

- [ ] Install Inkscape 1.x and run `make art ART_ARGS=-force` (add
      `INKSCAPE=/path/to/inkscape` when it is not on `PATH`).
- [ ] Check the PNGs under `assets/sprites/ui/`, `assets/sprites/ui/icons/`,
      `assets/sprites/effects/` and `assets/sprites/emotes/`: one for every row
      in the table above, each at its drawing size, with a transparent
      background and nothing cut off at the page edge.
- [ ] View the icons at 32 CSS px on the tablet. A 64 by 64 px `_32` PNG shows
      at 32 CSS px with `width="32"`, so put a throwaway page in the ignored
      `build/` folder, for example `build/icons.html` with one
      `<img src="../assets/sprites/ui/icons/berry_32.png" width="32">` per
      icon. Serve the repository root as in
      [Viewing the style sheet on the tablet](#viewing-the-style-sheet-on-the-tablet)
      and open `http://<computer-ip>:8080/build/icons.html`. Check that every
      icon reads at arm's length and that the outlines don't fill in.
- [ ] Show the icons, petals, stars, pad, logo, effects and emotes on the
      tablet to the kids and ask what each one means. Redraw any they can't
      name, keeping `go test ./assets-src/...` green.

## World art set

The terrain tiles, ground decorations, props and interior pieces of PLAN §6.4
and §6.7 are drawn as SVG sources under `assets-src/`, following every rule
above. Sizes below are in world pixels; the drawings are 8 times larger.

### Tilesets

Each tileset is one SVG sheet, 8 tiles wide, of 16 by 16 world px tiles
(128 by 128 px). Each tile is a `<g>` whose `id` is the tile name, placed in
its own grid cell, and its Tiled tile id is `row * 8 + column`.

| Sheet | Size (px) | Tiles |
|---|---|---|
| `assets-src/tiles/tileset_outdoor.svg` | 1024 by 1024 (8 by 8) | 60: `grass`, `grass_2`, `grass_3`, `grass_4`, `path`, `sand`, `water_1`, `water_2`, `water_3`; 14 transition tiles each for grass/path (`grass_path_XXXX`), grass/water (`grass_water_XXXX`) and sand/water (`sand_water_XXXX`); cliffs `cliff_nw`, `cliff_n`, `cliff_ne`, `cliff_w`, `cliff_e`, `cliff_sw`, `cliff_s`, `cliff_se`, `cliff_face` |
| `assets-src/tiles/tileset_cave.svg` | 1024 by 128 (8 by 1) | `cave_floor`, `cave_floor_2`, `cave_floor_3`, `cave_wall` |
| `assets-src/tiles/tileset_indoor.svg` | 1024 by 128 (8 by 1) | `floor`, `floor_2`, `wall`, `wall_top`, `window` |

**Transition naming**: a transition tile is named `<a>_<b>_<nw><ne><sw><se>`,
with one digit per corner in the order north-west, north-east, south-west,
south-east: `0` for terrain `a` and `1` for terrain `b`. For example
`grass_path_0111` is grass in the north-west corner and path in the other
three. Each pair has the 14 mixed codes `0001` to `1110`; the all-`0` and
all-`1` tiles are the shared plain tiles (`grass`, `path`, `sand`, `water_1`).
All 14 are drawn out in the sheet, from one edge and one corner shape per pair
placed with `<use>`, so the light stays top-left; never use Tiled's flip or
rotate on them.

### Ground decorations

15 decorations, each 16 by 16 world px (128 by 128 px), one SVG each in
`assets-src/sprites/decor/`: `tuft_1`, `tuft_2`, `tuft_3`, `flower_white`,
`flower_pink`, `flower_yellow`, `flower_red`, `pebble_1`, `pebble_2`,
`pebble_3`, `leaf_1`, `leaf_2`, `leaf_3`, `clover`, `twig`.

### Props

32 props, one SVG each in `assets-src/sprites/props/`, every one with the 8 px
outline:

| Group | Prop | World pixels | Drawing pixels (px) |
|---|---|---|---|
| Outdoor | `tree` | 32 by 48 | 256 by 384 |
| Outdoor | `tree_small` | 32 by 32 | 256 by 256 |
| Outdoor | `big_tree_sleepy` (beside Mayor Owl, the Roots hollow at its base) | 48 by 64 | 384 by 512 |
| Outdoor | `big_tree_awake` (the Big Tree once the Sleepy Tree quest is done) | 48 by 64 | 384 by 512 |
| Outdoor | `bush`, `berry_bush_full`, `berry_bush_empty`, `rock`, `rock_small`, `fence_h`, `fence_v`, `fence_post`, `fence_gate`, `sign` | 16 by 16 | 128 by 128 |
| Outdoor | `house` (door drawn in) | 64 by 64 | 512 by 512 |
| Puzzle | `chest_closed`, `chest_open`, `pot`, `push_block`, `flower_switch_off`, `flower_switch_on`, `mushroom_off`, `mushroom_on`, `bramble`, `room_door_open`, `room_door_locked` | 16 by 16 | 128 by 128 |
| Puzzle | `plank_bridge` | 32 by 16 | 256 by 128 |
| Puzzle | `sunflower_checkpoint` | 16 by 32 | 128 by 256 |
| Interior | `bed` | 16 by 32 | 128 by 256 |
| Interior | `table` | 32 by 16 | 256 by 128 |
| Interior | `rug` | 32 by 32 | 256 by 256 |
| Interior | `shelf` | 16 by 32 | 128 by 256 |

The interior floor, walls and window are tiles in `tileset_indoor.svg`, not
props.

### Tiled tilesets

The `.tsx` files sit next to their drawings and point at the PNGs that
`make art` writes under `assets/`:

- `assets-src/tiles/tileset_outdoor.tsx`, `tileset_cave.tsx` and
  `tileset_indoor.tsx`: regular tilesets on `assets/tiles/<sheet>.png`, with a
  `type` on every drawn tile. The outdoor one also animates `water_1` through
  `water_1`, `water_2`, `water_3` at 300 ms each, and holds the corner
  terrain set `ground` (colours grass, path, water and sand) that paints all
  three transitions with one brush.
- `assets-src/sprites/decor/decor.tsx` and
  `assets-src/sprites/props/props.tsx`: image-collection tilesets, one tile per
  drawing, with the drawing's name as its `type` and its own image
  `assets/sprites/decor/<name>.png` or `assets/sprites/props/<name>.png` at
  the drawing's page size.

### Export, tests and the game

- **The PNGs are not committed.** Only the SVG and `.tsx` sources are in the
  repo. A human with Inkscape 1.x produces the PNGs with `make art`
  (`make art ART_ARGS=-force` to export everything again), which writes
  `assets/tiles/*.png`, `assets/sprites/decor/*.png` and
  `assets/sprites/props/*.png`.
- **The game still draws placeholders.** `internal/world/art.go` keeps drawing
  the shapes in code until the follow-up item "Load exported tiles and props
  in the world scene" loads the exported PNGs. That item comes after issue #2
  (maps) and issue #16 (y-sorting and the `above` layer), and after the PNGs
  are exported and committed.
- **`go test ./assets-src/...` checks the rules a machine can check** (it runs
  as part of `make test`): every colour is in Endesga 32; no gradients,
  filters, `<image>` or `<text>`; every drawing has its listed page size and
  every file is listed in the test's manifest; tilesets have no strokes;
  nothing is thinner than 4 px; every prop has an 8 px outline with round
  joins and caps, never in ink or black; every `.tsx` tile matches its
  drawing's grid cell or image size; the `ground` terrain set covers all 16
  corner combinations of each pair, matching the tile names; and the water
  animation runs through its three frames. A new drawing needs a row in the
  manifest in `assets-src/art_test.go`.

### Human sign-off checklist

How the art looks is not tested. Before the follow-up item loads it into the
game, a human checks:

- [ ] Open each sheet in Inkscape (`tileset_outdoor.svg`, `tileset_cave.svg`,
      `tileset_indoor.svg`) and each decoration and prop SVG, and check the
      shapes, colours, outlines and top-left light look right and feel
      sunny, soft, round, friendly and storybook.
- [ ] Run `make art`, open `tileset_outdoor.tsx` in Tiled, and paint a test
      map with the `ground` terrain brush: check that grass/path, grass/water
      and sand/water edges join without seams, that plain tiles wrap
      seamlessly, and that the water animates.
- [ ] Look at the props and decorations on the tablet: serve the repository
      root as in "Viewing the style sheet on the tablet" and open
      `http://<computer-ip>:8080/assets-src/sprites/props/<name>.svg` (and
      `.../decor/<name>.svg`), or place them from `decor.tsx` and `props.tsx`
      on the Tiled test map and view a screenshot of it there. Check that
      they pop against the ground, read clearly at arm's length, and look
      right at the sizes in the tables above.
- [ ] Fix anything that looks wrong in the SVG sources, keeping
      `go test ./assets-src/...` green, and run `make art` again.

## Characters, stickers and portraits

The characters of the vertical slice (PLAN §6.3 and §6.7) and the playable
characters and wild critters added in M8 are hand-written SVG sources under
`assets-src/sprites/`, built from the style sheet's fox and slime and
following every rule above. There are twelve playable characters (the fox,
bunny and hedgehog, two horses, three dolls and four little monsters), five
villagers, fifteen wild critters, three enemies and the boss. With them come
the wild critters' fifteen Sticker Book stickers and the dialogue portraits
of the six characters who speak, and the three hats the playable critter can wear.
`make art` exports a character part by part (see [Animation](#animation))
and a sticker, portrait or hat whole, like UI art.

### One page, views side by side

Each character is one SVG in `critters/`, `npcs/` or `enemies/`. Its views sit
side by side on one page, each in a square box the size of the character, left
to right: `down`, `up`, `side`. So a three-view page is three boxes wide:

| Box | Page in world px | Page in drawing px |
|---|---|---|
| 32 by 32 (player, villagers) | 96 by 32 | 768 by 256 px |
| 24 by 24 (larger wild critters) | 72 by 24 | 576 by 192 px |
| 16 by 16 (small wild critters) | 48 by 16 | 384 by 128 px |

Enemies and the boss only face down (an enemy in the game has no facing), so
their page is one box: 192 by 192 px for a 24 world px enemy, 384 by 384 px
for the 48 world px boss. The side view faces right; the engine mirrors it for
left. The exporter finds parts by id, so where a view sits on the page only
matters for reviewing in Inkscape. Each view's parts sit in a plain group
`view_down`, `view_up` or `view_side`, listed back to front.

### Markers

The `<view>_feet` and `<view>_<part>_pivot` markers are plain `<circle>`
elements with `r="2"`, no stroke and a palette fill. The drawings use
`#262b44` for feet and `#e43b44` for pivots. Each marker is a direct child of
its view's group, never inside a part.

- `<view>_feet` marks the ground point under the character, at the bottom
  centre of its box. The part JSON measures every part from it. Critters
  that hover, like the firefly, mark the ground under them.
- `<view>_<part>_pivot` marks the point a part turns, squashes, wiggles or
  puffs up about, such as the base of an ear or tail, or the slime's feet.

`make art` exports each part with `--export-id-only`, so the markers never
show in the part PNGs.

### Spare parts

Spare expression parts are `eyes_closed` and `eyes_happy` on the playable
critters and villagers, `mouth_happy` on enemies, and `eyes_closed` and
`mouth_happy` on the boss. Each one is a normal visible object in the drawing,
stacked just behind the part it replaces (the open `eyes` or the pouting
`mouth`), so the page shows the default face. They are exported like every
other part, and the game keeps a spare part hidden unless a rig shows it: the
closed eyes for a blink (or the boss's sulk), the happy eyes for joy, and for
a defeated enemy the happy mouth in place of the pout with the `brows` hidden.
No rig shows them yet: the playable characters' rigs in `assets/data/rigs/`
(one `<id>.json` per species, such as `fox.json`) blink by squashing the open
`eyes` in code.

### Playable critters

In `assets-src/sprites/critters/`, a 32 world px box, three views, one
drawing per species in `internal/avatar`, in the order the title shows them.
The bunny and the hedgehog are recoloured copies of the fox with their own
ears and tail (and spines). The pony is built on the horse's parts, and the
dancer and the explorer on the star doll's body (the same round head, ears,
legs and pivots), each with its own hair and outfit. The four little monsters
are drawn from scratch, each with its own silhouette. Every character is an
original drawn for this game.

Every playable character has the fox's parts in every view (`tail`, `body`,
`foot_left`, `foot_right`, `ear_left`, `ear_right`, `head`) and `eyes` in
`down` and `side`, which a test in `internal/assets/characters_test.go`
requires of every species in `internal/avatar`. Each also has the spare
`eyes_closed` and `eyes_happy` in `down` and `side`, and pivots on `body`,
`head`, both ears and `tail`. A character without real ears or a tail gives
those parts another job: a doll's ears are skin and her tail is something at
her back, the puddlefin's ears are its cheek fins, the leafling's tail is its
leaf, and the zapbug's ears are its antennae.

| Drawing | Page | Coat (fill / outline) | Parts in every view | Extra parts | Pivots |
|---|---|---|---|---|---|
| `fox.svg` | 768 by 256 px | `#f77622` / `#be4a2f`, cream belly and muzzle | `tail`, `body`, `foot_left`, `foot_right`, `ear_left`, `ear_right`, `head` | `muzzle`, `nose`, `eyes`, `eyes_closed`, `eyes_happy` in `down` and `side` | `body`, `head`, `ear_left`, `ear_right`, `tail`; `muzzle` and `nose` in `down` and `side` |
| `bunny.svg` | 768 by 256 px | `#ead4aa` / `#c28569`, long ears, puff tail | as the fox | `eyes`, `eyes_closed`, `eyes_happy` in `down` and `side` (the muzzle and nose are drawn inside `head`) | `body`, `head`, `ear_left`, `ear_right`, `tail` |
| `hedgehog.svg` | 768 by 256 px | `#b86f50` / `#733e39`, cream face | as the fox, plus `spines` | `eyes`, `eyes_closed`, `eyes_happy` in `down` and `side` (the muzzle and nose are drawn inside `head`) | `body`, `head`, `ear_left`, `ear_right`, `tail`, `spines` |
| `horse.svg` | 768 by 256 px | `#be4a2f` / `#733e39` chestnut; flaxen `#ead4aa` mane and tail hair, tan muzzle, white blaze and dark hooves keep their colours | as the fox, plus `mane` | `eyes`, `eyes_closed`, `eyes_happy` in `down` and `side` (the muzzle is drawn inside `head`) | `body`, `head`, `ear_left`, `ear_right`, `tail`, `mane` |
| `pony.svg` | 768 by 256 px | `#ffffff` / `#c0cbdc` white; a wider, lower body, short legs and small round ears; purple `#b55088` mane and tail hair, peach muzzle and dark hooves keep their colours | as the horse | as the horse | as the horse |
| `doll_star.svg` | 768 by 256 px | `#0099db` / `#124e89`, the blue dress and shoes; peach skin, dark brown curly hair in two puffs with a yellow star clip, white collar and white bow (`tail`) keep their colours | as the fox, plus `hair` | `hair_back` and `eyes`, `eyes_closed`, `eyes_happy` in `down` and `side` | `body`, `head`, `ear_left`, `ear_right`, `tail`, `hair`; `hair_back` in `down` and `side` |
| `doll_dancer.svg` | 768 by 256 px | `#b55088` / `#68386c`, the leotard, tutu and slippers; brown skin, navy-black hair in a bun with a white ribbon, and the slippers' ribbons keep their colours; the back layer of the tutu is her `tail` | as the star doll | as the star doll | as the star doll |
| `doll_explorer.svg` | 768 by 256 px | `#3e8948` / `#265c42`, the shirt and shorts; peach freckled skin, ginger braids, sand sun hat, belt, boots, socks and the brown backpack (`tail`) keep their colours | as the star doll | as the star doll (the sun hat is drawn inside `hair`) | as the star doll |
| `emberpup.svg` | 768 by 256 px | `#e43b44` / `#a22633` red fur; cream belly and muzzle, peach cheeks, ember spots and the yellow-orange flames keep their colours | as the fox, plus `flame` and `tail_flame` | `eyes`, `eyes_closed`, `eyes_happy` in `down` and `side` | `body`, `head`, `ear_left`, `ear_right`, `tail`, `flame`, `tail_flame` (at the tail's pivot) |
| `puddlefin.svg` | 768 by 256 px | `#0099db` / `#124e89` blue skin, a water-drop head; pale belly and face and the cyan fins (the cheek fins are `ear_left` and `ear_right`) keep their colours | as the fox, plus `tail_fin` | `eyes`, `eyes_closed`, `eyes_happy` in `down` and `side` | `body`, `head`, `ear_left`, `ear_right`, `tail`, `tail_fin` (at the tail's pivot) |
| `leafling.svg` | 768 by 256 px | `#b86f50` / `#733e39` seed brown, a bean-shaped head; cream belly and face and the green leaves (the big leaf is `tail`) keep their colours | as the fox, plus `sprout` | `eyes`, `eyes_closed`, `eyes_happy` in `down` and `side` | `body`, `head`, `ear_left`, `ear_right`, `tail`, `sprout` |
| `zapbug.svg` | 768 by 256 px | `#68386c` / `#3e2731` purple shell; cream face plate and belly, cyan wings and the yellow sparks keep their colours; the antennae are `ear_left` and `ear_right`, whose stalks take the coat's outline | as the fox, plus `wing_left` and `wing_right` | `eyes`, `eyes_closed`, `eyes_happy` in `down` and `side` | `body`, `head`, `ear_left`, `ear_right`, `tail`, `wing_left`, `wing_right` |

The coat column is each species' first coat, the one its PNGs are drawn
in; the game makes the other coats from them (see
[Coats recolour the fur parts](#export)). Every colour of a new character
that should keep its colour in every coat (a mane, hair, skin, a marking) is
drawn more than 24 RGB units off the blend from that fill to that outline,
and where it sits on the coat it also differs from every shared coat's fill
and outline so it stays visible on each.

**Placeholder exports.** The exports of the fox, bunny and hedgehog are real
`make art` exports. The nine added after them (`horse`, `pony`, `doll_star`,
`doll_dancer`, `doll_explorer`, `emberpup`, `puddlefin`, `leafling`,
`zapbug`) were drawn where Inkscape could not run, so their part PNGs and
part sheets in `assets/sprites/critters/<id>/` are placeholders at the names,
sizes and positions `make art` would give them. A human runs `make art` (with
`ART_ARGS=-force` if the SVGs are older than the placeholders) and checks
these characters with the checklist below.

The fox's muzzle and nose are their own parts because its rig,
`assets/data/rigs/fox.json`, bobs them on its walk. The bunny's and
hedgehog's rigs, `assets/data/rigs/bunny.json` and `hedgehog.json`, name no
`muzzle` or `nose`. A rig may only name parts its drawing has (see
[Lint](#lint-1)), so split them out of the bunny's or hedgehog's `head` the
same way before a rig names them.

### Villagers

In `assets-src/sprites/npcs/`, a 32 world px box, three views. Each villager
has the playable critters' part names (`tail`, `body`, `foot_left`,
`foot_right`, `ear_left`, `ear_right`, `head` in every view; `eyes`,
`eyes_closed`, `eyes_happy` in `down` and `side`) with pivots on `body`,
`head`, the ears and `tail`, plus parts of its own:

| Drawing | Page | Coat (fill / outline) | Own parts (each with a pivot) |
|---|---|---|---|
| `grandma_hedgehog.svg` | 768 by 256 px | `#e8b796` / `#c28569`, silver spines | `spines`, `shawl` |
| `baker_badger.svg` | 768 by 256 px | `#5a6988` / `#3a4466`, white face stripe | `apron`, `hat` (chef's hat) |
| `mayor_owl.svg` | 768 by 256 px | `#c28569` / `#733e39`, ear tufts | `sash` in every view; `glasses` in `down` and `side` |
| `pip_mouse.svg` | 768 by 256 px | `#c0cbdc` / `#8b9bb4`, big round ears | `scarf` |
| `beaver_woodcutter.svg` | 768 by 256 px | `#733e39` / `#3e2731`, paddle tail | `vest`, `hat` (woolly hat) |

### Wild critters

In `assets-src/sprites/critters/`, three views. `eyes` is in `down` and
`side`, and in `up` too where the eyes show from behind.

| Drawing | Box | Page | Parts per view | Pivots |
|---|---|---|---|---|
| `firefly.svg` | 16 | 384 by 128 px | `body`, `wing`, `glow`; `eyes` in `down` and `side` | `body`, `wing`, `glow` |
| `frog.svg` | 16 | 384 by 128 px | `body`, `legs`, `eyes` | `body`, `legs`, `eyes` |
| `snail.svg` | 16 | 384 by 128 px | `body`, `shell`, `eyes` (on stalks) | `body`, `shell`, `eyes` |
| `bird.svg` | 16 | 384 by 128 px | `body`, `wing`, `tail`; `eyes` in `down` and `side` | `body`, `wing`, `tail` |
| `squirrel.svg` | 24 | 576 by 192 px | `body`, `tail`; `eyes` in `down` and `side` | `body`, `tail` |
| `butterfly.svg` | 16 | 384 by 128 px | `body`, `wing`; `eyes` in `down` and `side` | `body`, `wing` |
| `ladybug.svg` | 16 | 384 by 128 px | `body`; `eyes` in `down` and `side` | `body` |
| `dragonfly.svg` | 16 | 384 by 128 px | `body`, `wing`; `eyes` in `down` and `side` | `body`, `wing` |
| `caterpillar.svg` | 16 | 384 by 128 px | `body`; `eyes` in `down` and `side` | `body` |
| `fawn.svg` | 24 | 576 by 192 px | `body`; `eyes` in `down` and `side` | `body` |
| `raccoon.svg` | 24 | 576 by 192 px | `body`; `eyes` in `down` and `side` | `body` |
| `turtle.svg` | 16 | 384 by 128 px | `body`; `eyes` in `down` and `side` | `body` |
| `seal.svg` | 24 | 576 by 192 px | `body`; `eyes` in `down` and `side` | `body` |
| `bat.svg` | 16 | 384 by 128 px | `body`, `wing`; `eyes` in `down` and `side` | `body`, `wing` |
| `mole.svg` | 16 | 384 by 128 px | `body`; `eyes` in `down` and `side` | `body` |

The three new fliers, the butterfly, the dragonfly and the bat, keep their
wings a part of their own with a pivot: every wild critter's idle is the
shared `wing` wiggle, so they flap with no rig of their own. The other seven
new critters have no `wing` part.

**Placeholder exports.** The ten wild critters added in M8 (the PLAN item
"Ten more critters") were drawn where Inkscape could not run, so their part
PNGs and part sheets in `assets/sprites/critters/<id>/` and their stickers
`assets/sprites/stickers/<id>.png` are placeholders at the names, sizes and
positions `make art` would give them. A human runs `make art` (with
`ART_ARGS=-force` if the SVGs are older than the placeholders) and checks
them with the checklist below.

### Enemies and the boss

In `assets-src/sprites/enemies/`, `down` view only. Grumpy, never scary:
furrowed `brows` and a pouting `mouth`, a spare `mouth_happy` for when they are
defeated, and no fangs, claws or red eyes. The telegraph is a motion in code
(squash, shake, puff up), so the art's job is to keep the moving bits as
separate parts with pivots.

| Drawing | Box | Page | Parts | Pivots | Telegraph |
|---|---|---|---|---|---|
| `sulky_slime.svg` | 24 | 192 by 192 px | `body`, `shine`, `eyes`, `brows`, `mouth`, `mouth_happy` | `body` (at its feet), `shine`, `brows` | the body squashes and stretches, the shine flashes |
| `thistle_beast.svg` | 24 | 192 by 192 px | `spikes`, `leaf_left`, `leaf_right`, `body`, `eyes`, `brows`, `mouth`, `mouth_happy` | `body`, `spikes`, `leaf_left`, `leaf_right`, `brows` | the spikes bristle and the leaves flap |
| `grumpy_mushroom.svg` | 24 | 192 by 192 px | `stem`, `body`, `cap`, `eyes`, `brows`, `mouth`, `mouth_happy` | `body`, `stem`, `cap`, `brows` | the cap puffs up, the stem stretches |
| `rolling_pinecone.svg` | 24 | 192 by 192 px | `body`, `scales`, `eyes`, `brows`, `mouth`, `mouth_happy` | `body` (at its feet) | a shiver and tuck-in before it rolls, then the whole drawing spins |
| `buzzy_bee.svg` | 24 | 192 by 192 px | `wings`, `body`, `cheeks`, `eyes`, `brows`, `mouth`, `mouth_happy` | none | the telegraph before its lazy wave pass is a code motion, not a rig pose |
| `grumbling_grub.svg` (boss) | 48 | 384 by 384 px | 19: `segment_1`, `segment_2`, `segment_3`, `body`, `foot_left`, `foot_right`, `foot_mid_left`, `foot_mid_right`, `foot_back_left`, `foot_back_right`, `feeler_left`, `feeler_right`, `head`, `cheeks`, `eyes`, `eyes_closed`, `brows`, `mouth`, `mouth_happy` | `body`, `segment_1`, `segment_2`, `segment_3`, `head`, `feeler_left`, `feeler_right`, `brows` | the segments wiggle before it rolls, the head rears back before it spits, the feelers droop when it sulks |
| `bristlecone.svg` (boss) | 48 | 384 by 384 px | 11: `root_left`, `root_right`, `branch_left`, `branch_right`, `body`, `needles`, `cheeks`, `eyes`, `brows`, `mouth`, `mouth_happy` | `body` (at its feet), `branch_left`, `branch_right`, `needles`, `brows` | it shakes before it rolls then spins as it goes, its needle tuft sheds pinecones when it bumps a wall, and it droops while dizzy |
| `cranky_crab.svg` (boss) | 48 | 384 by 384 px | 8: `claw_left`, `claw_right`, `body`, `cheeks`, `eyes`, `brows`, `mouth`, `mouth_happy` | `body` (at its feet) | it shakes before it scuttles sideways, its cheeks puff up before a bubble spit, and it droops while tired |
| `queen_grumblebee.svg` (boss) | 48 | 384 by 384 px | 9: `roots`, `nest`, `wings`, `body`, `cheeks`, `eyes`, `brows`, `mouth`, `mouth_happy` | none | she buzzes in place before a wavy flight pass, her cheeks puff up before a honey-blob spit, and she droops while resting on the root knot |

The Grumpy Mushroom's red is only on its cap, never in its eyes.

### Stickers

One sticker per wild critter species, named after its id in
`assets/critters.json`, at `assets-src/sprites/stickers/<id>.svg`. A quest or
boss reward sticker, such as `tree_waker` for finishing The Sleepy Tree,
follows the same recipe at `assets-src/sprites/stickers/<id>.svg`, named
after the reward instead of a critter id. Each is
192 by 192 px (96 by 96 CSS px): the critter's down view, scaled up and
centred, on a rounded square in its home's colour, inside a white `#ffffff`
sticker border at least 8 px wide (the drawings use 12 px) with a pale
`#c0cbdc` edge.

| Drawing | Page | Background |
|---|---|---|
| `stickers/bird.svg` | 192 by 192 px | `#63c74d`, Sunny Meadow |
| `stickers/firefly.svg` | 192 by 192 px | `#124e89`, the Lily Pond at night |
| `stickers/frog.svg` | 192 by 192 px | `#2ce8f5`, the Lily Pond |
| `stickers/snail.svg` | 192 by 192 px | `#63c74d`, Sunny Meadow |
| `stickers/squirrel.svg` | 192 by 192 px | `#63c74d`, Sunny Meadow |
| `stickers/butterfly.svg` | 192 by 192 px | `#63c74d`, Sunny Meadow |
| `stickers/ladybug.svg` | 192 by 192 px | `#63c74d`, Sunny Meadow |
| `stickers/dragonfly.svg` | 192 by 192 px | `#2ce8f5`, the Lily Pond |
| `stickers/caterpillar.svg` | 192 by 192 px | `#3e8948`, the Woods |
| `stickers/fawn.svg` | 192 by 192 px | `#3e8948`, the Woods |
| `stickers/raccoon.svg` | 192 by 192 px | `#3e8948`, the Woods |
| `stickers/turtle.svg` | 192 by 192 px | `#e8b796`, Pebble Beach |
| `stickers/seal.svg` | 192 by 192 px | `#e8b796`, Pebble Beach |
| `stickers/bat.svg` | 192 by 192 px | `#5a6988`, the Glow Cave |
| `stickers/mole.svg` | 192 by 192 px | `#5a6988`, the Glow Cave |
| `stickers/tree_waker.svg` | 192 by 192 px | `#0099db`, sky blue, the Sleepy Tree quest reward |

### Hats

One drawing per hat item (an item with `"hat": true` in
`assets/data/items.json`), named after its item id, at
`assets-src/sprites/hats/<id>.svg`. Each is 128 by 128 px (16 by 16 world
px) on a transparent page, drawn as seen from the front with the light from
the top-left, an 8 px outline with round joins and caps, never in ink or
black. The hat sits low on the page: the game rests it centred on the head
part of the playable critter, with the bottom quarter of the page (32 px)
overlapping the top of the head, so keep the brim or band in that quarter
and the rest of the hat above it. The same drawing is used in the down, up
and side views (mirrored with the side view).

| Drawing | Page | Notes |
|---|---|---|
| `hats/grandmas_hat.svg` | 128 by 128 px | Grandma's Hat: the light tan sun hat of the `hat_64` icon, wood brown outline, poppy red band and a daisy |
| `hats/glow_hat.svg` | 128 by 128 px | The Glow Hat: a sunny yellow pointed cap with a marigold band and outline, sky cyan sparkles and a white bobble |
| `hats/leaf_crown.svg` | 128 by 128 px | The Leaf Crown: five leaf green leaves with a pine green outline on a wood brown headband, like the `leaf_crown_64` icon |

**Placeholder exports.** The three were drawn where Inkscape could not run,
so `assets/sprites/hats/<id>.png` are simple placeholders at the size `make
art` would give them. A human runs `make art` (with `ART_ARGS=-force` if the
SVGs are older than the placeholders) and checks them on the critter.

### Portraits

Three faces for each character who speaks: the five villagers and the
bosses (the Grumbling Grub, the Bristlecone, the Cranky Crab and the Queen
Grumblebee). A portrait
is `assets-src/sprites/portraits/<id>_<face>.svg`,
320 by 320 px (160 by 160 CSS px), with the face `neutral`, `happy` or `sad`
(the dialogue format's `face` values). It shows the head and shoulders on the
style sheet's portrait card (peach `#e8b796` with a cream `#ead4aa` inner
card), in the same colours and clothing as the character's down view.

The parts that change between faces sit in two groups, `<g id="eyes">` and
`<g id="mouth">`. Everything outside them is the same in a character's three
files, so the faces stay one character. To make a new face, copy a file and
change only what is inside those two groups.

| Character | Drawings (320 by 320 px each) | Notes |
|---|---|---|
| `grandma_hedgehog` | `portraits/grandma_hedgehog_neutral.svg`, `portraits/grandma_hedgehog_happy.svg`, `portraits/grandma_hedgehog_sad.svg` | |
| `baker_badger` | `portraits/baker_badger_neutral.svg`, `portraits/baker_badger_happy.svg`, `portraits/baker_badger_sad.svg` | Chef's hat sits a little higher than in the world drawing, clear of the sad brows |
| `mayor_owl` | `portraits/mayor_owl_neutral.svg`, `portraits/mayor_owl_happy.svg`, `portraits/mayor_owl_sad.svg` | The mouth group is the beak; the glasses come after the eyes group so they draw over the eyes |
| `pip_mouse` | `portraits/pip_mouse_neutral.svg`, `portraits/pip_mouse_happy.svg`, `portraits/pip_mouse_sad.svg` | |
| `beaver_woodcutter` | `portraits/beaver_woodcutter_neutral.svg`, `portraits/beaver_woodcutter_happy.svg`, `portraits/beaver_woodcutter_sad.svg` | Front teeth are drawn in each mouth; woolly hat sits a little higher, clear of the sad brows |
| `grumbling_grub` | `portraits/grumbling_grub_neutral.svg`, `portraits/grumbling_grub_happy.svg`, `portraits/grumbling_grub_sad.svg` | The boss scaled to 0.8 in its colours; its furrowed brows sit outside both groups, so it looks grumpy in every face; no red, no fangs |
| `bristlecone` | `portraits/bristlecone_neutral.svg`, `portraits/bristlecone_happy.svg`, `portraits/bristlecone_sad.svg` | The boss scaled to 0.8 in its colours; its furrowed brows sit outside both groups, so it looks grumpy in every face; no red, no fangs |
| `cranky_crab` | `portraits/cranky_crab_neutral.svg`, `portraits/cranky_crab_happy.svg`, `portraits/cranky_crab_sad.svg` | The boss in its colours; its furrowed brows sit outside both groups, so it looks grumpy in every face; no red, no fangs |
| `queen_grumblebee` | `portraits/queen_grumblebee_neutral.svg`, `portraits/queen_grumblebee_happy.svg`, `portraits/queen_grumblebee_sad.svg` | The boss in its colours; its furrowed brows sit outside both groups, so it looks grumpy in every face; no red, no fangs |

The villagers' faces: neutral has open eyes and a gentle smile; happy has
eyes squeezed into arcs and an open smile; sad has smaller, lowered eyes,
worried brows and a tear, and a little frown.

### Export

- A character becomes one PNG per `<view>_<part>` object plus a JSON file
  that gives each part's box and pivot from the `<view>_feet` marker, in
  `assets/sprites/<folder>/<name>/` (for example
  `assets/sprites/critters/fox/` with `fox.json`).
- A sticker, portrait or hat becomes one PNG of its page at the mirrored
  path, `assets/sprites/stickers/<id>.png`,
  `assets/sprites/portraits/<id>_<face>.png` or
  `assets/sprites/hats/<id>.png`.
- **The PNGs and part JSON are committed.** `make art` exported them from
  the SVG sources, and a human with Inkscape 1.x runs it again after changing
  a drawing (see the checklist below).
- **Exported PNGs have at most 256 colours.** `make art` passes every PNG it
  writes through `tools/art/pngopt`: a median cut to 256 colours with no
  dithering, then whichever of the palette and truecolour encodings is
  smallest. A PNG with 256 colours or fewer keeps its exact pixels, fully
  transparent and fully opaque pixels stay so, and the size never changes.
  Soft edges and gradients can lose a little colour precision. A PNG that
  must keep every colour (because a test or a recolour depends on its exact
  pixels) goes in `tools/art/lossless.txt`, one path or glob per line
  relative to `assets/`. `make artopt` applies the same to the PNGs already
  in `assets/` without Inkscape. After an export, compare a few critters and
  portraits on the tablet against their drawings.
- **The game draws the exported parts.** The playable critters, villagers,
  wild critters, enemies and the boss are built from their part PNGs, placed
  by their exported part sheets; no character is a shape drawn in code. The
  bunny's and hedgehog's sheets, `assets/sprites/critters/bunny/bunny.json`
  and `hedgehog/hedgehog.json`, are exported from `bunny.svg` and
  `hedgehog.svg` like the fox's, not written by hand. The nine newer
  playable characters' sheets and PNGs are still placeholders until `make
  art` runs (see [Playable critters](#playable-critters)), and so are the
  ten M8 wild critters' sheets, PNGs and stickers (see
  [Wild critters](#wild-critters)). Every playable
  character's rig, `assets/data/rigs/<id>.json`, names only parts its sheet
  has. The dialogue box shows the villagers' portraits;
  the quest celebration still draws a placeholder head in code; the
  backpack's Sticker Book shows the exported stickers.
- **Coats recolour the fur parts.** A playable critter is drawn in the coat
  of the table above, its species' first coat; the title also offers grey,
  pink and yellow (the coats are listed in `internal/avatar`). For another
  coat the game recolours the fur parts' PNGs once, when it loads them:
  `body`, `head`, `ear_left`, `ear_right`, `tail`, `foot_left`, `foot_right`
  and `spines`. A pixel close to the blend from the drawing's fill colour to
  its outline colour becomes the same blend of the coat's fill and outline,
  with its alpha kept. The fox's fur shade `#d77643` (its feet, far ear, ear
  backs and a band on its tail) counts as fur too, part way along that
  blend. Every other colour keeps its pixels: the eyes, the fox's cream belly,
  `#e4a672` highlight and pink inner ears, and the hedgehog's cream face, dark
  spines and peach and taupe feet. The `eyes`,
  `eyes_closed`, `eyes_happy`, `muzzle` and `nose` parts are never
  recoloured. So keep a playable critter's fur in its fill, its outline and
  blends between them; a new fur shade off that blend stays as drawn in
  every coat unless `internal/avatar` lists it.

### Lint

`go test ./assets-src/...` (part of `make test`) checks what a machine can.

For every character drawing (`sprites/critters/`, `sprites/npcs/`,
`sprites/enemies/`):

- it has a row in the manifest in `assets-src/art_test.go` with its page size
  in world px, and every `.svg` in those folders has a row;
- the palette, gradient, filter, `<image>`, `<text>` and 4 px minimum
  thickness rules, as for every drawing;
- the props' outline rule: at least one shape has an 8 px outline, every
  stroke has round joins and caps, and no stroke is ink `#181425` or black;
- the page is as wide as its views side by side: three boxes for `critters/`
  and `npcs/`, one for `enemies/`;
- every view the folder needs is there; every view has at least one part and
  a `<view>_feet` marker;
- every `<view>_<part>_pivot` has its part `<view>_<part>`;
- no `<view>_` id sits inside another `<view>_` object (`make art` would
  export it as its own part);
- no id is used twice;
- every drawing has its folder's required parts: in `critters/`, `body` and
  `eyes` in `down` and `side` and `body` in `up`; in `npcs/`, the playable
  critters' part names (with the spare eyes); in `enemies/`, `body`, `eyes`,
  `brows`, `mouth` and `mouth_happy`;
- nothing inside an enemy's `eyes` is filled or stroked in a red
  (`#e43b44`, `#a22633`, `#ff0044`);
- every species in `assets/critters.json` and every enemy in
  `assets/data/enemies.json` has a drawing at
  `assets-src/sprites/<sprite>.svg`;
- every rig in `assets/data/rigs/` has a drawing at
  `assets-src/sprites/<sprite>.svg`, and every part its animations name is a
  `<view>_<part>` in that drawing (the game refuses a rig that names a part
  no view has).

For hats:

- every drawing in `sprites/hats/` has a row in the manifest in
  `assets-src/art_test.go` (16 by 16 world px) and passes the palette,
  gradient, filter, `<image>`, `<text>` and 4 px rules;
- the content lint (`internal/content`) reports a hat item with no
  `assets/sprites/hats/<id>.png`, for example `item glow_hat: no hat image
  sprites/hats/glow_hat.png`.

For stickers and portraits:

- they are rows in the `uiArt` manifest in
  [`assets-src/sprites/ui_art_test.go`](../assets-src/sprites/ui_art_test.go)
  with their page size in drawing px, and pass its lint (see
  [Lint](#lint) under UI, effects and emotes), which also rejects an
  unlisted `.svg` in `stickers/` or `portraits/`;
- every sticker has a `#ffffff` stroke at least 8 px wide, and every species
  in `assets/critters.json` has a sticker named after its id;
- every portrait is named `<id>_<face>.svg` with the face `neutral`, `happy`
  or `sad`; each character has all three faces; each face has a
  `<g id="eyes">` and a `<g id="mouth">` group; and a character's three faces
  draw the same thing outside those groups (comments, whitespace and the
  order of attributes don't count).

So when you add a character, sticker or portrait, add its manifest row and its
row in the tables above. The lint can't judge whether a drawing is cute or
grumpy-not-scary; the checklist below is for that.

### Human sign-off checklist for characters, stickers and portraits

- [ ] Install Inkscape 1.x and run `make art ART_ARGS=-force` (add
      `INKSCAPE=/path/to/inkscape` when it is not on `PATH`).
- [ ] Run the game and check that the fox stands, blinks and walks with its
      exported parts.
- [ ] Pick every coat of every playable character on the title and play a
      little with each: the fur (a doll's outfit) and outline take the coat's
      colours with no stray unrecoloured pixels, and the eyes, muzzle, nose,
      cream belly or face, the hedgehog's spines, the manes, the dolls' skin
      and hair and the little monsters' markings keep theirs. If a coat looks
      wrong, the fallback is one coat per species with the title's colour
      step hidden.
- [ ] Check the part PNGs and JSON in `assets/sprites/critters/<name>/`,
      `assets/sprites/npcs/<name>/` and `assets/sprites/enemies/<name>/`: one
      PNG for every part in the tables above, spare parts included, nothing
      cut off, no marker circles showing; and a `<name>.json` whose parts
      sit where the drawing has them and turn about their pivots.
- [ ] Check the PNGs in `assets/sprites/stickers/` and
      `assets/sprites/portraits/`: one for every row above, at 192 by 192 px
      and 320 by 320 px.
- [ ] View the characters, stickers and portraits on the tablet: serve the
      repository root as in
      [Viewing the style sheet on the tablet](#viewing-the-style-sheet-on-the-tablet)
      and open `http://<computer-ip>:8080/assets-src/sprites/<folder>/<name>.svg`,
      or put the exported PNGs on a throwaway page in the ignored `build/`
      folder. Check that every character reads at arm's length and looks
      cute, and that a portrait's three faces read as neutral, happy and sad.
- [ ] Confirm the enemies and the boss read as grumpy, never scary: furrowed
      brows and a pout, no fangs, claws or red eyes. Confirm their happy face
      reads as happy: in Inkscape, hide `down_brows` and `down_mouth` to see
      the `down_mouth_happy` underneath.
- [ ] Show the characters, stickers and portraits to the kids and ask who
      each one is and how it feels.
- [ ] Fix anything that looks wrong in the SVG sources, keeping
      `go test ./assets-src/...` green, update the tables above, and run
      `make art` again.
