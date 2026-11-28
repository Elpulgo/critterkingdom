package ui

import (
	"math"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// Arrow is where the helper arrow is drawn and which way it points.
type Arrow struct {
	// Pos is the centre of the arrow, in the units of the view given to
	// PlaceArrow.
	Pos geom.Vec
	// Angle is the direction the arrow points, in radians: 0 points right
	// and math.Pi/2 down, since y grows downwards.
	Angle float64
	// Over is true when the arrow hovers above a target inside the view,
	// pointing down, instead of sitting at the edge.
	Over bool
}

// PlaceArrow places the helper arrow for target in view, both in the same
// units, such as screen pixels.
//
// When target is inside view, edges included, and at least margin below
// the top of view inset by margin, the arrow hovers margin above target and
// points down. It is moved sideways into view inset by margin, so a target
// near the left or right edge still has its arrow on the screen.
//
// Otherwise the arrow sits where the line from the view's centre to target
// crosses the edge of view inset by margin, and points along that line,
// towards target. That includes a target inside view but too near its top
// for the arrow to fit above it: the arrow then sits at the inset top edge,
// below target, pointing up at it, rather than below target pointing away.
//
// On an axis where view is no larger than twice margin, the arrow sits at
// the view's centre.
func PlaceArrow(view geom.Rect, target geom.Vec, margin float64) Arrow {
	centre := view.Min.Add(view.Max).Scale(0.5)
	// half is half the size of the inset view, never below zero.
	half := geom.Vec{
		X: math.Max(0, (view.Max.X-view.Min.X)/2-margin),
		Y: math.Max(0, (view.Max.Y-view.Min.Y)/2-margin),
	}
	inset := geom.Rect{Min: centre.Sub(half), Max: centre.Add(half)}

	d := target.Sub(centre)
	hover := target.Sub(geom.Vec{Y: margin})
	// A target at the centre has no line to follow to the edge; that only
	// fails the fit check when view is too short to inset.
	if view.Contains(target) && (hover.Y >= inset.Min.Y || d == (geom.Vec{})) {
		return Arrow{Pos: inset.Clamp(hover), Angle: math.Pi / 2, Over: true}
	}
	// t is how far along d the inset edge is: the nearer of the side the
	// line leaves through and the top or bottom.
	t := math.Inf(1)
	if d.X != 0 {
		t = half.X / math.Abs(d.X)
	}
	if d.Y != 0 {
		t = math.Min(t, half.Y/math.Abs(d.Y))
	}
	return Arrow{Pos: centre.Add(d.Scale(t)), Angle: math.Atan2(d.Y, d.X)}
}

// Helper arrow sizes, in CSS pixels; they are multiplied by the unit.
const (
	// ArrowMargin is the gap PlaceArrow is given: from the screen's edge to
	// the arrow's centre, and from the target up to the arrow's centre when
	// it hovers over it.
	ArrowMargin = 48
	// helperLength is the arrow's length from tail to tip, helperWidth the
	// width of its head and helperShaft the width of its tail.
	helperLength = 44
	helperWidth  = 40
	helperShaft  = 18
	// helperOutline is the width of its outline, helperBob how far it moves
	// up and down while it hovers over a target.
	helperOutline = 4
	helperBob     = 6
	// helperBobSpeed is the bob's speed, in radians per second.
	helperBobSpeed = 5
)

// DrawArrow draws the helper arrow a, placed by PlaceArrow in screen
// pixels with a margin of ArrowMargin times unit: a sunny yellow arrow with
// a cocoa outline. When it hovers over its target it bobs up and down with
// t, the time in seconds.
func DrawArrow(screen *ebiten.Image, a Arrow, t, unit float64) {
	u := unit
	if u <= 0 {
		u = 1
	}
	pos := a.Pos
	if a.Over {
		pos.Y += math.Sin(t*helperBobSpeed) * helperBob * u
	}
	drop := geom.Vec{Y: shadowDrop * u}
	fillPath(screen, arrowPath(pos.Add(drop), a.Angle, u), dropShadow)
	p := arrowPath(pos, a.Angle, u)
	fillPath(screen, p, sunnyYellow)
	strokePath(screen, p, helperOutline*u, cocoa)
}

// arrowPath returns the outline of the helper arrow centred on pos,
// pointing at angle, with unit screen pixels per CSS pixel.
func arrowPath(pos geom.Vec, angle, u float64) *vector.Path {
	sin, cos := math.Sincos(angle)
	// at returns the point x along the arrow and y across it, in CSS
	// pixels from its centre, turned to angle.
	at := func(x, y float64) (float32, float32) {
		x, y = x*u, y*u
		return float32(pos.X + x*cos - y*sin), float32(pos.Y + x*sin + y*cos)
	}
	const tip, neck, tail = helperLength / 2, 0, -helperLength / 2
	var p vector.Path
	p.MoveTo(at(tip, 0))
	p.LineTo(at(neck, helperWidth/2))
	p.LineTo(at(neck, helperShaft/2))
	p.LineTo(at(tail, helperShaft/2))
	p.LineTo(at(tail, -helperShaft/2))
	p.LineTo(at(neck, -helperShaft/2))
	p.LineTo(at(neck, -helperWidth/2))
	p.Close()
	return &p
}
