import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { readContent } from "./readContent.ts";

const assetsDir = fileURLToPath(new URL("../../../assets", import.meta.url));
const checklist = readFileSync(
  new URL("../../../docs/V2-PARITY.md", import.meta.url),
  "utf8",
);

const content = readContent(assetsDir);

/** The ids that start a table row under the heading, such as "| `berry` |". */
function idsUnder(heading: string): string[] {
  const section = checklist
    .split(/^## /m)
    .find((part) => part.startsWith(`${heading}\n`));
  if (section === undefined) {
    throw new Error(`docs/V2-PARITY.md has no heading "## ${heading}"`);
  }
  return [...section.matchAll(/^\| `([^`]+)` \|/gm)].map(([, id]) => id!);
}

it.each([
  { heading: "Maps", ids: [...content.maps.keys()] },
  { heading: "Villagers", ids: content.villagers },
  { heading: "Quests", ids: [...content.quests.keys()] },
  { heading: "Items", ids: content.items.value.items().map(({ id }) => id) },
  { heading: "Enemies", ids: content.enemies.value.map(({ id }) => id) },
  { heading: "Bosses", ids: [...content.bossRewards.value.keys()] },
  {
    heading: "Wild critter species",
    ids: content.critters.value.map(({ id }) => id),
  },
  { heading: "Playable critters", ids: [...content.rigs.keys()] },
])(
  "the parity checklist has a row for everything the game ships: $heading",
  ({ heading, ids }) => {
    expect(idsUnder(heading).sort()).toEqual([...ids].sort());
  },
);
