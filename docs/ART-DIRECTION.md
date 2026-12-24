# Art direction: characters in 3D

What the characters of [v2](../v2/README.md) look like, and why. #133 asked the question:
keep the flat sprites, or make about 30 characters (critters, villagers, enemies and
bosses) in 3D.

## The decision

**The characters are 3D models.** This was confirmed in #133 on 22 December 2026, before
the two foxes below were compared. The comparison did not reopen it. It showed what 3D
costs, and helped to choose how the models are made.

**The models are built from primitives in code, like the props. This is settled.** The
code-built fox was chosen on 23 December 2026, after comparing it on the tablet. No model
is made in Blender, which was the alternative. The other reasons:

- The [props](../v2/README.md#props) are made this way, so characters and props get the
  same look and are built with the same tools.
- It needs no Blender, no export and no texture to convert.
- The fox made this way moves like the sprite did.

**A human has checked the game on the tablet with the fox and the villagers as such models,
and it holds 60 FPS.** No check with the characters that came in later is recorded yet.

All 41 characters now exist as such models, and v2 draws no character as a sprite. The
[game shows](../v2/README.md#characters) the fox, the villagers, the enemies and the wild
critters, of which one can follow the fox as its companion. The bosses and the other 11
playable critters come in with the parts of the game that need them. The art bible tells
[how they are built](ART-BIBLE.md#how-3d-characters-are-built).

## The two foxes

The same fox was made in both ways, and the
[art spike page](../v2/README.md#the-art-spike-page) showed them side by side. Now that the
choice is made, the page shows only the primitives fox.

- **The sprite** was the fox of v1: drawings of its parts, moved in code. v2 no longer has
  the code that drew it, but commit `8af5483` (#161) on `main` still does.
- **The primitives fox** is `FOX` in [`playable.ts`](../v2/src/render/models/playable.ts):
  balls and cones in flat palette colours, with one bone per part. It has the sprite's
  proportions, and it moves by the same rig, `assets/data/rigs/fox.json`: idle, blink,
  walk, swing, hurt and nap. It has the same faces, coats and hats too.

## The comparison

Each number is for one fox, without a hat.

| Style              | [Download size](#download-size) | [Triangles](#triangles-draw-calls-and-texture-memory) | [Draw calls](#triangles-draw-calls-and-texture-memory) | [Texture memory](#triangles-draw-calls-and-texture-memory) |
| ------------------ | ------------------------------- | ----------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------- |
| Sprite             | 47 898 bytes                    | 22                                                    | 1                                                      | 1 048 576 bytes                                            |
| Primitives in code | 5 614 bytes                     | 1 492                                                 | 1                                                      | 1 024 bytes                                                |

What the numbers say:

- **Draw calls do not decide it.** Both cost one per character.
- **The primitives fox hardly needs textures.** Its 1 024 bytes are not a picture but the
  places of its bones, which three.js keeps in a small texture. Its shape takes memory
  instead: 303 096 bytes, about 30 % of what the sprite's texture took.
- **The primitives fox has far more triangles.** The tablet keeps up with them.
- **The primitives fox counts towards the [bundle size](../v2/README.md#bundle-size)**,
  because it is code, and the sprite's drawings did not. But characters share most of that
  code: the fox adds 5 254 bytes, the bunny after it only 625, and
  [all 12 playable critters](#the-bundle-with-more-critters) together 8 820.
- **All 41 characters fit in the bundle.** With them the game is
  [186 469 bytes](#the-bundle-with-all-41-characters), which leaves 63 531 bytes of the
  budget of 250 000.

### How the numbers were measured

On 23 December 2026, on a computer and without a browser. Run the commands in `v2/`, after
`npm install`. The commits `2f1d1ad` and `a582789` below belong to the pull request
for #162, which made the characters. Look for them there if they are not on `main`.

#### Download size

As sent over the network, so with JSON and JavaScript gzipped. The code that all sprites
shared is not counted.

- **The sprite** is its 31 drawings, its part sheet and its rig, which v1 still uses:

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

This script builds the primitives fox and prints its three numbers, and the memory that
its shape takes. The [art spike page](../v2/README.md#the-art-spike-page) shows triangles
and draw calls too, and should give the same.

```sh
node --input-type=module <<'EOF'
import { readFileSync } from "node:fs";
import { runnerImport } from "vite";

const load = async (path) => (await runnerImport(path)).module;
const { createCharacterModel } = await load(
  "./src/render/models/characterModel.ts",
);
const { FOX } = await load("./src/render/models/playable.ts");

const rig = JSON.parse(readFileSync("../assets/data/rigs/fox.json"));
const { object, mesh } = createCharacterModel(FOX, { rig });
mesh.skeleton.computeBoneTexture();

let [drawCalls, triangles] = [0, 0];
object.traverse(({ isMesh, geometry }) => {
  if (isMesh) {
    drawCalls += 1;
    triangles += (geometry.index ?? geometry.attributes.position).count / 3;
  }
});
const { attributes, index } = mesh.geometry;
const shape = [...Object.values(attributes), index];
console.log({
  drawCalls,
  triangles,
  textureBytes: mesh.skeleton.boneTexture.image.data.byteLength,
  shapeBytes: shape.reduce((sum, { array }) => sum + array.byteLength, 0),
});
EOF
```

The sprite needs its old code. At commit `8af5483`, this section has a script that builds
both foxes. They face the viewer there; from behind, the sprite has 16 triangles, because
its face does not show.

## What is left to do

Nothing for the choice itself. The way is chosen, and the game has been checked on the
tablet with the fox and the villagers as models. The hours that each style took were not
written down, and the choice was made without them.
