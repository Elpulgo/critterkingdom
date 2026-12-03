package minigame_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/minigame"
)

func TestLayoutSnackTime_IconsAreBigTouchTargetsOnScreenApartAndLeftToRight(t *testing.T) {
	cases := []struct {
		name       string
		cssW, cssH float64
		unit       float64
	}{
		{"small phone held upright at unit 1", 320, 568, 1},
		{"small phone held sideways at unit 1", 568, 320, 1},
		{"large screen at unit 2", 1280, 720, 2},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			screenW, screenH := tc.cssW*tc.unit, tc.cssH*tc.unit
			least := 64 * tc.unit
			onScreen := geom.Rect{Max: geom.Vec{X: screenW, Y: screenH}}

			l := minigame.LayoutSnackTime(screenW, screenH, tc.unit)

			if !inside(l.Panel, onScreen) {
				t.Errorf("panel %v is off the %.0fx%.0f screen", l.Panel, screenW, screenH)
			}
			for i, r := range l.Icons {
				if w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y; w < least || h < least {
					t.Errorf("icon %d is %.0fx%.0f screen px, want at least %.0f each way", i, w, h, least)
				}
				if !inside(r, l.Panel) {
					t.Errorf("icon %d at %v is outside the panel %v", i, r, l.Panel)
				}
			}
			for i := 1; i < len(l.Icons); i++ {
				if left, right := l.Icons[i-1], l.Icons[i]; left.Max.X >= right.Min.X {
					t.Errorf("icon %d %v does not lie apart and left of icon %d %v", i-1, left, i, right)
				}
			}
		})
	}
}

func TestLayoutBounce_FlowersAreBigTouchTargetsOnScreenApartAndLeftToRight(t *testing.T) {
	cases := []struct {
		name       string
		cssW, cssH float64
		unit       float64
	}{
		{"small phone held upright at unit 1", 320, 568, 1},
		{"small phone held sideways at unit 1", 568, 320, 1},
		{"large screen at unit 2", 1280, 720, 2},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			screenW, screenH := tc.cssW*tc.unit, tc.cssH*tc.unit
			least := 64 * tc.unit
			onScreen := geom.Rect{Max: geom.Vec{X: screenW, Y: screenH}}

			l := minigame.LayoutBounce(screenW, screenH, tc.unit)

			if !inside(l.Panel, onScreen) {
				t.Errorf("panel %v is off the %.0fx%.0f screen", l.Panel, screenW, screenH)
			}
			for i, r := range l.Flowers {
				if w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y; w < least || h < least {
					t.Errorf("flower %d is %.0fx%.0f screen px, want at least %.0f each way", i, w, h, least)
				}
				if !inside(r, l.Panel) {
					t.Errorf("flower %d at %v is outside the panel %v", i, r, l.Panel)
				}
			}
			for i := 1; i < len(l.Flowers); i++ {
				if left, right := l.Flowers[i-1], l.Flowers[i]; left.Max.X >= right.Min.X {
					t.Errorf("flower %d %v does not lie apart and left of flower %d %v", i-1, left, i, right)
				}
			}
		})
	}
}

// inside reports whether r lies within outer, edges included.
func inside(r, outer geom.Rect) bool {
	return r.Min.X >= outer.Min.X && r.Min.Y >= outer.Min.Y && r.Max.X <= outer.Max.X && r.Max.Y <= outer.Max.Y
}
