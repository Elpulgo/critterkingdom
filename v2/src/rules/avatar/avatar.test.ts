import { expect, it } from "vitest";
import { cleanName } from "./avatar";

it.each([
  {
    name: "spaces around a name are trimmed",
    typed: "  Måns  ",
    want: "Måns",
  },
  {
    name: "a name at the limit is kept whole",
    typed: "Åsa-Märta Öb",
    want: "Åsa-Märta Öb",
  },
  {
    name: "a longer name is cut to twelve letters with å, ä and ö intact",
    typed: "Ölmåäöåäöåäöxyz",
    want: "Ölmåäöåäöåäö",
  },
  {
    name: "a letter outside the basic plane counts as one and is not split",
    typed: "Abcdefghijk🦊xyz",
    want: "Abcdefghijk🦊",
  },
  {
    name: "a cut that ends on a space drops the space",
    typed: "Abcdefghijk lmnop",
    want: "Abcdefghijk",
  },
  {
    name: "an empty name becomes the first preset",
    typed: "",
    want: "Pip",
  },
  {
    name: "an all-space name becomes the first preset",
    typed: "  \t ",
    want: "Pip",
  },
])("$name", ({ typed, want }) => {
  expect(cleanName(typed)).toBe(want);
});
