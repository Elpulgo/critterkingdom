package ui

import (
	"math"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

func TestPlaceArrow_SitsOnTheInsetEdgeTowardsAnOffScreenTarget_AndHoversOverOneInView(t *testing.T) {
	// The view is 800 by 600 with its corner at 100,50, so its centre is
	// 500,350; inset by the margin of 40 it runs from 140,90 to 860,610.
	view := geom.Rect{Min: geom.Vec{X: 100, Y: 50}, Max: geom.Vec{X: 900, Y: 650}}
	const margin = 40
	tests := []struct {
		name   string
		target geom.Vec
		want   Arrow
	}{
		{"left", geom.Vec{X: -100, Y: 350}, Arrow{Pos: geom.Vec{X: 140, Y: 350}, Angle: math.Pi}},
		{"right", geom.Vec{X: 1200, Y: 350}, Arrow{Pos: geom.Vec{X: 860, Y: 350}, Angle: 0}},
		{"above", geom.Vec{X: 500, Y: -20}, Arrow{Pos: geom.Vec{X: 500, Y: 90}, Angle: -math.Pi / 2}},
		{"below", geom.Vec{X: 500, Y: 900}, Arrow{Pos: geom.Vec{X: 500, Y: 610}, Angle: math.Pi / 2}},
		// 800,800 from the centre: the bottom edge, 260 down, comes first.
		{"diagonal below right", geom.Vec{X: 1300, Y: 1150}, Arrow{Pos: geom.Vec{X: 760, Y: 610}, Angle: math.Pi / 4}},
		// -900,-300 from the centre: the left edge, 360 across, comes first,
		// at 0.4 of the way.
		{"diagonal above left", geom.Vec{X: -400, Y: 50}, Arrow{Pos: geom.Vec{X: 140, Y: 230}, Angle: -math.Pi + math.Atan(1.0/3)}},
		{"inside", geom.Vec{X: 600, Y: 450}, Arrow{Pos: geom.Vec{X: 600, Y: 410}, Angle: math.Pi / 2, Over: true}},
		// Near the left edge the hovering arrow moves right into the inset
		// view, still above the target.
		{"inside near the left edge stays on the screen", geom.Vec{X: 110, Y: 300}, Arrow{Pos: geom.Vec{X: 140, Y: 260}, Angle: math.Pi / 2, Over: true}},
		// The arrow would hover at y 90, exactly the inset top: it still fits.
		{"inside just far enough below the top hovers", geom.Vec{X: 500, Y: 130}, Arrow{Pos: geom.Vec{X: 500, Y: 90}, Angle: math.Pi / 2, Over: true}},
		// Hovering would put the arrow at y 30, above the inset top, so it
		// sits on the inset top edge below the target, pointing up at it:
		// 0,-290 from the centre, the top edge 260 up.
		{"inside just inside the top edge", geom.Vec{X: 500, Y: 60}, Arrow{Pos: geom.Vec{X: 500, Y: 90}, Angle: -math.Pi / 2}},
		// -400,-300 from the centre: the top edge, 260 up, comes first, at
		// 13/15 of the way, so 400*13/15 = 346⅔ to the left.
		{"inside at the top-left corner", geom.Vec{X: 100, Y: 50}, Arrow{Pos: geom.Vec{X: 500 - 400.0*13/15, Y: 90}, Angle: -math.Pi + math.Atan(3.0/4)}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := PlaceArrow(view, tc.target, margin)
			if got.Over != tc.want.Over || !near(got.Pos.X, tc.want.Pos.X) || !near(got.Pos.Y, tc.want.Pos.Y) || !near(got.Angle, tc.want.Angle) {
				t.Errorf("PlaceArrow(%v) = %+v; want %+v", tc.target, got, tc.want)
			}
		})
	}
}

func near(a, b float64) bool {
	return math.Abs(a-b) < 1e-9
}
