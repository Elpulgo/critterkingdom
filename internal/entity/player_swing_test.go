package entity

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// swingTicks is how many 1/60 s ticks a 0.25 s swing lasts.
const swingTicks = 15

func TestPlayer_ASwingLastsExactlySwingTimeAndCannotBeRestartedWhileUnderWay(t *testing.T) {
	p := NewPlayer(geom.Vec{X: 50, Y: 50})
	if !p.Swing(geom.Vec{X: 1}) {
		t.Fatal("first swing: got false, want true")
	}

	for i := range swingTicks - 1 {
		p.Update(tick, geom.Vec{}, field)
		if !p.Swinging() {
			t.Fatalf("after %d ticks: not swinging; want the swing under way until tick %d", i+1, swingTicks)
		}
	}
	if p.Swing(geom.Vec{Y: -1}) {
		t.Error("swing during a swing: got true, want false")
	}
	if p.Facing != FacingRight || p.SwingDir() != (geom.Vec{X: 1}) {
		t.Errorf("after a rejected swing up: facing %v along %v; want right along 1,0", p.Facing, p.SwingDir())
	}

	p.Update(tick, geom.Vec{}, field)
	if p.Swinging() {
		t.Fatalf("after %d ticks (%.2f s): still swinging; want the swing over", swingTicks, SwingTime)
	}
	if !p.Swing(geom.Vec{Y: -1}) {
		t.Error("swing after the last one ended: got false, want true")
	}
}

func TestPlayer_TheCritterStandsStillDuringASwingAndWalksOnAfterwards(t *testing.T) {
	cases := []struct {
		name  string
		input geom.Vec // stick input held during the swing
	}{
		{name: "walk route only", input: geom.Vec{}},
		{name: "stick pushed during the swing", input: geom.Vec{X: -1}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			p := NewPlayer(geom.Vec{X: 10, Y: 50})
			p.WalkTo(geom.Vec{X: 90, Y: 50})
			p.Swing(geom.Vec{X: 1})

			for i := range swingTicks {
				p.Update(tick, tc.input, field)
				if p.Pos != (geom.Vec{X: 10, Y: 50}) || p.Moved() {
					t.Fatalf("swing tick %d: at %v, moved %v; want standing still on 10,50", i+1, p.Pos, p.Moved())
				}
			}
			if target, walking := p.Target(); !walking || target != (geom.Vec{X: 90, Y: 50}) {
				t.Fatalf("after the swing: target %v, walking %v; want still walking to 90,50", target, walking)
			}

			p.Update(tick, geom.Vec{}, field)
			if !near(p.Pos, geom.Vec{X: 11.2, Y: 50}) || !p.Moved() {
				t.Errorf("first tick after the swing: at %v, moved %v; want walked on to 11.2,50", p.Pos, p.Moved())
			}
		})
	}
}

func TestPlayer_ASwingFacesItsDirectionAndReachesTheStickBox(t *testing.T) {
	// The critter's feet are at 50,50, so every swing starts at 50,42. The box
	// is centred half the 14 px stick along the swing and is 7+4 px each way.
	cases := []struct {
		name       string
		facing     Facing
		dir        geom.Vec
		wantFacing Facing
		wantDir    geom.Vec
		wantBox    geom.Rect
	}{
		{
			name: "down", facing: FacingUp, dir: geom.Vec{Y: 1},
			wantFacing: FacingDown, wantDir: geom.Vec{Y: 1},
			wantBox: geom.Rect{Min: geom.Vec{X: 39, Y: 38}, Max: geom.Vec{X: 61, Y: 60}},
		},
		{
			name: "up", facing: FacingDown, dir: geom.Vec{Y: -1},
			wantFacing: FacingUp, wantDir: geom.Vec{Y: -1},
			wantBox: geom.Rect{Min: geom.Vec{X: 39, Y: 24}, Max: geom.Vec{X: 61, Y: 46}},
		},
		{
			name: "left", facing: FacingDown, dir: geom.Vec{X: -1},
			wantFacing: FacingLeft, wantDir: geom.Vec{X: -1},
			wantBox: geom.Rect{Min: geom.Vec{X: 32, Y: 31}, Max: geom.Vec{X: 54, Y: 53}},
		},
		{
			name: "right", facing: FacingDown, dir: geom.Vec{X: 1},
			wantFacing: FacingRight, wantDir: geom.Vec{X: 1},
			wantBox: geom.Rect{Min: geom.Vec{X: 46, Y: 31}, Max: geom.Vec{X: 68, Y: 53}},
		},
		{
			name: "aimed up and to the right faces the larger, upward part", facing: FacingRight, dir: geom.Vec{X: 3, Y: -4},
			wantFacing: FacingUp, wantDir: geom.Vec{X: 0.6, Y: -0.8},
			wantBox: geom.Rect{Min: geom.Vec{X: 43.2, Y: 25.4}, Max: geom.Vec{X: 65.2, Y: 47.4}},
		},
		{
			name: "no direction swings along the current facing", facing: FacingLeft, dir: geom.Vec{},
			wantFacing: FacingLeft, wantDir: geom.Vec{X: -1},
			wantBox: geom.Rect{Min: geom.Vec{X: 32, Y: 31}, Max: geom.Vec{X: 54, Y: 53}},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			p := NewPlayer(geom.Vec{X: 50, Y: 50})
			p.Facing = tc.facing

			p.Swing(tc.dir)

			if p.Facing != tc.wantFacing {
				t.Errorf("facing %v, want %v", p.Facing, tc.wantFacing)
			}
			if !near(p.SwingDir(), tc.wantDir) {
				t.Errorf("swing direction %v, want %v", p.SwingDir(), tc.wantDir)
			}
			if box := p.SwingBox(); !near(box.Min, tc.wantBox.Min) || !near(box.Max, tc.wantBox.Max) {
				t.Errorf("swing box %v, want %v", box, tc.wantBox)
			}
		})
	}
}
