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
	centre, half, inset := insetView(view, margin)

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

// insetView returns the centre of view, half the size of view inset by
// margin on every side (never below zero), and that inset view.
func insetView(view geom.Rect, margin float64) (centre, half geom.Vec, inset geom.Rect) {
	centre = view.Min.Add(view.Max).Scale(0.5)
	half = geom.Vec{
		X: math.Max(0, (view.Max.X-view.Min.X)/2-margin),
		Y: math.Max(0, (view.Max.Y-view.Min.Y)/2-margin),
	}
	return centre, half, geom.Rect{Min: centre.Sub(half), Max: centre.Add(half)}
}

// AvoidRects moves the arrow a, placed by PlaceArrow for target in view with
// margin, out of the rectangles in keepOut, such as the HUD's rows and
// buttons, so they do not hide it. radius is how far the arrow reaches from
// its centre, such as ArrowRadius times the unit; all in the units of view.
//
// While the arrow's centre is less than radius from a rectangle, it moves
// the shortest way out, first trying down, then right, left and up, but
// never out of view inset by margin. A moved arrow points from where it now
// is straight at target and no longer hovers. An arrow clear of every
// rectangle, or one with no way out inside the inset view, is returned as
// it is.
func AvoidRects(a Arrow, view geom.Rect, target geom.Vec, margin, radius float64, keepOut []geom.Rect) Arrow {
	_, _, inset := insetView(view, margin)
	pos := a.Pos
	moved := false
	// Each step leaves one grown rectangle; this many steps is enough to
	// walk out of a stack of them without looping forever.
	for range 4*len(keepOut) + 1 {
		grown, ok := firstContaining(keepOut, radius, pos)
		if !ok {
			break
		}
		exits := [...]geom.Vec{
			{X: pos.X, Y: grown.Max.Y},
			{X: grown.Max.X, Y: pos.Y},
			{X: grown.Min.X, Y: pos.Y},
			{X: pos.X, Y: grown.Min.Y},
		}
		best, bestDist := pos, math.Inf(1)
		for _, e := range exits {
			if d := e.Sub(pos).Len(); inset.Contains(e) && d < bestDist {
				best, bestDist = e, d
			}
		}
		if bestDist == math.Inf(1) {
			break
		}
		pos, moved = best, true
	}
	if !moved {
		return a
	}
	a.Pos, a.Over = pos, false
	if d := target.Sub(pos); !d.IsZero() {
		a.Angle = math.Atan2(d.Y, d.X)
	}
	return a
}

// firstContaining returns the first rectangle of rects, grown by radius on
// every side, that has p strictly inside it, and false when there is none.
func firstContaining(rects []geom.Rect, radius float64, p geom.Vec) (geom.Rect, bool) {
	for _, r := range rects {
		g := r.Inset(-radius)
		if p.X > g.Min.X && p.X < g.Max.X && p.Y > g.Min.Y && p.Y < g.Max.Y {
			return g, true
		}
	}
	return geom.Rect{}, false
}

// Helper arrow sizes, in CSS pixels; they are multiplied by the unit.
const (
	// ArrowRadius is how far the drawn arrow, its outline and its shadow
	// reach from its centre, at most: the reach AvoidRects keeps clear.
	ArrowRadius = 30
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
