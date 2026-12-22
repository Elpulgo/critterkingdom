import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import { parseQuest } from "../quest/definition";
import { createQuestLog, type QuestEvent } from "../quest/log";
import { type TrackerRow, trackerRowBoxes, trackerRows } from "./tracker";

const berryPie = {
  id: "berry_pie",
  steps: [
    { type: "collect", item: "berry", count: 5, icon: "berry" },
    { type: "talk", npc: "baker_badger", icon: "speech" },
  ],
};

const missingHat = {
  id: "missing_hat",
  steps: [
    { type: "goto", target: "meadow", icon: "footsteps" },
    { type: "collect", item: "grandmas_hat", count: 1, icon: "hat" },
    { type: "talk", npc: "grandma_hedgehog", icon: "speech" },
  ],
};

const berries = (n: number): QuestEvent => ({
  kind: "item_collected",
  id: "berry",
  n,
});

describe("trackerRows", () => {
  it.each<{
    name: string;
    /** The quest that is a main quest; the others are side quests. */
    main?: string;
    start: string[];
    events?: QuestEvent[];
    want: TrackerRow[];
  }>([
    {
      name: "a counted step shows its icon and counter",
      start: ["berry_pie"],
      events: [berries(2)],
      want: [{ quest: "berry_pie", icon: "berry", counter: "2/5" }],
    },
    {
      name: "a talk step shows the speech icon and no counter",
      start: ["berry_pie"],
      events: [berries(5)],
      want: [{ quest: "berry_pie", icon: "speech", counter: "" }],
    },
    {
      name: "a step that needs just one item shows no counter",
      start: ["missing_hat"],
      events: [{ kind: "entered_area", id: "meadow" }],
      want: [{ quest: "missing_hat", icon: "hat", counter: "" }],
    },
    {
      name: "a not-started quest has no row",
      start: ["missing_hat"],
      want: [{ quest: "missing_hat", icon: "footsteps", counter: "" }],
    },
    {
      name: "a done quest has no row",
      start: ["missing_hat", "berry_pie"],
      events: [
        { kind: "entered_area", id: "meadow" },
        { kind: "item_collected", id: "grandmas_hat" },
        { kind: "talked_to", id: "grandma_hedgehog" },
      ],
      want: [{ quest: "berry_pie", icon: "berry", counter: "0/5" }],
    },
    {
      name: "side quests follow definition order",
      start: ["missing_hat", "berry_pie"],
      want: [
        { quest: "berry_pie", icon: "berry", counter: "0/5" },
        { quest: "missing_hat", icon: "footsteps", counter: "" },
      ],
    },
    {
      name: "a main quest sorts first",
      main: "missing_hat",
      start: ["berry_pie", "missing_hat"],
      want: [
        { quest: "missing_hat", icon: "footsteps", counter: "" },
        { quest: "berry_pie", icon: "berry", counter: "0/5" },
      ],
    },
  ])("$name", ({ main, start, events = [], want }) => {
    const log = createQuestLog(
      [berryPie, missingHat].map((quest) =>
        parseQuest({ ...quest, main: quest.id === main }),
      ),
    );
    start.forEach((id) => log.start(id));
    events.forEach((event) => log.handle(event));

    expect(trackerRows(log.entries())).toEqual(want);
  });
});

it("stacks the rows of three quests, the most at once, down from the slot without touching", () => {
  const slot = new Rect(new Vec(12, 52), new Vec(236, 116));

  expect(trackerRowBoxes(slot, 3)).toEqual([
    slot,
    new Rect(new Vec(12, 124), new Vec(236, 188)),
    new Rect(new Vec(12, 196), new Vec(236, 260)),
  ]);
});
