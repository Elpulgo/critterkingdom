package avatar

import (
	"image"
	"image/color"
	"image/draw"
	"math"

	"github.com/Elpulgo/critterkingdom/internal/anim"
)

// furParts are the parts of a playable critter drawn in its coat. Every
// other part, such as the eyes, muzzle and nose, keeps its exported colours.
var furParts = map[string]bool{
	"body":       true,
	"head":       true,
	"ear_left":   true,
	"ear_right":  true,
	"tail":       true,
	"foot_left":  true,
	"foot_right": true,
	"spines":     true,
}

// artShade is a fur colour the exported art of a species uses besides its
// first coat's fur and outline colours, with T the place on the blend from
// fur (T = 0) to outline (T = 1) that the colour takes in another coat.
type artShade struct {
	Colour color.NRGBA
	T      float64
}

// artShades lists each species' extra fur shades in its exported art. The
// fox's feet, far ear, ear backs and a band on its tail are filled with its
// fur shade #d77643, 34 units from its #f77622..#be4a2f segment; it projects
// onto it at t = 2253/5354, about 0.42. The bunny's shade #e8b796 lies 11 units
// from its segment, so it needs no entry. The hedgehog's peach and taupe feet
// (#e8b796, #c28569) and its cream face are skin, not coat, and keep their
// colours like the fox's cream belly.
var artShades = map[string][]artShade{
	Fox: {{Colour: rgb(0xd77643), T: 0.42}},
}

// maxFurDistance is how far, in 8-bit RGB units, a pixel may lie from a
// segment between two of a species' art fur colours (its first coat's fur and
// outline, and its artShades) and still count as fur. It takes in the
// slightly off colours the art export leaves at part edges, such as #be4b2f
// beside the fox's #be4a2f outline, but not the eyes, the fox's cream belly
// and #e4a672 highlight, its pink inner ears, a hedgehog's dark spines or its
// feet.
const maxFurDistance = 24

// Recolour returns img in the coat with the id coatID of the species. The
// species' art is drawn in its first coat, so each pixel is projected onto
// the segment from that coat's fur colour to its outline colour, and onto the
// segments joining those and the species' artShades: a pixel close to one
// becomes the same blend of the chosen coat's fur and outline colours, with
// its alpha kept, and any other pixel is unchanged. For the species' first
// coat, or a coat that falls back to it as avatar.Coat does, img itself is
// returned.
func Recolour(img image.Image, species, coatID string) image.Image {
	art, coat := Coat(species, ""), Coat(species, coatID)
	if coat == art {
		return img
	}
	anchors := append([]artShade{{Colour: art.Fur, T: 0}, {Colour: art.Outline, T: 1}}, artShades[species]...)
	b := img.Bounds()
	out := image.NewNRGBA(b)
	draw.Draw(out, b, img, b.Min, draw.Src)
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			c := out.NRGBAAt(x, y)
			if c.A == 0 {
				continue
			}
			t, ok := furBlend(c, anchors)
			if !ok {
				continue
			}
			out.SetNRGBA(x, y, color.NRGBA{
				R: lerp(coat.Fur.R, coat.Outline.R, t),
				G: lerp(coat.Fur.G, coat.Outline.G, t),
				B: lerp(coat.Fur.B, coat.Outline.B, t),
				A: c.A,
			})
		}
	}
	return out
}

// RecolourParts returns the part images of a character, keyed by image file
// name as layout names them, with the images of the fur parts in every view
// recoloured to the coat by Recolour. The images of every other part, such as
// eyes, eyes_closed, eyes_happy, muzzle and nose, are the originals. images
// itself is left as it is.
func RecolourParts(layout anim.Layout, images map[string]image.Image, species, coatID string) map[string]image.Image {
	fur := make(map[string]bool)
	for _, view := range []string{anim.ViewDown, anim.ViewUp, anim.ViewSide} {
		for _, part := range layout.View(view).Parts {
			if furParts[part.Name] {
				fur[part.Image] = true
			}
		}
	}
	out := make(map[string]image.Image, len(images))
	for name, img := range images {
		if fur[name] && img != nil {
			img = Recolour(img, species, coatID)
		}
		out[name] = img
	}
	return out
}

// furBlend finds the segment between two of the anchors nearest to c and
// returns where c falls on the fur-to-outline blend: the anchors' T values
// blended as far along that segment as c projects. It reports false when c
// lies further than maxFurDistance from every segment.
func furBlend(c color.NRGBA, anchors []artShade) (float64, bool) {
	p := rgbOf(c)
	best, bestT := math.Inf(1), 0.0
	for i := range anchors {
		for j := i + 1; j < len(anchors); j++ {
			a, b := rgbOf(anchors[i].Colour), rgbOf(anchors[j].Colour)
			var dot, length float64
			for k := range 3 {
				d := b[k] - a[k]
				dot += (p[k] - a[k]) * d
				length += d * d
			}
			s := 0.0
			if length > 0 {
				s = math.Max(0, math.Min(1, dot/length))
			}
			var dist float64
			for k := range 3 {
				d := p[k] - (a[k] + s*(b[k]-a[k]))
				dist += d * d
			}
			if dist < best {
				best, bestT = dist, anchors[i].T+s*(anchors[j].T-anchors[i].T)
			}
		}
	}
	return bestT, best <= maxFurDistance*maxFurDistance
}

// rgbOf returns the red, green and blue of c as floats.
func rgbOf(c color.NRGBA) [3]float64 {
	return [3]float64{float64(c.R), float64(c.G), float64(c.B)}
}

// lerp blends from a (t = 0) to b (t = 1), rounded to the nearest value.
func lerp(a, b uint8, t float64) uint8 {
	return uint8(math.Round(float64(a) + t*(float64(b)-float64(a))))
}
