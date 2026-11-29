package ui

import (
	"math"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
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

func TestAvoidRects_KeepsTheArrowClearOfTheTrackerAndTheBackpackButton(t *testing.T) {
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	// The smallest supported screen at unit 1, with the most rows the
	// tracker can show: a main quest on a counted step and two side quests.
	const w, h, unit = 568, 320, 1
	view := geom.Rect{Max: geom.Vec{X: w, Y: h}}
	rows := []TrackerRow{{Icon: "berry", Counter: "2/5"}, {Icon: "speech"}, {Icon: "hat"}}
	hud := AppendTrackerLayout(nil, geom.Vec{}, unit, NewTrackerFace(font), rows)
	hud = append(hud, LayoutBackpackButton(w, h, unit))
	inset := view.Inset(ArrowMargin)

	tests := []struct {
		name   string
		target geom.Vec
	}{
		// The line from the centre reaches the inset top-left corner, 48,48,
		// inside the first tracker row.
		{"off-screen up and left", geom.Vec{X: -188, Y: -64}},
		// The line from the centre crosses the inset top edge at about x 506,
		// under the backpack button.
		{"off-screen up and right", geom.Vec{X: 900, Y: -150}},
		{"in view near the top-left corner", geom.Vec{X: 30, Y: 30}},
		{"in view near the top-right corner", geom.Vec{X: 550, Y: 30}},
		{"in view under the tracker", geom.Vec{X: 30, Y: 150}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			a := AvoidRects(PlaceArrow(view, tc.target, ArrowMargin), view, tc.target, ArrowMargin, ArrowRadius, hud)
			for _, r := range hud {
				// The distance from the arrow's centre to the rectangle.
				d := a.Pos.Sub(r.Clamp(a.Pos)).Len()
				if d < ArrowRadius-1e-9 {
					t.Errorf("arrow at %v is %.1f from HUD rectangle %v; want at least %d", a.Pos, d, r, ArrowRadius)
				}
			}
			if !inset.Contains(a.Pos) {
				t.Errorf("arrow at %v is outside the inset view %v", a.Pos, inset)
			}
			d := tc.target.Sub(a.Pos)
			if want := math.Atan2(d.Y, d.X); !near(a.Angle, want) {
				t.Errorf("arrow at %v points at %.3f rad; want %.3f, at the target %v", a.Pos, a.Angle, want, tc.target)
			}
		})
	}
}
