import { describe, expect, it } from "vitest";
import { parseLayout } from "../anim/layout";
import { furImages, recolour } from "./recolour";

/** The RGBA bytes of an image with these pixels, each given as 0xrrggbbaa. */
function image(...pixels: number[]): Uint8ClampedArray {
  return new Uint8ClampedArray(
    pixels.flatMap((p) => [p >>> 24, (p >> 16) & 0xff, (p >> 8) & 0xff, p]),
  );
}

describe("recolour", () => {
  it.each([
    {
      name: "fox fur becomes grey fur",
      species: "fox",
      coat: "grey",
      from: 0xf77622ff,
      to: 0x8b9bb4ff,
    },
    {
      name: "fox outline becomes grey outline",
      species: "fox",
      coat: "grey",
      from: 0xbe4a2fff,
      to: 0x5a6988ff,
    },
    {
      name: "a half-transparent fur pixel keeps its alpha",
      species: "fox",
      coat: "grey",
      from: 0xf7762280,
      to: 0x8b9bb480,
    },
    // (218, 96, 40) projects onto the fox's #f77622..#be4a2f line at
    // 2699/5354, about 0.504; that far from #8b9bb4 to #5a6988 is
    // (114.3, 129.8, 157.8), rounded (114, 130, 158).
    {
      name: "a pixel halfway between fox fur and outline is halfway between grey's",
      species: "fox",
      coat: "grey",
      from: 0xda6028ff,
      to: 0x72829eff,
    },
    {
      name: "an export edge pixel next to the outline counts as outline",
      species: "fox",
      coat: "grey",
      from: 0xbe4b2fff,
      to: 0x5a6988ff,
    },
    // The shade is at 0.42 of the blend: from #8b9bb4 to #5a6988 that is
    // (118.42, 134, 161.52), rounded (118, 134, 162).
    {
      name: "the fox's fur shade becomes the matching grey shade",
      species: "fox",
      coat: "grey",
      from: 0xd77643ff,
      to: 0x7686a2ff,
    },
    // #d67442 is 32.5 from the fur-to-outline line, but lies on the
    // shade-to-outline line at 133/2961, about 0.045. So it is at
    // 0.42 + 0.045 * 0.58, about 0.446, of the blend, and grey gives
    // (117.15, 132.7, 160.4), rounded (117, 133, 160).
    {
      name: "an export edge pixel next to the fox's fur shade counts as the shade",
      species: "fox",
      coat: "grey",
      from: 0xd67442ff,
      to: 0x7585a0ff,
    },
    {
      name: "bunny cream fur becomes yellow fur",
      species: "bunny",
      coat: "yellow",
      from: 0xead4aaff,
      to: 0xfeae34ff,
    },
    {
      name: "hedgehog outline becomes pink outline",
      species: "hedgehog",
      coat: "pink",
      from: 0x733e39ff,
      to: 0xb55088ff,
    },
    {
      name: "a horse's chestnut body becomes grey fur",
      species: "horse",
      coat: "grey",
      from: 0xbe4a2fff,
      to: 0x8b9bb4ff,
    },
    {
      name: "a horse's chestnut outline becomes yellow outline",
      species: "horse",
      coat: "yellow",
      from: 0x733e39ff,
      to: 0xd77643ff,
    },
    {
      name: "a doll's blue dress becomes grey",
      species: "doll_star",
      coat: "grey",
      from: 0x0099dbff,
      to: 0x8b9bb4ff,
    },
    {
      name: "the outline of a doll's dress becomes pink's outline",
      species: "doll_star",
      coat: "pink",
      from: 0x124e89ff,
      to: 0xb55088ff,
    },
  ])("$name", ({ species, coat, from, to }) => {
    expect(recolour(image(from), species, coat)).toEqual(image(to));
  });

  it.each([
    { name: "fox's eyes", species: "fox", coat: "pink", pixel: 0x181425ff },
    { name: "fox's belly", species: "fox", coat: "pink", pixel: 0xead4aaff },
    {
      name: "hedgehog's dark spines",
      species: "hedgehog",
      coat: "grey",
      pixel: 0x3e2731ff,
    },
    {
      name: "hedgehog's taupe feet",
      species: "hedgehog",
      coat: "grey",
      pixel: 0xc28569ff,
    },
    {
      name: "horse's flaxen mane and tail hair",
      species: "horse",
      coat: "grey",
      pixel: 0xead4aaff,
    },
    {
      name: "horse's mane outline",
      species: "horse",
      coat: "pink",
      pixel: 0xc28569ff,
    },
    {
      name: "horse's tan muzzle",
      species: "horse",
      coat: "pink",
      pixel: 0xe4a672ff,
    },
    {
      name: "horse's dark hooves and nostrils",
      species: "horse",
      coat: "grey",
      pixel: 0x3e2731ff,
    },
    {
      name: "horse's eyes",
      species: "horse",
      coat: "yellow",
      pixel: 0x181425ff,
    },
    {
      name: "doll's skin",
      species: "doll_star",
      coat: "grey",
      pixel: 0xe8b796ff,
    },
    {
      name: "doll's skin outline",
      species: "doll_star",
      coat: "pink",
      pixel: 0xc28569ff,
    },
    {
      name: "doll's brown hair",
      species: "doll_star",
      coat: "yellow",
      pixel: 0x733e39ff,
    },
    {
      name: "doll's hair outline",
      species: "doll_star",
      coat: "grey",
      pixel: 0x3e2731ff,
    },
    {
      name: "doll's star clip",
      species: "doll_star",
      coat: "yellow",
      pixel: 0xfee761ff,
    },
    {
      name: "doll's eyes",
      species: "doll_star",
      coat: "pink",
      pixel: 0x181425ff,
    },
  ])(
    "the $name keep their colour in another coat",
    ({ species, coat, pixel }) => {
      expect(recolour(image(pixel), species, coat)).toEqual(image(pixel));
    },
  );

  it.each([
    { name: "a fox in orange", species: "fox", coat: "orange" },
    { name: "a bunny in cream", species: "bunny", coat: "cream" },
    { name: "a hedgehog in brown", species: "hedgehog", coat: "brown" },
    {
      name: "a fox in an unknown coat from an old save",
      species: "fox",
      coat: "striped",
    },
  ])("$name is drawn as the art is", ({ species, coat }) => {
    const art = [0xf77622ff, 0xead4aa80, 0xb86f50ff];

    expect(recolour(image(...art), species, coat)).toEqual(image(...art));
  });

  it("recolours every pixel of an image and leaves the loaded art as it was", () => {
    const art = image(0xf77622ff, 0xbe4a2fff, 0x181425ff);

    const grey = recolour(art, "fox", "grey");

    expect(grey).toEqual(image(0x8b9bb4ff, 0x5a6988ff, 0x181425ff));
    expect(art).toEqual(image(0xf77622ff, 0xbe4a2fff, 0x181425ff));
  });
});

describe("furImages", () => {
  it("names the images of the fur parts in every view and of no other part", () => {
    const layout = parseLayout({
      pxPerWorldPixel: 8,
      views: {
        down: {
          parts: [
            { name: "body", image: "down_body.png" },
            { name: "head", image: "down_head.png" },
            { name: "eyes", image: "down_eyes.png" },
            { name: "eyes_closed", image: "down_eyes_closed.png" },
            { name: "eyes_happy", image: "down_eyes_happy.png" },
            { name: "muzzle", image: "down_muzzle.png" },
            { name: "nose", image: "down_nose.png" },
          ],
        },
        side: { parts: [{ name: "tail", image: "side_tail.png" }] },
      },
    });

    expect(furImages(layout)).toEqual(
      new Set(["down_body.png", "down_head.png", "side_tail.png"]),
    );
  });
});
