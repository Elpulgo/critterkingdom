package world

import (
	"math"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

func TestStickDir_TheStickSweeps120DegreesAcrossTheSwingAndLeftMirrorsRight(t *testing.T) {
	const s, c = 0.8660254037844386, 0.5 // sin 60 and cos 60 degrees
	down, up := geom.Vec{Y: 1}, geom.Vec{Y: -1}
	left, right := geom.Vec{X: -1}, geom.Vec{X: 1}
	tests := []struct {
		name     string
		dir      geom.Vec
		progress float64
		want     geom.Vec
	}{
		{"down starts down and right", down, 0, geom.Vec{X: s, Y: c}},
		{"down is straight down halfway", down, 0.5, geom.Vec{Y: 1}},
		{"down ends down and left", down, 1, geom.Vec{X: -s, Y: c}},
		{"up starts up and left", up, 0, geom.Vec{X: -s, Y: -c}},
		{"up is straight up halfway", up, 0.5, geom.Vec{Y: -1}},
		{"up ends up and right", up, 1, geom.Vec{X: s, Y: -c}},
		{"right starts above", right, 0, geom.Vec{X: c, Y: -s}},
		{"right is straight right halfway", right, 0.5, geom.Vec{X: 1}},
		{"right ends below", right, 1, geom.Vec{X: c, Y: s}},
		{"left starts above, mirroring right", left, 0, geom.Vec{X: -c, Y: -s}},
		{"left is straight left halfway", left, 0.5, geom.Vec{X: -1}},
		{"left ends below, mirroring right", left, 1, geom.Vec{X: -c, Y: s}},
		{"a quarter of the way right is 30 degrees above", right, 0.25, geom.Vec{X: s, Y: -c}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := stickDir(tc.dir, tc.progress)
			if !nearVec(got, tc.want) {
				t.Errorf("stickDir(%v, %v) = %v, want %v", tc.dir, tc.progress, got, tc.want)
			}
		})
	}

	t.Run("an aimed swing up and left mirrors the one up and right", func(t *testing.T) {
		for _, progress := range []float64{0, 0.3, 0.5, 0.8, 1} {
			r := stickDir(geom.Vec{X: 3, Y: -4}, progress)
			l := stickDir(geom.Vec{X: -3, Y: -4}, progress)
			if !nearVec(l, geom.Vec{X: -r.X, Y: r.Y}) {
				t.Errorf("at %v the swing up-left points %v, not the mirror of up-right's %v", progress, l, r)
			}
		}
	})
}

// nearVec reports whether a and b are equal but for float rounding.
func nearVec(a, b geom.Vec) bool {
	return math.Abs(a.X-b.X) < 1e-9 && math.Abs(a.Y-b.Y) < 1e-9
}
