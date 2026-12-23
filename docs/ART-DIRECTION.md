# Art direction: characters in 3D

What the characters of [v2](../v2/README.md) will look like, why, and what still has to
be checked. #133 asked the question: keep the flat sprites, or make about 30 characters
(critters, villagers, enemies and bosses) in 3D.

**The frame times and the hours in this document are not filled in yet.**
[What is left to do](#what-is-left-to-do) lists the steps for the person who does that.
Delete this paragraph once they are done.

## The decision

**The characters become 3D models.** This was confirmed in #133 on 22 December 2026, before
the spikes were made. The spikes below do not reopen it. They show what it costs, and
helped to choose how the models are made.

**The models are built from primitives in code, like the props. This is settled.** The
code-built fox was chosen on 23 December 2026, after comparing it on the tablet. No model
is made in Blender, which was the alternative. The other reasons:

- The [props](../v2/README.md#props) are made this way, so characters and props get the
  same look and are built with the same tools.
- It needs no Blender, no export and no texture to convert.
- A fox made this way exists, and moves like the sprite.

The game itself shows [the fox and the villagers](../v2/README.md#characters) as such
models.

## The three spikes

All three are the same fox. The [art spike page](../v2/README.md#the-art-spike-page) was
made to compare them side by side. Now that the choice is made, it shows only the
primitives fox: run `npm run dev` in `v2/` and open `/art-spike.html` at the address it
prints. Add `?count=30` to show 30 foxes, as many as the characters we need.

- **The sprite** is the fox of v1: drawings of its parts, moved in code. Unlike
  the 3D fox, it can also wear a hat.
- **The primitives fox** is `FOX` in [`playable.ts`](../v2/src/render/models/playable.ts):
  balls and cones in flat palette colours, with one bone per part. It has the sprite's
  proportions, and it moves by the same rig, `assets/data/rigs/fox.json`: idle, blink,
  walk, swing, hurt and nap. It has the same faces and coats too. The page shows only
  the walk, in the first coat.
- **The Blender fox** was never made, and will not be.

## The comparison

Each number is for one fox, except the frame times, which are for the whole picture with
the village. Empty cells have not been measured.

| Style              | Frame time on the tablet, 1 fox | Frame time on the tablet, 30 foxes | [Download size](#download-size) | [Triangles](#triangles-draw-calls-and-texture-memory) | [Draw calls](#triangles-draw-calls-and-texture-memory) | [Texture memory](#triangles-draw-calls-and-texture-memory) | Hours to make |
| ------------------ | ------------------------------- | ---------------------------------- | ------------------------------- | ----------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------- | ------------- |
| Sprite             |                                 |                                    | 47 898 bytes                    | 22                                                    | 1                                                      | 1 048 576 bytes                                            |               |
| Primitives in code |                                 |                                    | 5 614 bytes                     | 1 492                                                 | 1                                                      | 1 024 bytes                                                |               |

What the numbers say so far:

- **Draw calls do not decide it.** Both cost one per character.
- **The primitives fox hardly needs textures.** Its 1 024 bytes are not a picture but the
  places of its bones, which three.js keeps in a small texture. Its shape takes memory
  instead: 303 096 bytes, about 30 % of what the sprite's texture takes.
- **The primitives fox has far more triangles.** Whether 30 of them are too many for the
  tablet is what the empty cells have to tell.
- **The primitives fox counts towards the [bundle size](../v2/README.md#bundle-size)**,
  because it is code, and the sprite's drawings do not. But characters share most of that
  code: the fox adds 5 254 bytes, the bunny after it only 625, and
  [all 12 playable critters](#the-bundle-with-more-critters) together 8 820.
- **All 41 characters fit in the bundle.** With them the game is
  [186 469 bytes](#the-bundle-with-all-41-characters), which leaves 63 531 bytes of the
  budget of 250 000.

### How to measure on the tablet

Only the primitives fox can still be measured, because the page no longer shows the sprite.
Use the tablet of [the v2 slice](V2-SLICE.md#the-tablet), with Low Power Mode off and the
other tabs closed. The page is not part of the production build, so serve it with
`npm run dev -- --host` in `v2/` and open the `Network` address on the tablet.

1. **Frame time:** open `/art-spike.html` with `?count=1` and then with `?count=30`. Wait
   until `Frame time` in the corner is steady, and write it down. It does not go below
   about 16.7 ms on a screen of 60 Hz, so equal numbers
   there mean "fast enough", not "equally fast".
2. **Hours:** count the drawing or building, the bones and the animation. Leave out the
   code of the page, which is made only once.

| What                     | Fill in |
| ------------------------ | ------- |
| Date of the measurements |         |
| Commit                   |         |

### How the other numbers were measured

On 23 December 2026, on a computer and without a browser. Run the commands in `v2/`, after
`npm install`.

#### Download size

As sent over the network, so with JSON and JavaScript gzipped. The code that all sprites
share is not counted.

- **The sprite** is its 31 drawings, its part sheet and its rig:

  ```sh
  (cd ../assets && cat sprites/critters/fox/*.png &&
    gzip -9nc sprites/critters/fox/fox.json &&
    gzip -9nc data/rigs/fox.json) | wc -c
  ```

- **The primitives fox** is its rig, 360 bytes, and what it adds to the game's JavaScript,
  5 254 bytes. For the second number, take commit `2f1d1ad`, from before the game itself
  showed models. Run `npm run build && npm run size`, add these lines at the end of
  `src/app/main.ts`, take the other critters out of `playable.ts`, and run it again. It
  went from 173 398 to 178 652 bytes. Undo both changes afterwards.

  ```ts
  import { createCharacterModel } from "../render/models/characterModel";
  import { FOX } from "../render/models/playable";
  console.log(createCharacterModel(FOX));
  ```

  This includes parts of three.js that the game did not use before, which the next model
  does not add again.

  The other critters have to go because the bundler keeps some of their code, even if
  nothing uses them: a description that a function makes, such as `HORSE`, is a call that
  it does not dare to leave out.

#### The bundle with more critters

The gzipped size of the game's JavaScript, measured in the same way and at the same
commit:

| Critters in the bundle      | Total         | Added by them |
| --------------------------- | ------------- | ------------- |
| None                        | 173 398 bytes |               |
| The fox alone               | 178 652 bytes | 5 254 bytes   |
| The fox and the bunny       | 179 277 bytes | 5 879 bytes   |
| All 12 of the playable kind | 182 218 bytes | 8 820 bytes   |

For the fox and the bunny, keep the bunny in `playable.ts` too, and create both models in
the last line. For all 12, leave `playable.ts` as it is and add these lines instead:

```ts
import { createCharacterModel } from "../render/models/characterModel";
import { ROSTER } from "../render/models/roster";
console.log(ROSTER.playable.map((critter) => createCharacterModel(critter)));
```

#### The bundle with all 41 characters

On 23 December 2026, at commit `a582789`, the gzipped size of the game's JavaScript was
**186 469 bytes**. That is 74.6 % of the budget of 250 000 bytes, and **63 531 bytes are
left**.

To measure it, run `npm run build && npm run size`, without changing any code. The game
looks up its characters in the `ROSTER` of
[`roster.ts`](../v2/src/render/models/roster.ts), so all 41 are in the bundle, also those
that no map shows yet: 12 playable critters, 5 villagers, 15 wild critters, 5 enemies and
4 bosses.

Do not subtract the totals of the table above from this one to get the cost of the other
29 characters. The game changed in between: the hats came in, for example, and the code
that drew characters as sprites went out.

#### Triangles, draw calls and texture memory

This script builds both foxes as the page did when it had both. It needs commit `0e81c96`
or an older one, because v2 no longer has the code that loads a character's drawings. It
prints the three numbers, and the memory that the shape of the primitives fox takes. The
foxes face the viewer, as on the page. From behind, the sprite has 16 triangles, because
its face does not show. The page shows triangles and draw calls too, and should give the
same for the primitives fox.

```sh
node --input-type=module <<'EOF'
import { readFileSync } from "node:fs";
import { DataTexture, PerspectiveCamera } from "three";
import { runnerImport } from "vite";

const load = async (path) => (await runnerImport(path)).module;
const { createCharacterModel } = await load(
  "./src/render/models/characterModel.ts",
);
const { FOX } = await load("./src/render/models/playable.ts");
const { loadCharacterArt } = await load("./src/app/characterArt.ts");
const { createCharacterSprite } = await load(
  "./src/render/sprites/characterSprite.ts",
);

const file = (path) => readFileSync(`../assets/${path}`);
/** An image of the right size without its colours, which change no number here. */
const blankImage = (path) => {
  const [width, height] = [16, 20].map((at) => file(path).readUInt32BE(at));
  return new DataTexture(new Uint8Array(width * height * 4), width, height);
};
const art = await loadCharacterArt(
  {
    loadJson: async (path) => JSON.parse(file(path)),
    loadPartSheet: async (sprite) => {
      const sheet = JSON.parse(file(`sprites/${sprite}/fox.json`));
      const parts = Object.values(sheet.views).flatMap(({ parts }) => parts);
      const textures = parts.map(({ image }) => [
        image,
        blankImage(`sprites/${sprite}/${image}`),
      ]);
      return { sheet, textures: Object.fromEntries(textures) };
    },
  },
  { rig: "fox" },
);
const sprite = createCharacterSprite(art.character, art.texture, art.atlas);
const rig = JSON.parse(file("data/rigs/fox.json"));
const { mesh } = createCharacterModel(FOX, { rig });
const state = { position: { x: 0, y: 0, z: 0 }, facing: "down", walking: true };
sprite.update(
  { ...state, face: "default", lift: 0, dtSeconds: 0 },
  new PerspectiveCamera(),
);
mesh.skeleton.computeBoneTexture();

function report(name, object, texture) {
  let [drawCalls, triangles] = [0, 0];
  object.traverse(({ isMesh, geometry }) => {
    if (isMesh) {
      const all = (geometry.index ?? geometry.attributes.position).count;
      drawCalls += 1;
      triangles += Math.min(all, geometry.drawRange.count) / 3;
    }
  });
  const textureBytes = texture.image.data.byteLength;
  console.log(name, { drawCalls, triangles, textureBytes });
}
report("sprite", sprite.object, art.texture);
report("primitives", mesh, mesh.skeleton.boneTexture);
const { attributes, index } = mesh.geometry;
const shape = [...Object.values(attributes), index];
console.log({
  shapeBytes: shape.reduce((sum, { array }) => sum + array.byteLength, 0),
});
EOF
```

## What is left to do

A human has to do all of this. **#133 stays open after the merge until every box is
ticked**, or until the open steps have moved to a follow-up issue that is named here. #132
was closed while its tables in [V2-SLICE.md](V2-SLICE.md) were still empty. That must not
happen again.

- [ ] [Measure](#how-to-measure-on-the-tablet) the frame times of the primitives fox on the
      tablet, and fill in [the table](#the-comparison)
- [ ] Fill in the hours that each style took to make
- [x] Compare the looks on the tablet and settle [how the models are made](#the-decision):
      in code, on 23 December 2026
