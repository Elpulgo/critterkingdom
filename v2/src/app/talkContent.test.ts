import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { type AssetLoader, createAssetLoader } from "../assets/loader";
import type { Lang } from "../rules/i18n/i18n";
import { parseMap } from "../rules/world/tilemap";
import { loadTalkContent } from "./talkContent";

const repoFolder = fileURLToPath(new URL("../../..", import.meta.url));

/** Loads the game's own assets, except for a file that the server refuses. */
function newLoader(refusedFile?: string): AssetLoader<Blob, ArrayBuffer> {
  return createAssetLoader({
    manifest: buildManifest(collectAssets(join(repoFolder, "assets")), {
      hashed: false,
    }),
    baseUrl: repoFolder,
    // Stands in for the network: the unhashed URLs are paths in the repository.
    fetch: async (file) =>
      refusedFile !== undefined && file.endsWith(refusedFile)
        ? new Response(null, { status: 503 })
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
  const file = "data/dialogue/mayor_owl.json";

  await expect(
    loadTalkContent(newLoader(file), ["mayor_owl"], "sv"),
  ).rejects.toThrow(file);
});
