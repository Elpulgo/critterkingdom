import { describe, expect, it } from "vitest";
import { downloadTotal } from "./downloadSize";

describe("downloadTotal", () => {
  it.each([
    {
      name: "adds up every file, and counts an empty one too",
      sizes: [1000, 2500, 0],
      total: { bytes: 3500, files: 3 },
    },
    {
      name: "is nothing before anything is downloaded",
      sizes: [],
      total: { bytes: 0, files: 0 },
    },
  ])("$name", ({ sizes, total }) => {
    const entries = sizes.map((encodedBodySize) => ({ encodedBodySize }));

    expect(downloadTotal(entries)).toEqual(total);
  });
});
