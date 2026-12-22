import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { listFiles } from "../assets/assetList.ts";
import { lint } from "./lint.ts";
import { readContent } from "./readContent.ts";

const assetsDir = fileURLToPath(new URL("../../../assets", import.meta.url));

describe("the shipped content", () => {
  // The lists may grow: a new quest needs no change here.
  it("loads, with every record under its id", () => {
    const content = readContent(assetsDir);

    expect([...content.quests.keys()]).toEqual(
      expect.arrayContaining([
        "berry_pie",
        "fix_bridge",
        "missing_hat",
        "scared_mouse",
        "sleepy_tree",
        "slimes_in_the_berry_patch",
      ]),
    );
    const villagers = [
      "baker_badger",
      "beaver_woodcutter",
      "grandma_hedgehog",
      "mayor_owl",
      "pip_mouse",
    ];
    expect([...content.dialogues.keys()]).toEqual(
      expect.arrayContaining(villagers),
    );
    expect(content.villagers).toEqual(expect.arrayContaining(villagers));
    expect([...content.rigs.keys()]).toEqual(
      expect.arrayContaining([
        "bunny",
        "doll_dancer",
        "doll_explorer",
        "doll_star",
        "emberpup",
        "fox",
        "hedgehog",
        "horse",
        "leafling",
        "pony",
        "puddlefin",
        "zapbug",
      ]),
    );
    expect(content.strings.get("sv")?.value.get("npc.mayor_owl.name")).toBe(
      "Borgmästare Uggla",
    );
    expect(content.strings.get("en")?.value.get("npc.mayor_owl.name")).toBe(
      "Mayor Owl",
    );
    expect(content.maps.get("village")).toEqual({
      file: "maps/village.tmj",
      value: expect.arrayContaining(["mayor_owl", "grandma_hedgehog"]),
    });
  });

  // A file the reader does not read is one whose mistakes reach the game
  // unchecked. When a new format lands, read it in readContent.
  it("has no data file, map or part sheet that the reader leaves unread", () => {
    const { filesRead } = readContent(assetsDir);

    const unread = listFiles(assetsDir).filter(
      (path) => /\.(json|tmj)$/.test(path) && !filesRead.has(path),
    );
    expect(unread).toEqual([]);
  });

  // A failure lists the problems, each starting with the file to correct.
  it("has no broken references and no missing texts", () => {
    expect(lint(readContent(assetsDir))).toEqual([]);
  });
});
