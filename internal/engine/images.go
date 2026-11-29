package engine

import (
	"fmt"

	"github.com/hajimehoshi/ebiten/v2"
)

// RequireImage reports missing required artwork instead of drawing a fallback.
func RequireImage(images map[string]*ebiten.Image, name string) *ebiten.Image {
	img := images[name]
	if img == nil || img.Bounds().Empty() {
		panic(fmt.Sprintf("missing required image %q", name))
	}
	return img
}

// ValidateImages checks artwork at setup before it is needed for drawing.
func ValidateImages(images map[string]*ebiten.Image, names ...string) error {
	for _, name := range names {
		img := images[name]
		if img == nil || img.Bounds().Empty() {
			return fmt.Errorf("missing required image %q", name)
		}
	}
	return nil
}

// DrawImageRect draws img in a screen-pixel rectangle with the given opacity.
func DrawImageRect(dst, img *ebiten.Image, x, y, w, h, alpha float64) {
	b := img.Bounds()
	var op ebiten.DrawImageOptions
	op.GeoM.Scale(w/float64(b.Dx()), h/float64(b.Dy()))
	op.GeoM.Translate(x, y)
	op.ColorScale.ScaleAlpha(float32(alpha))
	op.Filter = ebiten.FilterLinear
	dst.DrawImage(img, &op)
}
