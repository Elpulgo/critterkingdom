import { expect, it } from "vitest";
import { supportsWebGL } from "./webglSupport";

// Each getContext stands in for the browser's WebGL, which Node does not have.
it.each([
  {
    browser: "gives a WebGL 2 context",
    getContext: () => ({}),
    playable: true,
  },
  { browser: "gives no context", getContext: () => null, playable: false },
  {
    browser: "throws when asked for one",
    getContext: () => {
      throw new Error("WebGL is blocked");
    },
    playable: false,
  },
  {
    browser: "only has WebGL 1",
    getContext: (type: string) => (type === "webgl2" ? null : {}),
    playable: false,
  },
])(
  "a browser that $browser can show the game: $playable",
  ({ getContext, playable }) => {
    expect(supportsWebGL({ getContext })).toBe(playable);
  },
);
