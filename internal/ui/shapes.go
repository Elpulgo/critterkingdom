package ui

import (
	"image/color"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The shape helpers below export the dialogue's code drawing for the title
// screen, which still draws its panels, buttons, flags and previews in code.

// FillRoundRect fills r with its corners rounded to radius.
func FillRoundRect(dst *ebiten.Image, r geom.Rect, radius float64, clr color.Color) {
	fillRoundRect(dst, r, radius, clr)
}

// StrokeRoundRect outlines r, rounded to radius, with a line width wide
// that lies inside r, so the outline does not grow the shape.
func StrokeRoundRect(dst *ebiten.Image, r geom.Rect, radius, width float64, clr color.Color) {
	strokeRoundRect(dst, r, radius, width, clr)
}

// FillEllipse fills an ellipse centred on cx, cy with radii rx and ry.
func FillEllipse(dst *ebiten.Image, cx, cy, rx, ry float64, clr color.Color) {
	fillEllipse(dst, cx, cy, rx, ry, clr)
}

// FillPath fills p in clr, anti-aliased.
func FillPath(dst *ebiten.Image, p *vector.Path, clr color.Color) {
	fillPath(dst, p, clr)
}

// StrokePath draws p with a line width wide, with round ends and corners.
func StrokePath(dst *ebiten.Image, p *vector.Path, width float64, clr color.Color) {
	strokePath(dst, p, width, clr)
}
