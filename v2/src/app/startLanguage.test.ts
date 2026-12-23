import { expect, it } from "vitest";
import type { Lang } from "../rules/i18n/i18n";
import { startLanguage } from "./startLanguage";

it.each<{ name: string; option?: Lang; saved: string; want: Lang }>([
  {
    name: "the start option before the saved language",
    option: "sv",
    saved: "en",
    want: "sv",
  },
  {
    name: "the start option when nothing is saved",
    option: "en",
    saved: "",
    want: "en",
  },
  { name: "the saved language before Swedish", saved: "en", want: "en" },
  { name: "Swedish when nothing is chosen", saved: "", want: "sv" },
  {
    name: "Swedish when the game does not have the saved language",
    saved: "de",
    want: "sv",
  },
])("starts in $name", ({ option, saved, want }) => {
  expect(startLanguage(option, saved)).toBe(want);
});
