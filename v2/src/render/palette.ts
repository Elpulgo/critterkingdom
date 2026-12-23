/**
 * The Endesga 32 palette, in the order and with the swatch names of
 * docs/ART-BIBLE.md, as the hex numbers three.js takes. Every colour of the 3D
 * environment comes from here; the source is
 * assets-src/palettes/endesga_32.gpl, and a test keeps the two the same.
 */
export const PALETTE = {
  rustRed: 0xbe4a2f,
  warmOchre: 0xd77643,
  cream: 0xead4aa,
  lightTan: 0xe4a672,
  woodBrown: 0xb86f50,
  barkBrown: 0x733e39,
  cocoa: 0x3e2731,
  berryCrimson: 0xa22633,
  poppyRed: 0xe43b44,
  foxOrange: 0xf77622,
  marigold: 0xfeae34,
  sunnyYellow: 0xfee761,
  meadowGreen: 0x63c74d,
  leafGreen: 0x3e8948,
  pineGreen: 0x265c42,
  deepTeal: 0x193c3e,
  deepWaterBlue: 0x124e89,
  pondBlue: 0x0099db,
  skyCyan: 0x2ce8f5,
  white: 0xffffff,
  paleSlate: 0xc0cbdc,
  coolGrey: 0x8b9bb4,
  slateBlue: 0x5a6988,
  duskIndigo: 0x3a4466,
  midnightBlue: 0x262b44,
  ink: 0x181425,
  brightMagenta: 0xff0044,
  plumPurple: 0x68386c,
  orchidPurple: 0xb55088,
  blossomPink: 0xf6757a,
  peach: 0xe8b796,
  warmTaupe: 0xc28569,
} as const;

/** One of the 32 colours; any other number is a type error. */
export type PaletteColor = (typeof PALETTE)[keyof typeof PALETTE];

/** The colour of each mushroom that a map may name. */
const MUSHROOM_COLORS: Readonly<Partial<Record<string, PaletteColor>>> = {
  red: PALETTE.poppyRed,
  blue: PALETTE.pondBlue,
  yellow: PALETTE.sunnyYellow,
  green: PALETTE.meadowGreen,
  purple: PALETTE.orchidPurple,
};

/** The colour that a mushroom's name for it, such as "red", stands for. */
export function mushroomColor(name: string): PaletteColor {
  const color = MUSHROOM_COLORS[name];
  if (color === undefined) {
    throw new Error(`no mushroom is "${name}"`);
  }
  return color;
}
