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

// maxFurDistance is how far, in 8-bit RGB units, a pixel may lie from the
// segment between the art's fur and outline colours and still count as fur.
// It takes in the slightly off colours the art export leaves at part edges,
// such as #be4b2f beside the fox's #be4a2f outline, but not the eyes, the
// belly cream or a hedgehog's dark spines.
const maxFurDistance = 24

// Recolour returns img in the coat with the id coatID of the species. The
// species' art is drawn in its first coat, so each pixel is projected onto
// the segment from that coat's fur colour to its outline colour: a pixel
// close to the segment becomes the same blend of the chosen coat's fur and
// outline colours, with its alpha kept, and any other pixel is unchanged. For
// the species' first coat, or a coat that falls back to it as avatar.Coat
// does, img itself is returned.
func Recolour(img image.Image, species, coatID string) image.Image {
	art, coat := Coat(species, ""), Coat(species, coatID)
	if coat == art {
		return img
	}
	b := img.Bounds()
	out := image.NewNRGBA(b)
	draw.Draw(out, b, img, b.Min, draw.Src)
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			c := out.NRGBAAt(x, y)
			if c.A == 0 {
				continue
			}
			t, ok := furBlend(c, art)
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

// furBlend projects c onto the segment from the art coat's fur colour (t = 0)
// to its outline colour (t = 1). It reports false when c lies further than
// maxFurDistance from the segment.
func furBlend(c color.NRGBA, art Swatch) (float64, bool) {
	f := [3]float64{float64(art.Fur.R), float64(art.Fur.G), float64(art.Fur.B)}
	o := [3]float64{float64(art.Outline.R), float64(art.Outline.G), float64(art.Outline.B)}
	p := [3]float64{float64(c.R), float64(c.G), float64(c.B)}
	var dot, length float64
	for i := range 3 {
		d := o[i] - f[i]
		dot += (p[i] - f[i]) * d
		length += d * d
	}
	t := 0.0
	if length > 0 {
		t = math.Max(0, math.Min(1, dot/length))
	}
	var dist float64
	for i := range 3 {
		d := p[i] - (f[i] + t*(o[i]-f[i]))
		dist += d * d
	}
	return t, dist <= maxFurDistance*maxFurDistance
}

// lerp blends from a (t = 0) to b (t = 1), rounded to the nearest value.
func lerp(a, b uint8, t float64) uint8 {
	return uint8(math.Round(float64(a) + t*(float64(b)-float64(a))))
}
