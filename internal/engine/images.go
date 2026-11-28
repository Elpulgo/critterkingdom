package engine

import "github.com/hajimehoshi/ebiten/v2"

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
