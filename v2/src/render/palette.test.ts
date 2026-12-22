import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { PALETTE } from "./palette";

/** The colours of a GIMP palette file, whose colour lines start "R G B". */
function readGplColors(file: URL): string[] {
  return readFileSync(file, "utf8")
    .split("\n")
    .map((line) => /^\s*(\d+)\s+(\d+)\s+(\d+)\s/.exec(line))
    .filter((match) => match !== null)
    .map(([, r, g, b]) =>
      toHex(Number(r) * 65536 + Number(g) * 256 + Number(b)),
    );
}

function toHex(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

it("the environment's colours are exactly the 32 of the art's palette file", () => {
  const shipped = readGplColors(
    new URL("../../../assets-src/palettes/endesga_32.gpl", import.meta.url),
  );

  expect(shipped).toHaveLength(32);
  expect(Object.values(PALETTE).map(toHex).sort()).toEqual(shipped.sort());
});
