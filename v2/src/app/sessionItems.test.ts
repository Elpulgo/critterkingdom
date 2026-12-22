import { afterEach, expect, it, vi } from "vitest";
import { Vec } from "../rules/geom/geom";
import { parseCatalog } from "../rules/inventory/catalog";
import { createSession } from "../rules/session/session";
import { sessionItems } from "./sessionItems";

afterEach(() => {
  vi.restoreAllMocks();
});

it("an item that no catalog knows is logged once and gone, and the game goes on", () => {
  // Stands in for the browser's console, and keeps the test's output clean.
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const items = sessionItems(createSession([], parseCatalog([])), "meadow");
  const bery = {
    objectId: 7,
    itemId: "bery",
    quest: "",
    pos: new Vec(1, 1),
  };
  expect(items.shown(bery)).toBe(true);

  items.pick(bery);

  expect(items.shown(bery)).toBe(false);
  expect(logged.mock.calls).toHaveLength(1);
  expect(String(logged.mock.calls[0][0])).toContain('"bery"');
});
