import { describe, expect, it } from "vitest";
import { parseCatalog } from "../inventory/catalog";
import { SnackTime, snackChoices, type Outcome } from "./snackTime";
import { parseSpecies } from "./species";

function frogLiking(likes: string) {
  const json = { id: "frog", habitat: "pond", rarity: "common", likes };
  const [species] = parseSpecies([json]);
  if (!species) {
    throw new Error("no species parsed");
  }
  return species;
}

describe("a round of Snack Time", () => {
  // Each offer is the snack, the critter's reaction and the tries left after it.
  it.each<{ name: string; offers: [string, Outcome, number][] }>([
    {
      name: "the liked snack befriends at once",
      offers: [["berry", "befriended", 3]],
    },
    {
      name: "a wrong snack gives a giggle, and the liked one still befriends",
      offers: [
        ["acorn", "giggled", 2],
        ["berry", "befriended", 2],
      ],
    },
    {
      name: "the liked snack befriends on the last try",
      offers: [
        ["acorn", "giggled", 2],
        ["carrot", "giggled", 1],
        ["berry", "befriended", 1],
      ],
    },
    {
      name: "the third wrong snack makes the critter hop off, and then it is too late for the liked one",
      offers: [
        ["acorn", "giggled", 2],
        ["carrot", "giggled", 1],
        ["acorn", "hopped_off", 0],
        ["berry", "hopped_off", 0],
      ],
    },
    {
      name: "a wrong snack after befriending changes nothing",
      offers: [
        ["berry", "befriended", 3],
        ["acorn", "befriended", 3],
      ],
    },
  ])("$name", ({ offers }) => {
    const round = new SnackTime(frogLiking("berry"));

    const seen = offers.map(([snack]) => [
      snack,
      round.offer(snack),
      round.triesLeft,
    ]);

    expect(seen).toEqual(offers);
  });
});

describe("the snacks to choose from", () => {
  const item = (id: string, flags: object) => ({
    id,
    name: { en: id, sv: id },
    icon: id,
    ...flags,
  });
  const berry = item("berry", { snack: true });
  const cookie = item("cookie", { snack: true });
  const hat = item("grandmas_hat", { key: true });
  // Four snacks among a key item, a key item wrongly marked as a snack and a
  // plain item.
  const mixed = [
    berry,
    hat,
    item("golden_acorn", { key: true, snack: true }),
    cookie,
    item("pebble", {}),
    item("nut", { snack: true }),
    item("apple", { snack: true }),
  ];

  it.each([
    { place: "first", likes: "berry", want: ["berry", "cookie", "nut"] },
    { place: "third", likes: "nut", want: ["berry", "cookie", "nut"] },
    { place: "last", likes: "apple", want: ["berry", "cookie", "apple"] },
  ])(
    "are the liked one, $place in the catalog, and the first two others in catalog order",
    ({ likes, want }) => {
      const choices = snackChoices(frogLiking(likes), parseCatalog(mixed));

      expect(choices.map(({ id }) => id)).toEqual(want);
    },
  );

  it.each([
    {
      name: "a critter that likes something the catalog does not have",
      items: mixed,
      likes: "cake",
      want: 'critter "frog": likes "cake", which is not a snack in the item catalog',
    },
    {
      name: "a critter that likes a key item, even one marked as a snack",
      items: mixed,
      likes: "golden_acorn",
      want: 'critter "frog": likes "golden_acorn", which is not a snack in the item catalog',
    },
    {
      name: "a catalog with only two snacks",
      items: [berry, cookie, hat],
      likes: "berry",
      want: "the item catalog has 2 snacks, Snack Time offers 3",
    },
  ])("cannot be found for $name", ({ items, likes, want }) => {
    expect(() => snackChoices(frogLiking(likes), parseCatalog(items))).toThrow(
      new Error(want),
    );
  });
});
