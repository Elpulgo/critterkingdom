package combat_test

import (
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The Crab stands still at crabAt in these tests unless a test moves it.
var crabAt = geom.Vec{X: 100, Y: 100}

// crabNear is a critter 60 px to the right of the Crab: within the 96 px
// notice range.
var crabNear = geom.Vec{X: 160, Y: 100}

// crabBubbleBox is a 14x14 bubble box centred on (x, y).
func crabBubbleBox(x, y float64) geom.Rect {
	return geom.Rect{Min: geom.Vec{X: x - 7, Y: y - 7}, Max: geom.Vec{X: x + 7, Y: y + 7}}
}

func TestCrab_PhaseScriptLandsOnEachStageAtItsExactTimeAndLoops(t *testing.T) {
	// Noticed at 0 s. Scuttle wind-up 1 s, until 1.0 s; scuttle 1.5 s, until
	// 2.5 s; bubble wind-up 1 s, until 3.5 s; bubble spit of three bubbles
	// 0.5 s apart that each fly 3 s, until 7.5 s; tired 3 s, until 10.5 s;
	// then the loop repeats.
	want := map[time.Duration]combat.CrabStage{
		0:         combat.CrabScuttleWindUp,
		ms(999):   combat.CrabScuttleWindUp,
		ms(1000):  combat.CrabScuttle,
		ms(2499):  combat.CrabScuttle,
		ms(2500):  combat.CrabScuttle, // the step that ends the scuttle still scuttles
		ms(2501):  combat.CrabBubbleWindUp,
		ms(3499):  combat.CrabBubbleWindUp,
		ms(3500):  combat.CrabBubbleSpit,
		ms(7499):  combat.CrabBubbleSpit,
		ms(7500):  combat.CrabTired,
		ms(10499): combat.CrabTired,
		ms(10500): combat.CrabScuttleWindUp,
	}
	clock := &fakeClock{}
	c := combat.NewCrab(clock.read, combat.PresetExplorer)
	for at := time.Duration(0); at <= ms(10500); at += time.Millisecond {
		clock.now = at
		got := c.Step(crabAt, crabNear).Stage
		wantStage, ok := want[at]
		if !ok {
			continue
		}
		if got != wantStage {
			t.Fatalf("at %v: stage %v, want %v", at, got, wantStage)
		}
		if v := c.Vulnerable(); v != (wantStage == combat.CrabTired) {
			t.Errorf("at %v in %v: Vulnerable() = %v", at, got, v)
		}
	}
}

func TestCrab_IdleCrabDoesNothingWhileTheCritterIsOutOfNoticeRange(t *testing.T) {
	clock := &fakeClock{}
	c := combat.NewCrab(clock.read, combat.PresetExplorer)
	// 97 px to the right of the Crab's feet: just outside the 96 px range.
	for clock.now = 0; clock.now <= 10*time.Second; clock.now += 100 * time.Millisecond {
		a := c.Step(crabAt, geom.Vec{X: 197, Y: 100})
		if a.Stage != combat.CrabIdle || !a.Move.IsZero() || len(a.Hazards) != 0 {
			t.Fatalf("at %v: %v moving %v with %d hazards, want CrabIdle doing nothing",
				clock.now, a.Stage, a.Move, len(a.Hazards))
		}
	}
}

func TestCrab_NothingHurtsDuringEitherWindUpOrWhileTired(t *testing.T) {
	clock := &fakeClock{}
	c := combat.NewCrab(clock.read, combat.PresetExplorer)

	safe := map[combat.CrabStage]bool{combat.CrabScuttleWindUp: true, combat.CrabBubbleWindUp: true, combat.CrabTired: true}
	for ; clock.now <= 21*time.Second; clock.now += time.Millisecond {
		a := c.Step(crabAt, crabNear)
		if safe[a.Stage] && (len(a.Hazards) != 0 || !a.Move.IsZero()) {
			t.Fatalf("at %v in %v: move %v, hazards %v, want neither", clock.now, a.Stage, a.Move, a.Hazards)
		}
	}
}

func TestCrab_ScuttleEndsAtAWallAndWindsUpABubbleSpitBeforeGoingTired(t *testing.T) {
	clock := &fakeClock{}
	c := combat.NewCrab(clock.read, combat.PresetExplorer)
	self := crabAt

	// Wind-up toward the critter to the right.
	clock.now = 0
	c.Step(self, crabNear)
	clock.now = ms(1000)
	a := c.Step(self, crabNear)
	if a.Stage != combat.CrabScuttle {
		t.Fatalf("at 1.0s: stage %v, want CrabScuttle", a.Stage)
	}
	self = self.Add(a.Move)

	// At 1.3s the scuttle has covered 24px (80px/s for 0.3s); the scene
	// says a wall only let 10px of that through.
	clock.now = ms(1300)
	a = c.Step(self, crabNear)
	if a.Stage != combat.CrabScuttle {
		t.Fatalf("at 1.3s: stage %v, want CrabScuttle", a.Stage)
	}
	blockedMove := geom.Vec{X: 10}
	self = self.Add(blockedMove)
	a = c.Blocked()
	if a.Stage != combat.CrabBubbleWindUp {
		t.Fatalf("after Blocked at 1.3s: stage %v, want CrabBubbleWindUp", a.Stage)
	}
	if len(a.Hazards) != 0 || !a.Move.IsZero() {
		t.Errorf("Blocked's own Action already moves or hurts: %v %v, want neither until the next Step", a.Move, a.Hazards)
	}

	// The wind-up lasts CrabBubbleWindUpTime (1s) from when it began at 1.3s.
	clock.now = ms(2299)
	a = c.Step(self, crabNear)
	if a.Stage != combat.CrabBubbleWindUp {
		t.Fatalf("at 2.299s: stage %v, want still CrabBubbleWindUp", a.Stage)
	}
	clock.now = ms(2300)
	a = c.Step(self, crabNear)
	if a.Stage != combat.CrabBubbleSpit {
		t.Fatalf("at 2.300s: stage %v, want CrabBubbleSpit", a.Stage)
	}
}

// TestCrab_ScuttleDirectionLocksToTheHorizontalAxisWhateverTheCritterSVerticalOffset
// is the Crab's own wall rule (see combat.CrabScript): a scuttle only ever
// moves along X, toward the critter's side, never toward or away from a
// critter standing above or below. A critter directly above, below, or
// exactly level all scuttle the same way, and the move's Y is always
// exactly zero.
func TestCrab_ScuttleDirectionLocksToTheHorizontalAxisWhateverTheCritterSVerticalOffset(t *testing.T) {
	tests := []struct {
		name    string
		target  geom.Vec
		wantDir float64 // the sign of the scuttle's X
	}{
		{"critter to the right", geom.Vec{X: 160, Y: 100}, 1},
		{"critter to the left", geom.Vec{X: 40, Y: 100}, -1},
		{"critter above and to the right", geom.Vec{X: 140, Y: 60}, 1},
		{"critter below and to the left", geom.Vec{X: 60, Y: 160}, -1},
		{"critter directly above, exactly level in X", geom.Vec{X: 100, Y: 20}, 1}, // a tie goes right
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clock := &fakeClock{}
			c := combat.NewCrab(clock.read, combat.PresetExplorer)
			clock.now = 0
			c.Step(crabAt, tt.target)
			// A moment into the scuttle, so the covered distance (and so the
			// move) is a clean non-zero value rather than the exact instant
			// the scuttle starts, where it can be a signed zero.
			clock.now = ms(1100)
			a := c.Step(crabAt, tt.target)
			if a.Stage != combat.CrabScuttle {
				t.Fatalf("stage %v, want CrabScuttle", a.Stage)
			}
			if a.Move.Y != 0 {
				t.Errorf("Move = %v, want Y exactly 0: a scuttle never moves up or down", a.Move)
			}
			if got := sign(a.Move.X); got != tt.wantDir {
				t.Errorf("Move.X sign = %v, want %v", got, tt.wantDir)
			}
		})
	}
}

func sign(x float64) float64 {
	if x < 0 {
		return -1
	}
	return 1
}

func TestCrab_WakingItMidTiredStartsAFullScuttleWindUpFromThatMoment(t *testing.T) {
	// Noticed at 0: the scuttle wind-up 0-1s, scuttle 1-2.5s, bubble wind-up
	// 2.5-3.5s, bubble spit 3.5-7.5s, tired runs from 7.5s to 10.5s.
	clock := &fakeClock{}
	c := combat.NewCrab(clock.read, combat.PresetExplorer)
	for ; clock.now <= ms(8000); clock.now += ms(100) {
		c.Step(crabAt, crabNear)
	}
	clock.now = ms(8000)
	if !c.Vulnerable() {
		t.Fatal("not vulnerable at 8.0s, want tired")
	}
	c.Wake()
	if c.Vulnerable() {
		t.Error("still vulnerable after Wake, want the tired spell over")
	}
	for _, s := range []struct {
		at   time.Duration
		want combat.CrabStage
	}{
		{ms(8000), combat.CrabScuttleWindUp},
		{ms(8999), combat.CrabScuttleWindUp},
		{ms(9000), combat.CrabScuttle},
	} {
		clock.now = s.at
		if got := c.Step(crabAt, crabNear).Stage; got != s.want {
			t.Fatalf("at %v: stage %v, want %v", s.at, got, s.want)
		}
	}
}

func TestCrab_OnLittleExplorerItScuttlesAndSpitsSlowerButKeepsEveryStageTime(t *testing.T) {
	tests := []struct {
		name         string
		preset       combat.Preset
		wantScuttled float64 // px scuttled in the 1.5s scuttle
	}{
		{"explorer", combat.PresetExplorer, 120},
		{"little explorer", combat.PresetLittleExplorer, 75},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clock := &fakeClock{}
			c := combat.NewCrab(clock.read, tt.preset)
			scuttled := 0.0
			for _, s := range []struct {
				at   time.Duration
				want combat.CrabStage
			}{
				{0, combat.CrabScuttleWindUp},
				{ms(999), combat.CrabScuttleWindUp},
				{ms(1000), combat.CrabScuttle},
				{ms(2500), combat.CrabScuttle},
				{ms(2501), combat.CrabBubbleWindUp},
				{ms(3500), combat.CrabBubbleSpit},
				{ms(7499), combat.CrabBubbleSpit},
				{ms(7500), combat.CrabTired},
				{ms(10499), combat.CrabTired},
				{ms(10500), combat.CrabScuttleWindUp},
			} {
				clock.now = s.at
				a := c.Step(crabAt, crabNear) // the Crab is held in place
				if a.Stage != s.want {
					t.Fatalf("at %v: stage %v, want %v", s.at, a.Stage, s.want)
				}
				scuttled += a.Move.Len()
			}
			if !near(geom.Vec{X: scuttled}, geom.Vec{X: tt.wantScuttled}) {
				t.Errorf("scuttled %v px, want %v", scuttled, tt.wantScuttled)
			}
		})
	}
}

func TestCrab_BubblesFlyTowardWhereTheCritterStoodAtLaunchAndVanishAtTheirRange(t *testing.T) {
	// Bubble wind-up ends and the first bubble leaves at 3.5s; the others at
	// 4.0 and 4.5s. The critter stands right, then below, then left of the
	// Crab's centre (100, 76) as each bubble leaves.
	critter := func(at time.Duration) geom.Vec {
		switch {
		case at < ms(4000):
			return geom.Vec{X: 160, Y: 76}
		case at < ms(4500):
			return geom.Vec{X: 100, Y: 136}
		}
		return geom.Vec{X: 40, Y: 76}
	}
	// Bubbles fly 45 px/s for 3s (135 px). The spit ends with the last
	// bubble at 7.5s.
	want := map[time.Duration][]geom.Rect{
		ms(5500): {crabBubbleBox(190, 76), crabBubbleBox(100, 143.5), crabBubbleBox(55, 76)},
		ms(7400): {crabBubbleBox(-30.5, 76)},
		ms(7500): nil,
	}
	for at := time.Duration(0); at <= ms(7500); at += 10 * time.Millisecond {
		clock := &fakeClock{}
		c := combat.NewCrab(clock.read, combat.PresetExplorer)
		var last combat.CrabAction
		for t2 := time.Duration(0); t2 <= at; t2 += 10 * time.Millisecond {
			clock.now = t2
			last = c.Step(crabAt, critter(t2))
		}
		hurt, ok := want[at]
		if !ok {
			continue
		}
		wantStage := combat.CrabBubbleSpit
		if at == ms(7500) {
			wantStage = combat.CrabTired
		}
		if last.Stage != wantStage || !sameRects(last.Hazards, hurt) {
			t.Errorf("at %v: %v with hazards %v, want %v with %v", at, last.Stage, last.Hazards, wantStage, hurt)
		}
	}
}
