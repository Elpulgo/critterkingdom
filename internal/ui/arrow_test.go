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
		{"inside at the top-left corner stays on the screen", geom.Vec{X: 100, Y: 50}, Arrow{Pos: geom.Vec{X: 140, Y: 90}, Angle: math.Pi / 2, Over: true}},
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
