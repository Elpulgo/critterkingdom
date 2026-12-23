import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { ROSTER } from "../../src/render/models/roster.ts";
import { readContent } from "./readContent.ts";

const assetsDir = fileURLToPath(new URL("../../../assets", import.meta.url));

function idsOf(characters: readonly { readonly id: string }[]): string[] {
  return characters.map(({ id }) => id).sort();
}

it("has a model for each of the 41 characters of the shipped data, and no other", () => {
  const { rigs, critters, enemies, bossRewards, villagers } =
    readContent(assetsDir);

  expect({
    playable: idsOf(ROSTER.playable),
    villager: idsOf(ROSTER.villager),
    wild: idsOf(ROSTER.wild),
    enemy: idsOf(ROSTER.enemy),
    boss: idsOf(ROSTER.boss),
  }).toEqual({
    playable: [...rigs.keys()].sort(),
    villager: [...villagers].sort(),
    wild: idsOf(critters.value),
    enemy: idsOf(enemies.value),
    boss: [...bossRewards.value.keys()].sort(),
  });
  expect(Object.values(ROSTER).flat()).toHaveLength(41);
});
