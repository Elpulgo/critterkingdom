// Package pngopt makes PNGs smaller for the browser download. Optimize
// reduces an image to at most 256 colours with a median cut (no dithering)
// and keeps whichever of the palette PNG and a truecolour PNG, both at the
// best deflate level, is smallest, never anything larger than its input.
//
// The reduction never changes size, shape or transparency: the output has
// the input's bounds, fully transparent pixels stay fully transparent and
// fully opaque pixels stay fully opaque. An image that already has at most
// 256 colours, and any image in lossless mode, keeps its exact pixels.
package pngopt

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"sort"
)

// MaxColours is the most colours Optimize leaves in an image.
const MaxColours = 256

// Optimize returns the smallest encoding of the PNG in data. With lossless
// it keeps every pixel as it is; otherwise an image with more than
// MaxColours colours is reduced to MaxColours. When no encoding is smaller
// than data, data itself is returned unchanged. Bytes that are not a PNG are
// an error.
func Optimize(data []byte, lossless bool) ([]byte, error) {
	src, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf("pngopt: not a PNG: %w", err)
	}
	img := toNRGBA(src)

	var candidates []image.Image
	if pal, ok := exactPalette(img); ok {
		candidates = append(candidates, paletted(img, pal), img)
	} else if lossless {
		candidates = append(candidates, img)
	} else {
		reduced, pal := quantize(img)
		// The reduced image's sorted palette is what a second pass would
		// try, so offering it now leaves a second pass nothing smaller.
		sorted, _ := exactPalette(reduced)
		candidates = append(candidates, paletted(reduced, pal), paletted(reduced, sorted), reduced)
	}

	best := data
	enc := png.Encoder{CompressionLevel: png.BestCompression}
	for _, c := range candidates {
		var buf bytes.Buffer
		if err := enc.Encode(&buf, c); err != nil {
			return nil, fmt.Errorf("pngopt: encode: %w", err)
		}
		if buf.Len() < len(best) {
			best = buf.Bytes()
		}
	}
	return best, nil
}

// toNRGBA copies img into a non-premultiplied 8-bit image with the same bounds.
func toNRGBA(img image.Image) *image.NRGBA {
	if n, ok := img.(*image.NRGBA); ok {
		return n
	}
	b := img.Bounds()
	out := image.NewNRGBA(b)
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			out.SetNRGBA(x, y, color.NRGBAModel.Convert(img.At(x, y)).(color.NRGBA))
		}
	}
	return out
}

// key packs a colour into one comparable value.
func key(c color.NRGBA) uint32 {
	return uint32(c.R)<<24 | uint32(c.G)<<16 | uint32(c.B)<<8 | uint32(c.A)
}

func unkey(k uint32) color.NRGBA {
	return color.NRGBA{R: uint8(k >> 24), G: uint8(k >> 16), B: uint8(k >> 8), A: uint8(k)}
}

// exactPalette returns every colour of img, sorted, when there are at most
// MaxColours of them.
func exactPalette(img *image.NRGBA) ([]color.NRGBA, bool) {
	seen := make(map[uint32]bool)
	b := img.Bounds()
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			seen[key(img.NRGBAAt(x, y))] = true
			if len(seen) > MaxColours {
				return nil, false
			}
		}
	}
	keys := make([]uint32, 0, len(seen))
	for k := range seen {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool { return keys[i] < keys[j] })
	pal := make([]color.NRGBA, len(keys))
	for i, k := range keys {
		pal[i] = unkey(k)
	}
	return pal, true
}

// paletted maps img, whose every colour is in pal, onto a palette image.
// Colours that are not fully opaque come first so the PNG's transparency
// chunk stays short.
func paletted(img *image.NRGBA, pal []color.NRGBA) *image.Paletted {
	ordered := make([]color.NRGBA, 0, len(pal))
	for _, c := range pal {
		if c.A != 255 {
			ordered = append(ordered, c)
		}
	}
	for _, c := range pal {
		if c.A == 255 {
			ordered = append(ordered, c)
		}
	}
	index := make(map[uint32]uint8, len(ordered))
	palette := make(color.Palette, len(ordered))
	for i, c := range ordered {
		palette[i] = c
		if _, dup := index[key(c)]; !dup {
			index[key(c)] = uint8(i)
		}
	}

	b := img.Bounds()
	out := image.NewPaletted(b, palette)
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			i, ok := index[key(img.NRGBAAt(x, y))]
			if !ok {
				panic("pngopt: colour missing from palette")
			}
			out.SetColorIndex(x, y, i)
		}
	}
	return out
}

// entry is one distinct colour and how many pixels have it.
type entry struct {
	c     color.NRGBA
	count int
}

// box is a group of distinct colours that becomes one palette colour.
type box struct {
	entries []entry
}

// channel returns channel ch (0 R, 1 G, 2 B, 3 A) of c.
func channel(c color.NRGBA, ch int) uint8 {
	switch ch {
	case 0:
		return c.R
	case 1:
		return c.G
	case 2:
		return c.B
	default:
		return c.A
	}
}

// widest returns the channel with the largest spread in the box and that spread.
func (b box) widest() (ch, spread int) {
	for k := 0; k < 4; k++ {
		lo, hi := uint8(255), uint8(0)
		for _, e := range b.entries {
			v := channel(e.c, k)
			lo, hi = min(lo, v), max(hi, v)
		}
		if s := int(hi) - int(lo); s > spread {
			ch, spread = k, s
		}
	}
	return ch, spread
}

// split cuts the box along its widest channel at the pixel-weighted median.
func (b box) split() (box, box) {
	ch, _ := b.widest()
	sort.Slice(b.entries, func(i, j int) bool {
		vi, vj := channel(b.entries[i].c, ch), channel(b.entries[j].c, ch)
		if vi != vj {
			return vi < vj
		}
		return key(b.entries[i].c) < key(b.entries[j].c)
	})
	total := 0
	for _, e := range b.entries {
		total += e.count
	}
	at, run := 1, 0
	for i, e := range b.entries[:len(b.entries)-1] {
		run += e.count
		at = i + 1
		if 2*run >= total {
			break
		}
	}
	return box{b.entries[:at]}, box{b.entries[at:]}
}

// average is the pixel-weighted mean colour of the box, rounded. A box of
// fully opaque colours averages to fully opaque, and a box of colours that
// are neither fully opaque nor fully transparent averages to one that is
// neither too.
func (b box) average() color.NRGBA {
	var sum [4]int
	total := 0
	for _, e := range b.entries {
		for k := 0; k < 4; k++ {
			sum[k] += int(channel(e.c, k)) * e.count
		}
		total += e.count
	}
	var avg [4]uint8
	for k := range avg {
		avg[k] = uint8((sum[k] + total/2) / total)
	}
	return color.NRGBA{R: avg[0], G: avg[1], B: avg[2], A: avg[3]}
}

// quantize reduces img to at most MaxColours colours with a median cut and
// returns the reduced image and its palette. Every fully transparent pixel
// becomes one transparent colour, and fully opaque colours are never grouped
// with partly transparent ones, so no pixel changes between fully
// transparent, partly transparent and fully opaque.
func quantize(img *image.NRGBA) (*image.NRGBA, []color.NRGBA) {
	counts := make(map[uint32]int)
	transparent := false
	b := img.Bounds()
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			c := img.NRGBAAt(x, y)
			if c.A == 0 {
				transparent = true
				continue
			}
			counts[key(c)]++
		}
	}

	var opaque, translucent box
	keys := make([]uint32, 0, len(counts))
	for k := range counts {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool { return keys[i] < keys[j] })
	for _, k := range keys {
		e := entry{c: unkey(k), count: counts[k]}
		if e.c.A == 255 {
			opaque.entries = append(opaque.entries, e)
		} else {
			translucent.entries = append(translucent.entries, e)
		}
	}

	budget := MaxColours
	if transparent {
		budget--
	}
	var boxes []box
	for _, bx := range []box{opaque, translucent} {
		if len(bx.entries) > 0 {
			boxes = append(boxes, bx)
		}
	}
	for len(boxes) < budget {
		pick, best := -1, 0
		for i, bx := range boxes {
			if len(bx.entries) < 2 {
				continue
			}
			if _, s := bx.widest(); s > best {
				pick, best = i, s
			}
		}
		if pick < 0 {
			break
		}
		lo, hi := boxes[pick].split()
		boxes[pick] = lo
		boxes = append(boxes, hi)
	}

	mapping := make(map[uint32]color.NRGBA, len(counts))
	var pal []color.NRGBA
	if transparent {
		pal = append(pal, color.NRGBA{})
	}
	for _, bx := range boxes {
		avg := bx.average()
		pal = append(pal, avg)
		for _, e := range bx.entries {
			mapping[key(e.c)] = avg
		}
	}

	out := image.NewNRGBA(b)
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			c := img.NRGBAAt(x, y)
			if c.A == 0 {
				out.SetNRGBA(x, y, color.NRGBA{})
				continue
			}
			out.SetNRGBA(x, y, mapping[key(c)])
		}
	}
	return out, pal
}
