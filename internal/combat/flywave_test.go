package combat_test

import (
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// TestFlyWave_IdlesUntilNearThenFliesInALazyWaveAndNeverHurtsBeforeTheTelegraph
// covers the Buzzy Bee's whole trick: it does nothing until the critter is
// near, buzzes for its telegraph with no hazard, then flies at where the
// critter stood in a single lazy side-to-side sway that starts and ends on
// the straight line to it, hurting with its body the whole flight, before
// resting and winding up again.
func TestFlyWave_IdlesUntilNearThenFliesInALazyWaveAndNeverHurtsBeforeTheTelegraph(t *testing.T) {
	clock := &fakeClock{}
	bee := newBehaviour(t, beeDef(), clock) // speed 24, telegraph 0.6 s
	self := geom.Vec{X: 100, Y: 100}

	// Body hurt-box of the 16x16 sprite box standing at p, shrunk by 3.2 on
	// each side.
	body := func(p geom.Vec) geom.Rect {
		return geom.Rect{Min: geom.Vec{X: p.X - 4.8, Y: p.Y - 12.8}, Max: geom.Vec{X: p.X + 4.8, Y: p.Y - 3.2}}
	}

	steps := []struct {
		at        time.Duration
		target    geom.Vec
		wantPhase combat.Phase
		wantMove  geom.Vec
		wantHurt  []geom.Rect
	}{
		// Critter 200 px away: out of the 56 px notice range.
		{0, geom.Vec{X: 300, Y: 100}, combat.Idle, geom.Vec{}, nil},
		// Critter 48 px to the right: the line is picked and the buzz lasts 0.6 s.
		{time.Second, geom.Vec{X: 148, Y: 100}, combat.Telegraph, geom.Vec{}, nil},
		{1500 * time.Millisecond, geom.Vec{X: 148, Y: 100}, combat.Telegraph, geom.Vec{}, nil},
		{1599 * time.Millisecond, geom.Vec{X: 148, Y: 100}, combat.Telegraph, geom.Vec{}, nil},
		// The flight starts at 1.6 s; 48 px at 24 px/s takes 2 s, the same
		// span as the one full sway cycle, until 3.6 s.
		{1600 * time.Millisecond, geom.Vec{X: 148, Y: 100}, combat.Attack, geom.Vec{}, []geom.Rect{body(geom.Vec{X: 100, Y: 100})}},
		// Quarter cycle: 12 px forward, swayed out to +8 px.
		{2100 * time.Millisecond, geom.Vec{X: 148, Y: 100}, combat.Attack, geom.Vec{X: 12, Y: 8}, []geom.Rect{body(geom.Vec{X: 100, Y: 100})}},
		// Half cycle: back to the line, still 12 px further on.
		{2600 * time.Millisecond, geom.Vec{X: 148, Y: 100}, combat.Attack, geom.Vec{X: 12, Y: -8}, []geom.Rect{body(geom.Vec{X: 112, Y: 108})}},
		// Three-quarter cycle: swayed out to -8 px on the other side.
		{3100 * time.Millisecond, geom.Vec{X: 148, Y: 100}, combat.Attack, geom.Vec{X: 12, Y: -8}, []geom.Rect{body(geom.Vec{X: 124, Y: 100})}},
		// A late step ends the flight at exactly 48 px forward, back on the
		// line; this tick still reports a hazard.
		{3600 * time.Millisecond, geom.Vec{X: 148, Y: 100}, combat.Attack, geom.Vec{X: 12, Y: 8}, []geom.Rect{body(geom.Vec{X: 136, Y: 92})}},
		// Resting, motionless and harmless, for FlyWaveRecover (0.8 s), until 4.4 s.
		{3700 * time.Millisecond, geom.Vec{X: 148, Y: 100}, combat.Recover, geom.Vec{}, nil},
		{4399 * time.Millisecond, geom.Vec{X: 148, Y: 100}, combat.Recover, geom.Vec{}, nil},
		// A fresh wind-up begins at once once the critter is still near.
		{4400 * time.Millisecond, geom.Vec{X: 148, Y: 100}, combat.Telegraph, geom.Vec{}, nil},
	}

	for _, s := range steps {
		clock.now = s.at
		a := bee.Step(self, s.target)
		if a.Phase != s.wantPhase {
			t.Fatalf("at %v: phase %v, want %v", s.at, a.Phase, s.wantPhase)
		}
		if !near(a.Move, s.wantMove) {
			t.Errorf("at %v: move %v, want %v", s.at, a.Move, s.wantMove)
		}
		if len(a.Hazards) != len(s.wantHurt) {
			t.Fatalf("at %v: hazards %v, want %v", s.at, a.Hazards, s.wantHurt)
		}
		for i := range a.Hazards {
			if !near(a.Hazards[i].Min, s.wantHurt[i].Min) || !near(a.Hazards[i].Max, s.wantHurt[i].Max) {
				t.Errorf("at %v: hazard %d = %v, want %v", s.at, i, a.Hazards[i], s.wantHurt[i])
			}
		}
		self = self.Add(a.Move)
	}
	if !near(self, geom.Vec{X: 148, Y: 100}) {
		t.Errorf("bee ends at %v, want (148, 100), exactly where the critter stood", self)
	}
}
