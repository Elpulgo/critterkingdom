package world

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The pass map is 12x4 tiles, 192x64 world pixels. A wall runs down column 5
// (x 80-96) with a one-tile gap at row 2 (y 32-48), and a light gate fills
// the gap. The critter starts west of the wall at (56,44), so walking east
// takes it through the gap; its 12x10 feet box is wholly west of the gate
// while its right edge is at most x 80 and wholly east of it from a left edge
// of x 96.
const (
	passObjects = `
		{"id": 1, "name": "start", "type": "player_spawn", "x": 448, "y": 352, "point": true},
		{"id": 2, "type": "gate", "x": 640, "y": 256, "width": 128, "height": 128,
			"properties": [{"name": "needs", "type": "string", "value": "light"}]}`
	passWalls = `
		{"id": 20, "x": 640, "y": 0, "width": 128, "height": 256},
		{"id": 21, "x": 640, "y": 384, "width": 128, "height": 128}`
	passWestOfGate = 80
	passEastOfGate = 96
)

// newPassScene starts a scene with opts on the pass map.
func newPassScene(t *testing.T, opts ...Option) *Scene {
	t.Helper()
	load := mapsLoader(map[string][]byte{"pass": roomMap(12, 4, "pass", passObjects, passWalls)})
	s, err := NewScene(nil, load, "pass", opts...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s
}

// lightGateOn returns a WithGates answer that opens the pass map's light gate
// while *open is true, and keeps every other gate, or a gate asked about
// under another map's name, closed.
func lightGateOn(open *bool) Option {
	return WithGates(func(mapName string, g Gate) bool {
		return *open && mapName == "pass" && g.Needs == GateNeedsLight && g.ObjectID == 2
	})
}

// walkPassUntil walks the critter dir, tick by tick, until done holds for its
// feet box, failing after 200 ticks.
func walkPassUntil(t *testing.T, s *Scene, dir geom.Vec, done func(box geom.Rect) bool) {
	t.Helper()
	for range 200 {
		if err := s.Update(walkFrame(dir)); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if done(s.player.Box()) {
			return
		}
	}
	t.Fatalf("critter feet box %v after 200 ticks walking %v; want it past where it was headed", s.player.Box(), dir)
}

// checkHeldBack walks the critter dir for 120 ticks, long enough to cross the
// whole map, and fails if past ever holds for its feet box.
func checkHeldBack(t *testing.T, s *Scene, dir geom.Vec, past func(box geom.Rect) bool) {
	t.Helper()
	for range 120 {
		if err := s.Update(walkFrame(dir)); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if past(s.player.Box()) {
			t.Fatalf("critter feet box %v walking %v; want a closed gate to hold it back", s.player.Box(), dir)
		}
	}
}

// intoGateFromWest reports whether a feet box has stepped from the west into
// the gate's cell.
func intoGateFromWest(box geom.Rect) bool { return box.Max.X > passWestOfGate }

// eastOfGate reports whether a feet box is wholly east of the gate.
func eastOfGate(box geom.Rect) bool { return box.Min.X >= passEastOfGate }

// intoGateFromEast reports whether a feet box has stepped from the east into
// the gate's cell.
func intoGateFromEast(box geom.Rect) bool { return box.Min.X < passEastOfGate }

func TestScene_TheCritterCannotWalkThroughAClosedGate(t *testing.T) {
	closed := false
	tests := []struct {
		name string
		opts []Option
	}{
		{name: "without WithGates", opts: nil},
		{name: "with the game answering closed", opts: []Option{lightGateOn(&closed)}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := newPassScene(t, tt.opts...)
			checkHeldBack(t, s, geom.Vec{X: 1}, intoGateFromWest)
		})
	}
}

func TestScene_AGateTheGameOpensLetsTheCritterThrough(t *testing.T) {
	open := false
	s := newPassScene(t, lightGateOn(&open))
	checkHeldBack(t, s, geom.Vec{X: 1}, intoGateFromWest)

	open = true
	walkPassUntil(t, s, geom.Vec{X: 1}, eastOfGate)
}

func TestScene_AGateNeverClosesOnTheCritterStandingInIt(t *testing.T) {
	open := true
	s := newPassScene(t, lightGateOn(&open))
	walkPassUntil(t, s, geom.Vec{X: 1}, intoGateFromWest)

	// The companion is swapped while the critter stands in the gap: the gate
	// waits, open, so the critter walks on through rather than being stuck.
	open = false
	update(t, s, standFrame, 10)
	walkPassUntil(t, s, geom.Vec{X: 1}, eastOfGate)

	// Out of the gate, the critter cannot come back through it.
	checkHeldBack(t, s, geom.Vec{X: -1}, intoGateFromEast)
}
