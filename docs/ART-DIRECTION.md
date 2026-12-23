# Art direction: characters in 3D

What the characters of [v2](../v2/README.md) will look like, why, and what still has to
be checked. #133 asked the question: keep the flat sprites, or make about 30 characters
(critters, villagers, enemies and bosses) in 3D.

**Nothing in this document has been measured on the tablet yet, and nobody has compared
the looks.** The Blender model does not exist yet either. [What is left to do](#what-is-left-to-do)
lists the steps for the person who does that. Delete this paragraph once they are done.

## The decision

**The characters become 3D models.** This was confirmed in #133 on 22 December 2026, before
the spikes were made. The spikes below do not reopen it. They show what it costs, and which
way of making the models to use.

**The models are built from primitives in code, like the props.** The alternative is a
glTF model made in Blender, which we measure beside it. #133 does not say which of the two
to use. This document chose on 23 December 2026, for these reasons:

- The [props](../v2/README.md#props) are made this way, so characters and props get the
  same look and are built with the same tools.
- It needs no Blender, no export and no texture to convert.
- A fox made this way exists and walks.

### The way is provisional

3D is decided. Primitives in code are only the choice for now, until
[the table](#the-comparison) is filled in on the tablet and someone has compared the looks.
**Settle it before many more characters are built in 3D**, because each one would have to be
made again after a change.

Either of these would change the choice to Blender:

- The primitives fox does not look soft and friendly enough next to the sprite.
- The Blender fox looks clearly better, for a number of hours that we would accept about 30
  times over.

The game itself still shows [sprites](../v2/README.md#characters). The 3D fox is only on
the page below.

## The three spikes

All three are the same fox, on the [art spike page](../v2/README.md#the-art-spike-page).
Run `npm run dev` in `v2/` and open these at the address it prints:

| Spike                                     | Open                               | State                            |
| ----------------------------------------- | ---------------------------------- | -------------------------------- |
| All of them, side by side                 | `/art-spike.html`                  | The third slot shows only a text |
| The sprite, with its outline and shadow   | `/art-spike.html?style=sprite`     | Drawn as in the game             |
| A low-poly model built from primitives    | `/art-spike.html?style=primitives` | Built, with idle and walk        |
| A low-poly model made in Blender, as glTF | `/art-spike.html?style=gltf`       | **Not made yet**, only a text    |

Add `&count=30` after a `?style=` to show 30 foxes, as many as the characters we need.
**Nobody has looked at this page in a real browser yet.**

- **The sprite** is the fox of v1: drawings of its parts, moved in code. It can do more
  than the 3D spikes: it also has swing, hurt, nap, faces and coats.
- **The primitives fox** is [`foxModel.ts`](../v2/src/render/models/foxModel.ts): balls and
  cones in flat palette colours, with one bone per part. It has the sprite's proportions
  and its sizes and speeds for idle and walk. The page shows only the walk.
- **The Blender fox** does not exist. The page has the code to load it, but that code, for
  glTF and for KTX2 textures, has not been tried with a real model. The README says
  [what the file must hold](../v2/README.md#the-blender-model).

## The comparison

Each number is for one fox, except the frame times, which are for the whole picture with
the village. Empty cells have not been measured.

| Style              | Look | Frame time on the tablet, 1 fox | Frame time on the tablet, 30 foxes | [Download size](#download-size) | [Triangles](#triangles-draw-calls-and-texture-memory) | [Draw calls](#triangles-draw-calls-and-texture-memory) | [Texture memory](#triangles-draw-calls-and-texture-memory) | Hours to make |
| ------------------ | ---- | ------------------------------- | ---------------------------------- | ------------------------------- | ----------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------- | ------------- |
| Sprite             |      |                                 |                                    | 47 898 bytes                    | 22                                                    | 1                                                      | 1 048 576 bytes                                            |               |
| Primitives in code |      |                                 |                                    | 3 722 bytes                     | 1 484                                                 | 1                                                      | 1 024 bytes                                                |               |
| Blender glTF       |      |                                 |                                    |                                 |                                                       |                                                        |                                                            |               |

What the numbers say so far:

- **Draw calls do not decide it.** Both cost one per character.
- **The primitives fox hardly needs textures.** Its 1 024 bytes are not a picture but the
  places of its bones, which three.js keeps in a small texture. Its shape takes memory
  instead: 284 928 bytes, about a quarter of what the sprite's texture takes.
- **The primitives fox has far more triangles.** Whether 30 of them are too many for the
  tablet is what the empty cells have to tell.
- **The primitives fox counts towards the [bundle size](../v2/README.md#bundle-size)**,
  because it is code, and the sprite's drawings do not. 30 times 3 722 bytes is about
  112 kB, and only about 77 kB of that budget is left. The real growth will be smaller,
  because characters can share much of that code. Measure it again with the second one.

### How to measure on the tablet

Use the tablet of [the v2 slice](V2-SLICE.md#the-tablet), with Low Power Mode off and the
other tabs closed. The page is not part of the production build, so serve it with
`npm run dev -- --host` in `v2/` and open the `Network` address on the tablet.

1. **Look:** open `/art-spike.html` and compare the foxes side by side. Write down whether
   each looks soft and friendly, and which one you would choose.
2. **Frame time:** open each `?style=` with `&count=1` and then with `&count=30`. Wait until
   `Frame time` in the corner is steady, and write it down. It does not go below about
   16.7 ms on a screen of 60 Hz, so equal numbers there mean "fast enough", not "equally
   fast".
3. **Hours:** count the drawing or building, the bones, the animation and the export. Leave
   out the code of the page, which is made only once.

| What                     | Fill in |
| ------------------------ | ------- |
| Date of the measurements |         |
| Commit                   |         |

For the Blender fox, `Triangles` and `Draw calls` are on the page: subtract the reading with
`&count=1` from the one with `&count=2`. Its download size is the size of `fox.glb`. For its
texture memory, count 1 byte per pixel, the most that the compressed formats take, and a
third more if the texture has mipmaps: 65 536 bytes for 256 by 256 pixels without them.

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

- **The primitives fox** is what it adds to the game's JavaScript. Run
  `npm run build && npm run size`, add these lines at the end of `src/app/main.ts`, and run
  it again. It went from 173 398 to 177 120 bytes. Take the lines out afterwards.

  ```ts
  import { createFoxModel } from "../render/models/foxModel";
  console.log(createFoxModel);
  ```

  This includes parts of three.js that the game did not use before, which the next model
  would not add again.

#### Triangles, draw calls and texture memory

This script builds both foxes as the page does and prints the three numbers, and the memory
that the shape of the primitives fox takes. The foxes face the viewer, as on the page. From
behind, the sprite has 16 triangles, because its face does not show. The page shows
triangles and draw calls too, and should give the same.

```sh
node --input-type=module <<'EOF'
import { readFileSync } from "node:fs";
import { DataTexture, PerspectiveCamera } from "three";
import { runnerImport } from "vite";

const load = async (path) => (await runnerImport(path)).module;
const { createFoxModel } = await load("./src/render/models/foxModel.ts");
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
const { mesh } = createFoxModel();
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
const shape = Object.values(mesh.geometry.attributes);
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

- [ ] Make `assets/models/fox.glb` in Blender, with a KTX2 texture, as the
      [README](../v2/README.md#the-blender-model) describes
- [ ] [Measure](#how-to-measure-on-the-tablet) the three styles on the tablet, compare their
      looks, and fill in [the table](#the-comparison)
- [ ] Fill in the hours that each style took to make
- [ ] Confirm or change [the way the models are made](#the-way-is-provisional), and write it
      down there with the date
