package world

import (
	"math"
	"testing"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

func TestSwingStickImageTracksSwingEndpoints(t *testing.T) {
	p := &pen{c: engine.Canvas{Scale: 3, OffX: 11, OffY: 17}, camera: geom.Vec{X: 2, Y: 4}}
	img := ebiten.NewImage(128, 128)
	origin := geom.Vec{X: 30, Y: 40}
	for _, dir := range []geom.Vec{{X: 1}, {X: -1}, {Y: 1}, {Y: -1}, {X: 0.6, Y: 0.8}} {
		for _, progress := range []float64{0, 0.5, 1} {
			g := swingStickTransform(p, img, origin, dir, progress)
			v := stickDir(dir, progress)
			for _, end := range []struct{ x, y, distance float64 }{{28, 102, stickFrom}, {98, 26, stickTo}} {
				x, y := g.Apply(end.x, end.y)
				want := origin.Add(v.Scale(end.distance)).Sub(p.camera).Scale(p.c.Scale).Add(geom.Vec{X: p.c.OffX, Y: p.c.OffY})
				if !nearVec(geom.Vec{X: x, Y: y}, want) {
					t.Errorf("direction %v progress %v: got (%v, %v), want %v", dir, progress, x, y, want)
				}
			}
		}
	}
}

func TestTalkBubbleStaysWithinScreen(t *testing.T) {
	for _, head := range []geom.Vec{{X: 0, Y: 0}, {X: 250, Y: 160}, {X: 568, Y: 320}} {
		r := talkBubbleBox(head.X, head.Y, 568, 320, 1)
		if r.Min.X < 8 || r.Min.Y < 8 || r.Max.X > 560 || r.Max.Y > 312 {
			t.Errorf("head %v: bubble outside screen: %v", head, r)
		}
	}
}

func TestBossStarRow_FiveEqualStarsSitSideBySideCentredAtTheTopOfTheView(t *testing.T) {
	// 240 view pixels is the narrowest view the engine shows; 480 the widest.
	// Five 14 px stars 4 px apart make a row 86 px wide.
	cases := []struct {
		name  string
		viewW float64
		left  float64 // where the first star starts: (viewW - 86) / 2
	}{
		{"narrowest view", 240, 77},
		{"widest view", 480, 197},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			row := bossStarRow(tc.viewW, 5)
			if len(row) != 5 {
				t.Fatalf("bossStarRow(%v, 5) has %d stars; want 5", tc.viewW, len(row))
			}
			if row[0].Min.X != tc.left || row[4].Max.X != tc.viewW-tc.left {
				t.Errorf("row spans X %v..%v; want %v..%v, centred in a view %v wide",
					row[0].Min.X, row[4].Max.X, tc.left, tc.viewW-tc.left, tc.viewW)
			}
			for i, r := range row {
				if size := r.Max.Sub(r.Min); size.X != 14 || size.Y != 14 {
					t.Errorf("star %d is %vx%v; want 14x14", i, size.X, size.Y)
				}
				if r.Min.Y != 4 {
					t.Errorf("star %d top = %v; want 4, at the top of the view", i, r.Min.Y)
				}
				if r.Min.X < 0 || r.Max.X > tc.viewW {
					t.Errorf("star %d spans X %v..%v; want it inside the view 0..%v", i, r.Min.X, r.Max.X, tc.viewW)
				}
				if i > 0 && r.Min.X < row[i-1].Max.X {
					t.Errorf("star %d starts at X %v, over star %d ending at %v", i, r.Min.X, i-1, row[i-1].Max.X)
				}
			}
		})
	}
}

func TestPetalRow_OneEqualBoxPerMaximumPetalLeftToRightFromTheTopLeft(t *testing.T) {
	// 12 px petals 2 px apart, 4 px from the top and left edges of the view.
	for _, tc := range []struct {
		name      string
		maxPetals int
		right     float64 // where the last petal ends: 4 + max*12 + (max-1)*2
	}{
		{"starting maximum", 3, 44},
		{"largest maximum", 5, 72},
	} {
		t.Run(tc.name, func(t *testing.T) {
			row := petalRow(tc.maxPetals)
			if len(row) != tc.maxPetals {
				t.Fatalf("petalRow(%d) has %d petals; want %d", tc.maxPetals, len(row), tc.maxPetals)
			}
			if row[0].Min.X != 4 || row[len(row)-1].Max.X != tc.right {
				t.Errorf("row spans X %v..%v; want 4..%v", row[0].Min.X, row[len(row)-1].Max.X, tc.right)
			}
			for i, r := range row {
				if size := r.Max.Sub(r.Min); size.X != 12 || size.Y != 12 {
					t.Errorf("petal %d is %vx%v; want 12x12", i, size.X, size.Y)
				}
				if r.Min.Y != 4 {
					t.Errorf("petal %d top = %v; want 4, at the top of the view", i, r.Min.Y)
				}
				if r.Min.X < 0 || r.Max.X > 320 {
					t.Errorf("petal %d spans X %v..%v; want it inside a view 0..320", i, r.Min.X, r.Max.X)
				}
				if i > 0 && r.Min.X < row[i-1].Max.X {
					t.Errorf("petal %d starts at X %v, over petal %d ending at %v", i, r.Min.X, i-1, row[i-1].Max.X)
				}
			}
			// Both rows sit at the top of the view: the petals must end
			// before the boss's stars start, even in the narrowest view.
			if stars := bossStarRow(240, 5); row[len(row)-1].Max.X >= stars[0].Min.X {
				t.Errorf("petal row ends at X %v, over the boss stars starting at %v in a 240 view", row[len(row)-1].Max.X, stars[0].Min.X)
			}
		})
	}
}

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
