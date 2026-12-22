import { describe, expect, it } from "vitest";
import { parseQuest } from "./definition";
import { createQuestLog } from "./log";
import type { QuestEvent } from "./log";
import { restoreQuestLog, snapshot } from "./state";

/** One never started, one left mid-counter on its second step, one finished. */
const quests = [
  { id: "not_yet", steps: [{ type: "talk", npc: "owl" }] },
  {
    id: "berry_pie",
    steps: [
      { type: "talk", npc: "mole" },
      { type: "collect", item: "berry", count: 5 },
      { type: "talk", npc: "mole" },
    ],
  },
  {
    id: "lost_key",
    steps: [{ type: "find", target: "lost_key" }],
    reward: { sticker: "key_keeper" },
  },
].map(parseQuest);

const berry: QuestEvent = { kind: "item_collected", id: "berry" };

describe("a quest log restored from its saved state", () => {
  it("stands where it stood, also mid-counter, and play continues", () => {
    const log = createQuestLog(quests);
    log.start("berry_pie");
    log.start("lost_key");
    log.handle({ kind: "talked_to", id: "mole" });
    log.handle(berry);
    log.handle(berry);
    log.handle({ kind: "hidden_found", id: "lost_key" });

    const saved = JSON.stringify(snapshot(log));
    expect(JSON.parse(saved)).toEqual({
      quests: {
        berry_pie: { status: "active", step: 1, count: 2 },
        lost_key: { status: "done" },
      },
    });

    const restored = restoreQuestLog(quests, JSON.parse(saved));
    const [notYet, berryPie, lostKey] = quests;
    expect(restored.entries()).toEqual([
      { quest: notYet, status: "not_started", step: 0, count: 0, need: 1 },
      { quest: berryPie, status: "active", step: 1, count: 2, need: 5 },
      { quest: lostKey, status: "done", step: 0, count: 1, need: 1 },
    ]);
    expect(restored.handle(berry)).toEqual([
      { quest: "berry_pie", kind: "progressed", step: 1, count: 3, need: 5 },
    ]);
  });

  it("does not grant a done quest's reward again", () => {
    const missingHat = parseQuest({
      id: "missing_hat",
      steps: [
        { type: "goto", target: "meadow" },
        { type: "collect", item: "grandmas_hat", count: 1 },
        { type: "talk", npc: "grandma_hedgehog" },
      ],
      reward: { sticker: "hat_hero", item: "cookie" },
    });
    const log = restoreQuestLog([missingHat], {
      quests: { missing_hat: { status: "done" } },
    });

    const events: QuestEvent[] = [
      { kind: "entered_area", id: "meadow" },
      { kind: "item_collected", id: "grandmas_hat" },
      { kind: "talked_to", id: "grandma_hedgehog" },
    ];
    for (const event of events) {
      expect(log.handle(event), event.kind).toEqual([]);
    }
    expect(() => log.start("missing_hat")).toThrow("already done");
    expect(log.entries()).toEqual([
      { quest: missingHat, status: "done", step: 2, count: 1, need: 1 },
    ]);
  });

  it("reads a step and a counter that v1 left out of its save as 0", () => {
    const log = restoreQuestLog(quests, {
      quests: { berry_pie: { status: "active" } },
    });

    expect(log.progress("berry_pie")).toEqual({ step: 0, count: 0, need: 1 });
  });

  it.each([
    {
      name: "an unknown status",
      entry: { status: "finished" },
      reason: 'quest "berry_pie": unknown status "finished"',
    },
    {
      name: "not started, which is not a saved status",
      entry: { status: "not_started" },
      reason: 'quest "berry_pie": unknown status "not_started"',
    },
    {
      name: "a negative step",
      entry: { status: "active", step: -1 },
      reason: 'quest "berry_pie": step -1 outside its 3 steps',
    },
    {
      name: "a step past the last",
      entry: { status: "active", step: 3 },
      reason: 'quest "berry_pie": step 3 outside its 3 steps',
    },
    {
      name: "a step between two steps",
      entry: { status: "active", step: 0.5 },
      reason: 'field "quests.berry_pie.step" is 0.5, want a whole number',
    },
    {
      name: "a counter at the step's count",
      entry: { status: "active", step: 1, count: 5 },
      reason: 'quest "berry_pie": step 1: count 5 outside 0 to 4',
    },
    {
      name: "a negative counter",
      entry: { status: "active", step: 1, count: -1 },
      reason: 'quest "berry_pie": step 1: count -1 outside 0 to 4',
    },
    {
      name: "a counter on an uncounted step",
      entry: { status: "active", step: 0, count: 1 },
      reason: 'quest "berry_pie": step 0: count 1 outside 0 to 0',
    },
  ])("is refused with $name", ({ entry, reason }) => {
    expect(() =>
      restoreQuestLog(quests, { quests: { berry_pie: entry } }),
    ).toThrow(reason);
  });

  it("drops the state of a quest that is no longer in the data", () => {
    const berryPie = { status: "active", step: 1, count: 2 };
    const log = restoreQuestLog(quests, {
      quests: {
        removed_quest: { status: "active", step: 7, count: 3 },
        berry_pie: berryPie,
      },
    });

    expect(snapshot(log)).toEqual({ quests: { berry_pie: berryPie } });
  });
});
