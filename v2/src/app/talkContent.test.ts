import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { type AssetLoader, createAssetLoader } from "../assets/loader";
import type { Lang } from "../rules/i18n/i18n";
import { parseMap } from "../rules/world/tilemap";
import {
  loadQuests,
  loadTalkContent,
  villagersWithDialogue,
} from "./talkContent";

const repoFolder = fileURLToPath(new URL("../../..", import.meta.url));

const mayorFile = "data/dialogue/mayor_owl.json";

/** Loads the game's own assets, but with this answer for the mayor's file. */
function newLoader(mayorAnswer?: Response): AssetLoader<Blob, ArrayBuffer> {
  return createAssetLoader({
    manifest: buildManifest(collectAssets(join(repoFolder, "assets")), {
      hashed: false,
    }),
    baseUrl: repoFolder,
    // Stands in for the network: the unhashed URLs are paths in the repository.
    fetch: async (file) =>
      mayorAnswer && file.endsWith(mayorFile)
        ? mayorAnswer
        : new Response(await readFile(file)),
    // Stand in for the browser's image and audio decoding.
    decodeImage: async (content) => content,
    decodeAudio: async (content) => content,
    fallbacks: { image: new Blob(), audio: new ArrayBuffer() },
    strict: true,
  });
}

it.each<{ lang: Lang; mayor: string }>([
  { lang: "en", mayor: "Mayor Owl" },
  { lang: "sv", mayor: "Borgmästare Uggla" },
])(
  "loads what every villager in the village says, and the quests they name, in $lang",
  async ({ lang, mayor }) => {
    const loader = newLoader();
    const { npcs } = parseMap(await loader.loadJson("maps/village.tmj"));

    const { catalog, dialogues, quests, warnings } = await loadTalkContent(
      loader,
      npcs.map(({ id }) => id),
      lang,
    );

    expect(catalog.t("npc.mayor_owl.name")).toBe(mayor);
    expect([...dialogues.keys()].sort()).toEqual([
      "baker_badger",
      "grandma_hedgehog",
      "mayor_owl",
      "pip_mouse",
    ]);
    expect(dialogues.get("mayor_owl")?.npc).toBe("mayor_owl");
    expect(quests.map(({ id }) => id).sort()).toEqual([
      "berry_pie",
      "missing_hat",
      "scared_mouse",
      "sleepy_tree",
      "slimes_in_the_berry_patch",
    ]);
    expect(warnings).toEqual([]);
  },
);

it("loads a quest that a dialogue only asks about, and one that it only starts", async () => {
  const lines = [{ text: "mayor.chat.1", face: "happy" }];
  const choices = [{ text: "ui.yes", do: [{ startQuest: "berry_pie" }] }];
  const dialogue = {
    npc: "mayor_owl",
    nodes: {
      thanks: { if: [{ quest: "missing_hat", is: "done" }], lines },
      start: { if: [{ time: "day" }], lines, choices },
    },
  };

  const { quests } = await loadTalkContent(
    newLoader(Response.json(dialogue)),
    ["mayor_owl"],
    "sv",
  );

  expect(quests.map(({ id }) => id)).toEqual(["missing_hat", "berry_pie"]);
});

it("leaves out a villager without a dialogue file, with a warning", async () => {
  const { dialogues, quests, warnings } = await loadTalkContent(
    newLoader(),
    ["silent_snail", "mayor_owl"],
    "sv",
  );

  expect([...dialogues.keys()]).toEqual(["mayor_owl"]);
  expect(quests.map(({ id }) => id)).toEqual(["sleepy_tree"]);
  expect(warnings).toEqual([
    'villager "silent_snail" has nothing to say: data/dialogue/silent_snail.json is not in the asset manifest',
  ]);
});

it("fails when a villager's dialogue file is there but cannot be loaded", async () => {
  const loader = newLoader(new Response(null, { status: 503 }));

  await expect(loadTalkContent(loader, ["mayor_owl"], "sv")).rejects.toThrow(
    mayorFile,
  );
});

it("loads every quest of the game in path order, whichever map it is played on", async () => {
  const quests = await loadQuests(newLoader());

  expect(quests.map(({ id }) => id)).toEqual([
    "berry_pie",
    "fix_bridge",
    "missing_hat",
    "scared_mouse",
    "sleepy_tree",
    "slimes_in_the_berry_patch",
  ]);
});

it("finds every villager of the game who has something to say", () => {
  expect(villagersWithDialogue(newLoader())).toEqual([
    "baker_badger",
    "beaver_woodcutter",
    "grandma_hedgehog",
    "mayor_owl",
    "pip_mouse",
  ]);
});
