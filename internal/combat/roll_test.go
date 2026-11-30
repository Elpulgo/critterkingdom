package combat_test

import (
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

func pineconeDef() combat.EnemyDef {
	return combat.EnemyDef{
		ID:               "rolling_pinecone",
		Behaviour:        combat.BehaviourRoll,
		HP:               2,
		Damage:           1,
		Speed:            40,
		TelegraphSeconds: 0.6,
	}
}

// vulnerableBehaviour is implemented by the roll behaviour; asVulnerable
// fails the test if the behaviour under test does not implement it.
func asVulnerable(t *testing.T, b combat.Behaviour) interface{ Vulnerable() bool } {
	t.Helper()
	v, ok := b.(interface{ Vulnerable() bool })
	if !ok {
		t.Fatal("roll behaviour does not implement Vulnerable")
	}
	return v
}

func TestRoll_WindsUpRollsItsFullDistanceThenStopsDizzyAndOnlyThenIsVulnerable(t *testing.T) {
	clock := &fakeClock{}
	pinecone := newBehaviour(t, pineconeDef(), clock) // speed 40, telegraph 0.6 s
	v := asVulnerable(t, pinecone)
	self := geom.Vec{X: 100, Y: 100}

	// Body hurt-box of the 16x16 sprite box standing at (x, 100), shrunk by
	// 3.2 on each side.
	body := func(x float64) geom.Rect {
		return geom.Rect{Min: geom.Vec{X: x - 4.8, Y: 87.2}, Max: geom.Vec{X: x + 4.8, Y: 96.8}}
	}

	steps := []struct {
		at             time.Duration
		target         geom.Vec
		wantPhase      combat.Phase
		wantMove       geom.Vec
		wantHurt       []geom.Rect
		wantVulnerable bool
	}{
		// Critter 200 px away: out of the 64 px notice range.
		{0, geom.Vec{X: 300, Y: 100}, combat.Idle, geom.Vec{}, nil, false},
		// Critter 40 px to the right: the line is picked and the wind-up lasts 0.6 s.
		{time.Second, geom.Vec{X: 140, Y: 100}, combat.Telegraph, geom.Vec{}, nil, false},
		{1500 * time.Millisecond, geom.Vec{X: 140, Y: 100}, combat.Telegraph, geom.Vec{}, nil, false},
		// The roll starts at 1.6 s; 64 px at 40 px/s takes 1.6 s, until 3.2 s.
		{1600 * time.Millisecond, geom.Vec{X: 140, Y: 100}, combat.Attack, geom.Vec{}, []geom.Rect{body(100)}, false},
		{1900 * time.Millisecond, geom.Vec{X: 140, Y: 100}, combat.Attack, geom.Vec{X: 12}, []geom.Rect{body(100)}, false},
		// A late step ends the roll at exactly 64 px; this tick still reports
		// the body as a hazard, so it is not yet vulnerable.
		{3200 * time.Millisecond, geom.Vec{X: 140, Y: 100}, combat.Attack, geom.Vec{X: 52}, []geom.Rect{body(112)}, false},
		// Dizzy, vulnerable and motionless for RollDizzyTime (1.2 s), until 4.4 s.
		{3300 * time.Millisecond, geom.Vec{X: 140, Y: 100}, combat.Recover, geom.Vec{}, nil, true},
		{4399 * time.Millisecond, geom.Vec{X: 140, Y: 100}, combat.Recover, geom.Vec{}, nil, true},
		// Back to idle, no longer vulnerable, once the critter has walked away.
		{4400 * time.Millisecond, geom.Vec{X: 400, Y: 100}, combat.Idle, geom.Vec{}, nil, false},
	}

	for _, s := range steps {
		clock.now = s.at
		a := pinecone.Step(self, s.target)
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
		if got := v.Vulnerable(); got != s.wantVulnerable {
			t.Errorf("at %v: Vulnerable() = %v, want %v", s.at, got, s.wantVulnerable)
		}
		self = self.Add(a.Move)
	}
	if !near(self, geom.Vec{X: 164, Y: 100}) {
		t.Errorf("roller ends at %v, want (164, 100) after one 64 px roll", self)
	}
}

func TestRoll_AWallCutsTheRollShortAndLeavesItDizzyAtOnce(t *testing.T) {
	clock := &fakeClock{}
	pinecone := newBehaviour(t, pineconeDef(), clock)
	v := asVulnerable(t, pinecone)
	self := geom.Vec{X: 100, Y: 100}
	target := geom.Vec{X: 140, Y: 100} // 40 px right: noticed at once

	clock.now = 0
	pinecone.Step(self, target) // notices, starts the 0.6 s wind-up

	clock.now = 600 * time.Millisecond
	a := pinecone.Step(self, target) // roll starts
	if a.Phase != combat.Attack {
		t.Fatalf("at %v: phase %v, want Attack", clock.now, a.Phase)
	}

	clock.now = 900 * time.Millisecond
	a = pinecone.Step(self, target) // 12 px wanted; a wall lets only 5 through
	wanted, made := a.Move, geom.Vec{X: 5}
	if wanted.X <= made.X {
		t.Fatalf("wanted move %v is not longer than the made move %v", wanted, made)
	}
	self = self.Add(made)

	blockable, ok := pinecone.(combat.Blockable)
	if !ok {
		t.Fatal("roll behaviour does not implement Blockable")
	}
	a = blockable.Blocked()
	if a.Phase != combat.Recover || len(a.Hazards) != 0 {
		t.Fatalf("Blocked() = phase %v hazards %v, want Recover with none", a.Phase, a.Hazards)
	}
	if !v.Vulnerable() {
		t.Fatal("the roller is not vulnerable right after a wall stopped it dizzy")
	}

	// Still dizzy just before RollDizzyTime (1.2 s) has passed since the stop.
	clock.now = 900*time.Millisecond + 1199*time.Millisecond
	a = pinecone.Step(self, target)
	if a.Phase != combat.Recover || !v.Vulnerable() {
		t.Fatalf("at %v: phase %v vulnerable %v, want still Recover and vulnerable", clock.now, a.Phase, v.Vulnerable())
	}

	// A fresh wind-up begins once RollDizzyTime has passed.
	clock.now = 900*time.Millisecond + 1200*time.Millisecond
	a = pinecone.Step(self, target)
	if a.Phase != combat.Telegraph || v.Vulnerable() {
		t.Fatalf("at %v: phase %v vulnerable %v, want a fresh Telegraph and not vulnerable", clock.now, a.Phase, v.Vulnerable())
	}
}
