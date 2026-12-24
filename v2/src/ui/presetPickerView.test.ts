// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { createPresetPickerView } from "./presetPickerView";

it("a tap that began while the map was loading picks no age when it ends on one", () => {
  const picked: string[] = [];
  const { element } = createPresetPickerView({
    url: (path) => path,
    t: (key) => key,
    onPick: (preset) => picked.push(preset),
  });
  document.body.replaceChildren(element);
  const [littleExplorer] = element.querySelectorAll("button");
  const click = () =>
    littleExplorer.dispatchEvent(
      new PointerEvent("click", { bubbles: true, detail: 1 }),
    );

  click();
  expect(picked).toEqual([]);

  littleExplorer.dispatchEvent(
    new PointerEvent("pointerdown", { bubbles: true }),
  );
  click();
  expect(picked).toEqual(["little-explorer"]);
});
