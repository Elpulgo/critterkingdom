import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import type { EnemyDef } from "../../src/rules/combat/enemies.ts";
import type { Species } from "../../src/rules/critter/species.ts";
import type { DialogueNode } from "../../src/rules/dialogue/dialogue.ts";
import type { Lang } from "../../src/rules/i18n/i18n.ts";
import { parseCatalog } from "../../src/rules/inventory/catalog.ts";
import {
  parseQuest,
  type Quest,
  type Step,
} from "../../src/rules/quest/definition.ts";
import { parseMap, TILED_TILE_SIZE } from "../../src/rules/world/tilemap.ts";
import { lint } from "./lint.ts";
import { type Content, type FromFile, readContent } from "./readContent.ts";

const assetsDir = fileURLToPath(new URL("../../../assets", import.meta.url));

// Every test breaks one reference in its own copy of the shipped content.
let content: Content;

beforeEach(() => {
  content = readContent(assetsDir);
});

/** Replaces the value of one record, which must exist. */
function change<T>(
  records: Map<string, FromFile<T>>,
  id: string,
  changed: (value: T) => T,
) {
  const record = records.get(id);
  if (!record) {
    throw new Error(`the shipped content has no ${id} to break`);
  }
  records.set(id, { file: record.file, value: changed(record.value) });
}

/** Replaces the element of a list with this id, which must exist. */
function changeIn<T extends { readonly id: string }>(
  list: T[],
  id: string,
  changed: (value: T) => T,
) {
  const index = list.findIndex((element) => element.id === id);
  if (index < 0) {
    throw new Error(`the shipped content has no ${id} to break`);
  }
  list[index] = changed(list[index]);
}

/** Replaces the catalog with one read from a changed copy of items.json. */
function changeItems(
  changed: (items: Record<string, unknown>[]) => Record<string, unknown>[],
) {
  const { file } = content.items;
  const json = JSON.parse(readFileSync(join(assetsDir, file), "utf8"));
  content.items = { file, value: parseCatalog(changed(json)) };
}

/** An object of a map file, as far as these tests change one. */
interface TiledObject {
  id: number;
  x: number;
  y: number;
  properties?: { name: string; value: unknown }[];
}

/**
 * Replaces a map with one read from a copy of its file in which one object of
 * the objects layer, which must exist, is changed.
 */
function changeObject(
  map: string,
  objectId: number,
  change: (object: TiledObject) => void,
) {
  const file = `maps/${map}.tmj`;
  const json = JSON.parse(readFileSync(join(assetsDir, file), "utf8")) as {
    layers: { name: string; objects?: TiledObject[] }[];
  };
  const object = json.layers
    .find(({ name }) => name === "objects")
    ?.objects?.find(({ id }) => id === objectId);
  if (!object) {
    throw new Error(`${file} has no object ${objectId} to break`);
  }
  change(object);
  content.gameMaps.set(map, { file, value: parseMap(json) });
}

/** Puts an object's top left corner on a place, in tiles. */
function moveTo(x: number, y: number) {
  return (object: TiledObject) => {
    object.x = x * TILED_TILE_SIZE;
    object.y = y * TILED_TILE_SIZE;
  };
}

/** Gives a property that the object must have another value. */
function setProperty(name: string, value: string) {
  return (object: TiledObject) => {
    const property = object.properties?.find((other) => other.name === name);
    if (!property) {
      throw new Error(`object ${object.id} has no ${name} to break`);
    }
    property.value = value;
  };
}

function setText(lang: Lang, key: string, text: string) {
  change(content.strings, lang, (table) => new Map(table).set(key, text));
}

function removeText(lang: Lang, key: string) {
  change(
    content.strings,
    lang,
    (table) => new Map([...table].filter(([other]) => other !== key)),
  );
}

/** The quest with other values in one of its steps. */
function withStep(quest: Quest, index: number, values: Partial<Step>): Quest {
  const step = { ...quest.steps[index], ...values };
  return { ...quest, steps: quest.steps.with(index, step) };
}

/** The quest with one more step, read as from a quest file. */
function addStep(quest: Quest, step: Record<string, unknown>): Quest {
  const { steps } = parseQuest({ id: "added", steps: [step] });
  return { ...quest, steps: [...quest.steps, ...steps] };
}

describe("lint of a quest naming something that does not exist", () => {
  it.each<{ name: string; broken: (quest: Quest) => Quest; want: string[] }>([
    {
      name: "unknown giver",
      broken: (quest) => ({ ...quest, giver: "grandma_hedgehogg" }),
      want: [
        'data/quests/missing_hat.json: quest missing_hat: giver "grandma_hedgehogg" is not a known NPC (needs a dialogue file and npc.grandma_hedgehogg.name in sv and en)',
      ],
    },
    {
      name: "unknown talk npc",
      broken: (quest) => withStep(quest, 2, { npc: "grandma_hedgehogg" }),
      want: [
        'data/quests/missing_hat.json: quest missing_hat step 2 (talk): npc "grandma_hedgehogg" is not a known NPC (needs a dialogue file and npc.grandma_hedgehogg.name in sv and en)',
      ],
    },
    {
      name: "unknown collect item",
      broken: (quest) => withStep(quest, 1, { item: "grandmas_hatt" }),
      want: [
        'data/quests/missing_hat.json: quest missing_hat step 1 (collect): item "grandmas_hatt" is not in the item catalog',
      ],
    },
    {
      name: "unknown deliver npc",
      broken: (quest) =>
        addStep(quest, {
          type: "deliver",
          item: "cookie",
          npc: "baker_badgerr",
        }),
      want: [
        'data/quests/missing_hat.json: quest missing_hat step 3 (deliver): npc "baker_badgerr" is not a known NPC (needs a dialogue file and npc.baker_badgerr.name in sv and en)',
      ],
    },
    {
      name: "unknown deliver item",
      broken: (quest) =>
        addStep(quest, {
          type: "deliver",
          item: "cookiee",
          npc: "baker_badger",
        }),
      want: [
        'data/quests/missing_hat.json: quest missing_hat step 3 (deliver): item "cookiee" is not in the item catalog',
      ],
    },
    {
      name: "unknown reward item",
      broken: (quest) => ({
        ...quest,
        reward: { ...quest.reward, item: "cookiee" },
      }),
      want: [
        'data/quests/missing_hat.json: quest missing_hat: reward item "cookiee" is not in the item catalog',
      ],
    },
    {
      name: "unknown befriend critter",
      broken: (quest) => addStep(quest, { type: "befriend", critter: "frogg" }),
      want: [
        'data/quests/missing_hat.json: quest missing_hat step 3 (befriend): critter "frogg" is not a known species',
      ],
    },
    {
      name: "talk step needing a companion that is no species",
      broken: (quest) => withStep(quest, 2, { companion: "fireflyy" }),
      want: [
        'data/quests/missing_hat.json: quest missing_hat step 2 (talk): companion "fireflyy" is not a known species',
      ],
    },
    {
      name: "unknown defeat enemy",
      broken: (quest) =>
        addStep(quest, { type: "defeat", enemy: "sulky_slimee" }),
      want: [
        'data/quests/missing_hat.json: quest missing_hat step 3 (defeat): enemy "sulky_slimee" is not a known enemy',
      ],
    },
    {
      name: "goto target that is no map",
      broken: (quest) => withStep(quest, 0, { target: "medow" }),
      want: [
        'data/quests/missing_hat.json: quest missing_hat step 0 (goto): target "medow" is not an embedded map',
      ],
    },
    {
      name: "title without English",
      broken: (quest) => ({ ...quest, title: { ...quest.title, en: "" } }),
      want: [
        "data/quests/missing_hat.json: quest missing_hat: title has no en text",
      ],
    },
    {
      name: "title without Swedish",
      broken: (quest) => ({ ...quest, title: { ...quest.title, sv: "" } }),
      want: [
        "data/quests/missing_hat.json: quest missing_hat: title has no sv text",
      ],
    },
  ])("reports the quest file: $name", ({ broken, want }) => {
    change(content.quests, "missing_hat", broken);

    expect(lint(content)).toEqual(want);
  });

  it("reports the quest file: quest npc placed on no map", () => {
    for (const map of content.maps.keys()) {
      change(content.maps, map, (ids) =>
        ids.filter((id) => id !== "grandma_hedgehog"),
      );
    }

    expect(lint(content)).toEqual([
      'data/quests/missing_hat.json: quest missing_hat step 2 (talk): npc "grandma_hedgehog" is not placed on any map',
      'data/quests/missing_hat.json: quest missing_hat: giver "grandma_hedgehog" is not placed on any map',
    ]);
  });
});

describe("lint of a critter, enemy or pot naming something that does not exist", () => {
  it.each<{
    name: string;
    broken: (species: Species) => Species;
    want: string[];
  }>([
    {
      name: "liking an item missing from the catalog",
      broken: (frog) => ({ ...frog, likes: "cookiee" }),
      want: [
        'critters.json: species frog: likes "cookiee" is not in the item catalog',
      ],
    },
    {
      name: "liking an item that is not a snack",
      broken: (frog) => ({ ...frog, likes: "grandmas_hat" }),
      want: [
        'critters.json: species frog: likes "grandmas_hat" is not a snack',
      ],
    },
    {
      name: "name without Swedish",
      broken: (frog) => ({ ...frog, name: { ...frog.name, sv: "" } }),
      want: ["critters.json: species frog: name has no sv text"],
    },
    {
      name: "name without English",
      broken: (frog) => ({ ...frog, name: { ...frog.name, en: "" } }),
      want: ["critters.json: species frog: name has no en text"],
    },
    {
      name: "fact without Swedish",
      broken: (frog) => ({ ...frog, fact: { ...frog.fact, sv: "" } }),
      want: ["critters.json: species frog: fact has no sv text"],
    },
    {
      name: "fact without English",
      broken: (frog) => ({ ...frog, fact: { ...frog.fact, en: "" } }),
      want: ["critters.json: species frog: fact has no en text"],
    },
    {
      name: "habitat without a string in either language",
      broken: (frog) => ({ ...frog, habitat: "forest" }),
      want: [
        'critters.json: species frog: habitat "forest" has no en string habitat.forest',
        'critters.json: species frog: habitat "forest" has no sv string habitat.forest',
      ],
    },
  ])("reports critters.json: critter $name", ({ broken, want }) => {
    changeIn(content.critters.value, "frog", broken);

    expect(lint(content)).toEqual(want);
  });

  it("reports every species that can never be found, because no map has a spawn zone of its habitat", () => {
    content.spawnHabitats.delete("cave");

    expect(lint(content)).toEqual([
      'critters.json: species bat: no map has a spawn zone of habitat "cave"',
      'critters.json: species mole: no map has a spawn zone of habitat "cave"',
    ]);
  });

  it.each<{
    name: string;
    broken: (enemy: EnemyDef) => EnemyDef;
    want: string[];
  }>([
    {
      name: "an unknown drop",
      broken: (slime) => ({
        ...slime,
        drops: slime.drops.with(1, { item: "berri", chance: 0.2 }),
      }),
      want: [
        'data/enemies.json: enemy sulky_slime: drop "berri" is neither in the item catalog nor a non-inventory pickup',
      ],
    },
    {
      name: "a name without Swedish",
      broken: (slime) => ({ ...slime, name: { ...slime.name, sv: "" } }),
      want: ["data/enemies.json: enemy sulky_slime: name has no sv text"],
    },
    {
      name: "a name without English",
      broken: (slime) => ({ ...slime, name: { ...slime.name, en: "" } }),
      want: ["data/enemies.json: enemy sulky_slime: name has no en text"],
    },
  ])("reports data/enemies.json: enemy with $name", ({ broken, want }) => {
    changeIn(content.enemies.value, "sulky_slime", broken);

    expect(lint(content)).toEqual(want);
  });

  it("accepts an enemy dropping only a heart, which is no backpack item", () => {
    changeIn(content.enemies.value, "sulky_slime", (slime) => ({
      ...slime,
      drops: [{ item: "heart", chance: 1 }],
    }));

    expect(lint(content)).toEqual([]);
  });

  it("reports data/pots.json: pot dropping an unknown item", () => {
    content.potDrops.value[0] = { item: "acorn", chance: 0.5 };

    expect(lint(content)).toEqual([
      'data/pots.json: pots: drop "acorn" is neither in the item catalog nor a non-inventory pickup',
    ]);
  });
});

describe("lint of images named by the data", () => {
  it("reports a species without a sticker image", () => {
    // A copy of the frog under a new id has valid texts and snack, and no
    // sticker image is exported for it.
    const frog = content.critters.value.find(({ id }) => id === "frog");
    if (!frog) {
      throw new Error("the shipped content has no frog to copy");
    }
    content.critters.value.push({ ...frog, id: "test_mole" });

    expect(lint(content)).toEqual([
      "critters.json: species test_mole: no sticker image sprites/stickers/test_mole.png",
    ]);
  });

  it("reports a hat without a hat image", () => {
    changeItems((items) => [
      ...items,
      {
        id: "top_hat",
        name: { en: "Top Hat", sv: "Hög hatt" },
        icon: "hat",
        hat: true,
      },
    ]);

    expect(lint(content)).toEqual([
      "data/items.json: item top_hat: no hat image sprites/hats/top_hat.png",
    ]);
  });

  it("reports an item whose pickup names no image", () => {
    changeItems((items) =>
      items.map((item) =>
        item.id === "berry" ? { ...item, pickup: "icons/berri_64" } : item,
      ),
    );

    expect(lint(content)).toEqual([
      'data/items.json: item berry: pickup "icons/berri_64" has no image sprites/ui/icons/berri_64.png',
    ]);
  });
});

describe("lint of a catalog with too few snacks", () => {
  it("reports fewer than the three that Snack Time shows", () => {
    changeItems((items) =>
      items.map((item) =>
        item.id === "nut" ? { ...item, snack: false } : item,
      ),
    );
    // The species that like nuts would now also be reported; their own snack
    // check is the "liking an item that is not a snack" case.
    content.critters = {
      file: content.critters.file,
      value: content.critters.value.filter(({ likes }) => likes !== "nut"),
    };

    expect(lint(content)).toEqual([
      "data/items.json: item catalog: 2 snacks, want at least 3 for Snack Time",
    ]);
  });
});

describe("lint of a villager placed on a map", () => {
  const notKnown =
    'maps/village.tmj: map village: npc "mayor_owl" is not a known NPC (needs a dialogue file and npc.mayor_owl.name in sv and en)';

  // Without a name, the string checks report the same mistake as well.
  it.each([
    {
      name: "no dialogue file",
      breakRef: () => content.dialogues.delete("mayor_owl"),
      want: [notKnown],
    },
    {
      name: "no Swedish name",
      breakRef: () => removeText("sv", "npc.mayor_owl.name"),
      want: [
        'data/dialogue/mayor_owl.json: dialogue mayor_owl: key "npc.mayor_owl.name" has no sv text',
        'data/strings/sv.json: key "npc.mayor_owl.name" is missing, but data/strings/en.json has it',
        notKnown,
      ],
    },
    {
      name: "no English name",
      breakRef: () => setText("en", "npc.mayor_owl.name", ""),
      want: [
        'data/dialogue/mayor_owl.json: dialogue mayor_owl: key "npc.mayor_owl.name" has no en text',
        'data/strings/en.json: key "npc.mayor_owl.name" has empty text',
        notKnown,
      ],
    },
  ])("reports the map that places them: $name", ({ breakRef, want }) => {
    // Mayor Owl also gives The Sleepy Tree; leave it out so that only the map
    // rule reports the mayor as unknown.
    content.quests.delete("sleepy_tree");
    breakRef();

    expect(lint(content)).toEqual(want);
  });

  it("reports the map that places them: no art folder", () => {
    content.villagers = content.villagers.filter((id) => id !== "mayor_owl");

    expect(lint(content)).toEqual([
      'maps/village.tmj: map village: npc "mayor_owl" has no art folder sprites/npcs/mayor_owl',
    ]);
  });
});

describe("lint of a villager with an art folder that no map places", () => {
  const notKnown =
    "sprites/npcs/hare_postman: villager hare_postman: art folder sprites/npcs/hare_postman has no dialogue file or no npc.hare_postman.name in sv and en";

  // The hare has everything the game needs to show it talking, except what a
  // case leaves out.
  beforeEach(() => {
    const mayor = content.dialogues.get("mayor_owl");
    if (!mayor) {
      throw new Error("the shipped content has no mayor_owl to copy");
    }
    content.villagers.push("hare_postman");
    content.dialogues.set("hare_postman", {
      file: "data/dialogue/hare_postman.json",
      value: { ...mayor.value, npc: "hare_postman" },
    });
    setText("sv", "npc.hare_postman.name", "Brevbäraren Hare");
    setText("en", "npc.hare_postman.name", "Hare the Postman");
  });

  it("reports the map once it places one that has no model", () => {
    change(content.maps, "village", (ids) => [...ids, "hare_postman"]);

    expect(lint(content)).toEqual([
      'maps/village.tmj: map village: npc "hare_postman" has no model',
    ]);
  });

  it("accepts one with a dialogue file and both names", () => {
    expect(lint(content)).toEqual([]);
  });

  it.each([
    {
      name: "a dialogue file",
      breakRef: () => content.dialogues.delete("hare_postman"),
      want: [notKnown],
    },
    {
      name: "a Swedish name",
      breakRef: () => removeText("sv", "npc.hare_postman.name"),
      want: [
        'data/dialogue/hare_postman.json: dialogue hare_postman: key "npc.hare_postman.name" has no sv text',
        'data/strings/sv.json: key "npc.hare_postman.name" is missing, but data/strings/en.json has it',
        notKnown,
      ],
    },
    {
      name: "an English name",
      breakRef: () => setText("en", "npc.hare_postman.name", ""),
      want: [
        'data/dialogue/hare_postman.json: dialogue hare_postman: key "npc.hare_postman.name" has no en text',
        'data/strings/en.json: key "npc.hare_postman.name" has empty text',
        notKnown,
      ],
    },
  ])("reports the art folder without $name", ({ breakRef, want }) => {
    breakRef();

    expect(lint(content)).toEqual(want);
  });
});

describe("lint of a boss reward", () => {
  it("reports a reward item missing from the catalog", () => {
    content.bossRewards.value.set("cranky_crab", {
      items: ["glow_seed", "big_petall"],
      weapon: "",
    });

    expect(lint(content)).toEqual([
      'data/bosses.json: boss cranky_crab: reward item "big_petall" is not in the item catalog',
    ]);
  });
});

describe("lint of a boss or a map that does not fit the game", () => {
  /** Changes what the Grumbling Grub gives, under this boss id. */
  function setReward(bossId: string, weapon: string) {
    content.bossRewards.value.set(bossId, { items: ["glow_seed"], weapon });
  }

  it.each([
    {
      name: "a reward for a boss that does not exist",
      breakRef: () => setReward("grumbling_grubb", ""),
      want: "data/bosses.json: boss grumbling_grubb: is not a boss of the game",
    },
    {
      name: "an unknown reward weapon",
      breakRef: () => setReward("grumbling_grub", "sturdy_stik"),
      want: 'data/bosses.json: boss grumbling_grub: weapon "sturdy_stik" is not a known weapon',
    },
    {
      name: "a warp to a map that does not exist",
      breakRef: () =>
        changeObject("village", 150, setProperty("target_map", "hause")),
      want: 'maps/village.tmj: map village: warp to hause/from_village: there is no map "hause"',
    },
    {
      name: "a warp to a spawn that its map does not have",
      breakRef: () =>
        changeObject("village", 150, setProperty("target_spawn", "door")),
      want: 'maps/village.tmj: map village: warp to house/door: the map has no spawn "door"',
    },
    {
      name: "a spawn inside a house",
      breakRef: () => changeObject("village", 148, moveTo(8.5, 5.5)),
      want: 'maps/village.tmj: map village: spawn "from_house" stands on cell 8,5, which is solid or outside the map',
    },
    {
      name: "a spawn outside the map",
      breakRef: () => changeObject("village", 148, moveTo(-0.5, 5.5)),
      want: 'maps/village.tmj: map village: spawn "from_house" stands on cell -1,5, which is solid or outside the map',
    },
    {
      // The villager starts in the middle of an area of three by three tiles.
      name: "a villager inside a house",
      breakRef: () => changeObject("village", 154, moveTo(7, 4)),
      want: 'maps/village.tmj: map village: npc "mayor_owl" stands on cell 8,5, which is solid or outside the map',
    },
    {
      name: "an enemy in the border of the map",
      breakRef: () => changeObject("meadow", 155, moveTo(0.5, 3.5)),
      want: 'maps/meadow.tmj: map meadow: enemy "sulky_slime" (object 155) stands on cell 0,3, which is solid or outside the map',
    },
    {
      // The Grub reaches 0.75 tiles to each side, from its feet on open ground.
      name: "a boss that reaches into a wall",
      breakRef: () => changeObject("grubroom", 2, moveTo(1.5, 3)),
      want: 'maps/grubroom.tmj: map grubroom: boss "grumbling_grub" (object 2) stands on cell 0,2, which is solid or outside the map',
    },
  ])("reports the file with $name", ({ breakRef, want }) => {
    breakRef();

    expect(lint(content)).toEqual([want]);
  });
});

describe("lint of the string tables", () => {
  it.each([
    {
      name: "empty in Swedish",
      breakRef: () => setText("sv", "ui.greeting", ""),
      want: ['data/strings/sv.json: key "ui.greeting" has empty text'],
    },
    {
      name: "missing in English",
      breakRef: () => removeText("en", "ui.greeting"),
      want: [
        'data/strings/en.json: key "ui.greeting" is missing, but data/strings/sv.json has it',
      ],
    },
  ])("reports the strings file with a key $name", ({ breakRef, want }) => {
    breakRef();

    expect(lint(content)).toEqual(want);
  });

  it.each<{
    name: string;
    broken: (node: DialogueNode) => DialogueNode;
    want: string[];
  }>([
    {
      name: "line",
      broken: (node) => ({
        ...node,
        lines: node.lines.with(1, { text: "mayor.tree.ofer.2", face: "sad" }),
      }),
      want: [
        'data/dialogue/mayor_owl.json: dialogue mayor_owl: key "mayor.tree.ofer.2" has no en text',
        'data/dialogue/mayor_owl.json: dialogue mayor_owl: key "mayor.tree.ofer.2" has no sv text',
      ],
    },
    {
      name: "choice",
      broken: (node) => ({
        ...node,
        choices: node.choices.with(1, { ...node.choices[1], text: "ui.latr" }),
      }),
      want: [
        'data/dialogue/mayor_owl.json: dialogue mayor_owl: key "ui.latr" has no en text',
        'data/dialogue/mayor_owl.json: dialogue mayor_owl: key "ui.latr" has no sv text',
      ],
    },
  ])(
    "reports the dialogue file with a $name in neither table",
    ({ broken, want }) => {
      change(content.dialogues, "mayor_owl", (dialogue) => {
        const offer = dialogue.nodes.get("tree_offer");
        if (!offer) {
          throw new Error("the shipped mayor_owl has no tree_offer to break");
        }
        const nodes = new Map(dialogue.nodes).set("tree_offer", broken(offer));
        return { ...dialogue, nodes };
      });

      expect(lint(content)).toEqual(want);
    },
  );
});
