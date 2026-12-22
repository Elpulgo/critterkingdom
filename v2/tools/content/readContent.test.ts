import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readContent } from "./readContent.ts";

const shippedAssets = fileURLToPath(
  new URL("../../../assets", import.meta.url),
);

describe("readContent on a broken copy of the shipped assets", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "read-content-"));
    for (const path of ["critters.json", "data", "maps", "sprites"]) {
      cpSync(join(shippedAssets, path), join(dir, path), { recursive: true });
    }
  });

  afterEach(() => {
    rmSync(dir, { recursive: true });
  });

  /** Replaces the first old text in a file of the copy. */
  function edit(path: string, oldText: string, newText: string) {
    const file = join(dir, path);
    const content = readFileSync(file, "utf8");
    expect(content).toContain(oldText);
    writeFileSync(file, content.replace(oldText, newText));
  }

  it.each([
    {
      name: "a value a parser rejects",
      file: "data/items.json",
      oldText: '"icon": "berry"',
      newText: '"icon": ""',
      problem: 'item 0 "berry": missing icon',
    },
    {
      name: "a broken file among several of its kind",
      file: "data/quests/berry_pie.json",
      oldText: '"type": "collect"',
      newText: '"type": "colect"',
      problem: 'quest "berry_pie" step 0: unknown type "colect"',
    },
    {
      name: "a rig that names no sprite",
      file: "data/rigs/fox.json",
      oldText: '"critters/fox"',
      newText: '""',
      problem: "character data names no sprite",
    },
    {
      name: "a rig whose sprite has no part sheet",
      file: "data/rigs/fox.json",
      oldText: '"critters/fox"',
      newText: '"critters/foxx"',
      problem:
        'sprite "critters/foxx" has no part sheet sprites/critters/foxx/foxx.json',
    },
    {
      name: "a rig moving a part that its own part sheet lacks",
      file: "data/rigs/fox.json",
      oldText: '"critters/fox"',
      newText: '"critters/frog"',
      problem:
        'character data: walk motion 1: bob names part "head", which no view has',
    },
  ])("names the file of $name", ({ file, oldText, newText, problem }) => {
    edit(file, oldText, newText);

    expect(() => readContent(dir)).toThrow(new Error(`${file}: ${problem}`));
  });

  it("names the file that is not JSON", () => {
    edit("critters.json", "[", "");

    expect(() => readContent(dir)).toThrow(/^critters\.json: /);
  });

  it.each([
    {
      records: "quests",
      first: "data/quests/berry_pie.json",
      second: "data/quests/pie_again.json",
      record: 'quest "berry_pie"',
    },
    {
      records: "dialogues of one villager",
      first: "data/dialogue/mayor_owl.json",
      second: "data/dialogue/mayor_owl_2.json",
      record: 'npc "mayor_owl"',
    },
  ])(
    "rejects two $records with the same id, naming both files",
    ({ first, second, record }) => {
      cpSync(join(dir, first), join(dir, second));

      expect(() => readContent(dir)).toThrow(
        new Error(`${second}: ${record}: duplicate id, also in ${first}`),
      );
    },
  );

  // No rig uses the mayor's sheet, and v1 checks such sheets as well.
  it("names the part sheet whose part image is missing", () => {
    rmSync(join(dir, "sprites/npcs/mayor_owl/down_tail.png"));

    expect(() => readContent(dir)).toThrow(
      new Error(
        'sprites/npcs/mayor_owl/mayor_owl.json: down view part "tail" has no image sprites/npcs/mayor_owl/down_tail.png',
      ),
    );
  });
});
