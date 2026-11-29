package ui

import (
	"fmt"
	"image"
	"math"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// NineSlice is a panel or button image cut into a three by three grid: the
// corners are drawn unstretched, the edges stretched along their length and
// the middle both ways, so the image fits any rectangle with its rounded
// corners kept.
type NineSlice [3][3]*ebiten.Image

// NewNineSlice cuts img into a NineSlice, each corner a quarter of its
// shorter side. An image smaller than 4 by 4 pixels cannot be cut and gives
// an error.
func NewNineSlice(img *ebiten.Image) (NineSlice, error) {
	b := img.Bounds()
	if b.Dx() < 4 || b.Dy() < 4 {
		return NineSlice{}, fmt.Errorf("too small for nine-slicing: %v", b)
	}
	source := min(b.Dx(), b.Dy()) / 4
	xs := []int{b.Min.X, b.Min.X + source, b.Max.X - source, b.Max.X}
	ys := []int{b.Min.Y, b.Min.Y + source, b.Max.Y - source, b.Max.Y}
	var n NineSlice
	for row := 0; row < 3; row++ {
		for col := 0; col < 3; col++ {
			n[row][col] = img.SubImage(image.Rect(xs[col], ys[row], xs[col+1], ys[row+1])).(*ebiten.Image)
		}
	}
	return n, nil
}

// Draw stretches the image over r on dst with corners corner screen pixels
// across, at most half of r's shorter side, and the given opacity.
func (n NineSlice) Draw(dst *ebiten.Image, r geom.Rect, corner, alpha float64) {
	corner = math.Min(corner, math.Min((r.Max.X-r.Min.X)/2, (r.Max.Y-r.Min.Y)/2))
	dx := []float64{r.Min.X, r.Min.X + corner, r.Max.X - corner, r.Max.X}
	dy := []float64{r.Min.Y, r.Min.Y + corner, r.Max.Y - corner, r.Max.Y}
	for row := 0; row < 3; row++ {
		for col := 0; col < 3; col++ {
			engine.DrawImageRect(dst, n[row][col], dx[col], dy[row], dx[col+1]-dx[col], dy[row+1]-dy[row], alpha)
		}
	}
}
