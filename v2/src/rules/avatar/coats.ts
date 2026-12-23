/** One coat a child can pick for a species. */
export interface Coat {
  /** Its id as stored in a save, such as "grey". */
  readonly id: string;
  /** The fill of the fur, as 0xrrggbb. */
  readonly fur: number;
  /** The outline drawn round the fur, as 0xrrggbb. */
  readonly outline: number;
}

// Every colour here is one of the 32 of PALETTE in src/render/palette.ts,
// written out because the rules must not import from src/render/.

const FOX_ORANGE: Coat = { id: "orange", fur: 0xf77622, outline: 0xbe4a2f };

/** The coats every species can have after its own. */
export const SHARED_COATS: readonly Coat[] = [
  { id: "grey", fur: 0x8b9bb4, outline: 0x5a6988 },
  { id: "pink", fur: 0xf6757a, outline: 0xb55088 },
  { id: "yellow", fur: 0xfeae34, outline: 0xd77643 },
];

/** Each playable species' first coat, the one its art is drawn in. */
const FIRST_COATS: ReadonlyMap<string, Coat> = new Map([
  ["fox", FOX_ORANGE],
  ["bunny", { id: "cream", fur: 0xead4aa, outline: 0xc28569 }],
  ["hedgehog", { id: "brown", fur: 0xb86f50, outline: 0x733e39 }],
  ["horse", { id: "chestnut", fur: 0xbe4a2f, outline: 0x733e39 }],
  ["pony", { id: "white", fur: 0xffffff, outline: 0xc0cbdc }],
  // A doll's coat is her outfit, such as a dress and shoes. Her skin, hair and
  // eyes are drawn in other colours, so they stay.
  ["doll_star", { id: "blue", fur: 0x0099db, outline: 0x124e89 }],
  ["doll_dancer", { id: "plum", fur: 0xb55088, outline: 0x68386c }],
  ["doll_explorer", { id: "green", fur: 0x3e8948, outline: 0x265c42 }],
  // A little monster's coat is its fur, skin or shell. Its flames, fins, leaves
  // or sparks, its belly and its face stay.
  ["emberpup", { id: "red", fur: 0xe43b44, outline: 0xa22633 }],
  ["puddlefin", { id: "blue", fur: 0x0099db, outline: 0x124e89 }],
  ["leafling", { id: "brown", fur: 0xb86f50, outline: 0x733e39 }],
  ["zapbug", { id: "purple", fur: 0x68386c, outline: 0x3e2731 }],
]);

/**
 * The coats a child can pick for a species, its own first. An unknown species
 * gets the fox's.
 */
export function coatsOf(species: string): readonly Coat[] {
  return [FIRST_COATS.get(species) ?? FOX_ORANGE, ...SHARED_COATS];
}

/**
 * The species' coat with the given id. An unknown coat gives the species' first
 * coat and an unknown species the fox's first coat, so a save from an older or
 * newer game still draws a critter.
 */
export function coatOf(species: string, coatId: string): Coat {
  const first = FIRST_COATS.get(species);
  if (!first) {
    return FOX_ORANGE;
  }
  return SHARED_COATS.find(({ id }) => id === coatId) ?? first;
}
