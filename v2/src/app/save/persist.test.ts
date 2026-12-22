import { describe, expect, it } from "vitest";
import { requestPersistence } from "./persist";

describe("asking the browser to keep the saves", () => {
  it("does not ask again when storage is already persistent", async () => {
    const browser = fakeStorageManager({ persistent: true, answer: false });

    expect(await requestPersistence(browser.manager)).toBe(true);
    expect(browser.wasAsked()).toBe(false);
  });

  it.each([{ answer: true }, { answer: false }])(
    "asks when storage is not persistent yet and reports the answer $answer",
    async ({ answer }) => {
      const browser = fakeStorageManager({ persistent: false, answer });

      expect(await requestPersistence(browser.manager)).toBe(answer);
      expect(browser.wasAsked()).toBe(true);
    },
  );

  it.each([
    { name: "has no storage manager", manager: undefined },
    {
      name: "cannot persist storage",
      manager: { persisted: () => Promise.resolve(false) },
    },
    {
      name: "fails to say whether storage is persistent",
      manager: {
        persisted: () => Promise.reject(new TypeError("not allowed")),
        persist: () => Promise.resolve(true),
      },
    },
    {
      name: "fails the request",
      manager: {
        persisted: () => Promise.resolve(false),
        persist: () => Promise.reject(new TypeError("not allowed")),
      },
    },
  ])("carries on without it when the browser $name", async ({ manager }) => {
    expect(await requestPersistence(manager)).toBe(false);
  });
});

/** Stands in for the browser's navigator.storage, which Node does not have. */
function fakeStorageManager(browser: { persistent: boolean; answer: boolean }) {
  let asked = false;
  const manager = {
    persisted: () => Promise.resolve(browser.persistent),
    persist: () => {
      asked = true;
      return Promise.resolve(browser.answer);
    },
  };
  return { manager, wasAsked: () => asked };
}
