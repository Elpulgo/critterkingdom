import { describe, expect, it } from "vitest";
import { parseSpecies } from "./species";
import { dailyVisitor } from "./visitor";

const firefly = { id: "firefly" };
const owl = { id: "owl", dailyVisitor: true };
const hedgehog = { id: "hedgehog", dailyVisitor: true };
const badger = { id: "badger", dailyVisitor: true };

const three = [owl, firefly, hedgehog, badger];

function visitorOn(critters: object[], isoDate: string): string | undefined {
  const species = parseSpecies(
    critters.map((critter) => ({
      habitat: "woods",
      likes: "nut",
      rarity: "rare",
      ...critter,
    })),
  );
  const [year = 0, month = 0, day = 0] = isoDate.split("-").map(Number);
  return dailyVisitor(species, { year, month, day });
}

describe("the daily visitor", () => {
  // 2026-11-27 is day 20784 since 1970-01-01, and 20784 % 3 is 0, so that day
  // is the badger's, the first of the three in id order.
  it.each([
    { name: "is the first in id order", date: "2026-11-27", want: "badger" },
    { name: "changes the next day", date: "2026-11-28", want: "hedgehog" },
    { name: "changes again the day after", date: "2026-11-29", want: "owl" },
    { name: "starts over after the last", date: "2026-11-30", want: "badger" },
    { name: "changes into a new month", date: "2026-12-01", want: "hedgehog" },
    // 1969-12-31 is day -1, the last of the three turns.
    { name: "takes turns before 1970 too", date: "1969-12-31", want: "owl" },
    { name: "is the first on day -3", date: "1969-12-29", want: "badger" },
  ])("$name, whatever the order of the list ($date)", ({ date, want }) => {
    expect(visitorOn(three, date)).toBe(want);
    expect(visitorOn([...three].reverse(), date)).toBe(want);
  });

  it("is the same species every day when only one is flagged", () => {
    expect(visitorOn([firefly, owl], "2026-11-27")).toBe("owl");
    expect(visitorOn([firefly, owl], "2026-11-28")).toBe("owl");
  });

  it("is nobody when no species is flagged", () => {
    expect(visitorOn([firefly], "2026-11-27")).toBeUndefined();
    expect(visitorOn([], "2026-11-27")).toBeUndefined();
  });
});
