package combat_test

import (
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The Queen stands still at queenAt in these tests unless a test moves her.
var queenAt = geom.Vec{X: 100, Y: 100}

// queenNear is a critter 60 px to the right of the Queen: within the 96 px
// notice range.
var queenNear = geom.Vec{X: 160, Y: 100}

// queenBlobBox is a 14x14 honey-blob box centred on (x, y): the same size as
// the Grub's glow-blob box.
func queenBlobBox(x, y float64) geom.Rect {
	return geom.Rect{Min: geom.Vec{X: x - 7, Y: y - 7}, Max: geom.Vec{X: x + 7, Y: y + 7}}
}

func TestQueen_PhaseScriptLandsOnEachStageAtItsExactTimeAndLoops(t *testing.T) {
	// Noticed at 0 s. Fly wind-up 1 s, until 1.0 s; fly 1.5 s, until 2.5 s;
	// spit wind-up 1 s, until 3.5 s; honey-blob spit of three blobs 0.5 s
	// apart that each fly 3 s, until 7.5 s; rest 3 s, until 10.5 s; then the
	// loop repeats.
	want := map[time.Duration]combat.QueenStage{
		0:         combat.QueenFlyWindUp,
		ms(999):   combat.QueenFlyWindUp,
		ms(1000):  combat.QueenFly,
		ms(2499):  combat.QueenFly,
		ms(2500):  combat.QueenFly, // the step that ends the pass still flies
		ms(2501):  combat.QueenSpitWindUp,
		ms(3499):  combat.QueenSpitWindUp,
		ms(3500):  combat.QueenSpit,
		ms(7499):  combat.QueenSpit,
		ms(7500):  combat.QueenRest,
		ms(10499): combat.QueenRest,
		ms(10500): combat.QueenFlyWindUp,
	}
	clock := &fakeClock{}
	q := combat.NewQueen(clock.read, combat.PresetExplorer)
	for at := time.Duration(0); at <= ms(10500); at += time.Millisecond {
		clock.now = at
		got := q.Step(queenAt, queenNear).Stage
		wantStage, ok := want[at]
		if !ok {
			continue
		}
		if got != wantStage {
			t.Fatalf("at %v: stage %v, want %v", at, got, wantStage)
		}
		if v := q.Vulnerable(); v != (wantStage == combat.QueenRest) {
			t.Errorf("at %v in %v: Vulnerable() = %v", at, got, v)
		}
	}
}

func TestQueen_IdleQueenDoesNothingWhileTheCritterIsOutOfNoticeRange(t *testing.T) {
	clock := &fakeClock{}
	q := combat.NewQueen(clock.read, combat.PresetExplorer)
	// 97 px to the right of the Queen's feet: just outside the 96 px range.
	for clock.now = 0; clock.now <= 10*time.Second; clock.now += 100 * time.Millisecond {
		a := q.Step(queenAt, geom.Vec{X: 197, Y: 100})
		if a.Stage != combat.QueenIdle || !a.Move.IsZero() || len(a.Hazards) != 0 {
			t.Fatalf("at %v: %v moving %v with %d hazards, want QueenIdle doing nothing",
				clock.now, a.Stage, a.Move, len(a.Hazards))
		}
	}
}

func TestQueen_NothingHurtsDuringEitherWindUpOrWhileResting(t *testing.T) {
	clock := &fakeClock{}
	q := combat.NewQueen(clock.read, combat.PresetExplorer)

	safe := map[combat.QueenStage]bool{combat.QueenFlyWindUp: true, combat.QueenSpitWindUp: true, combat.QueenRest: true}
	for ; clock.now <= 21*time.Second; clock.now += time.Millisecond {
		a := q.Step(queenAt, queenNear)
		if safe[a.Stage] && (len(a.Hazards) != 0 || !a.Move.IsZero()) {
			t.Fatalf("at %v in %v: move %v, hazards %v, want neither", clock.now, a.Stage, a.Move, a.Hazards)
		}
	}
}

func TestQueen_FlyEndsAtAWallAndWindsUpASpitBeforeGoingToRest(t *testing.T) {
	clock := &fakeClock{}
	q := combat.NewQueen(clock.read, combat.PresetExplorer)
	self := queenAt

	// Wind-up toward the critter to the right.
	clock.now = 0
	q.Step(self, queenNear)
	clock.now = ms(1000)
	a := q.Step(self, queenNear)
	if a.Stage != combat.QueenFly {
		t.Fatalf("at 1.0s: stage %v, want QueenFly", a.Stage)
	}
	self = self.Add(a.Move)

	// The scene says a wall only let a small move through.
	clock.now = ms(1300)
	a = q.Step(self, queenNear)
	if a.Stage != combat.QueenFly {
		t.Fatalf("at 1.3s: stage %v, want QueenFly", a.Stage)
	}
	blockedMove := geom.Vec{X: 1}
	self = self.Add(blockedMove)
	a = q.Blocked()
	if a.Stage != combat.QueenSpitWindUp {
		t.Fatalf("after Blocked at 1.3s: stage %v, want QueenSpitWindUp", a.Stage)
	}
	if len(a.Hazards) != 0 || !a.Move.IsZero() {
		t.Errorf("Blocked's own Action already moves or hurts: %v %v, want neither until the next Step", a.Move, a.Hazards)
	}

	// The wind-up lasts QueenSpitWindUpTime (1s) from when it began at 1.3s.
	clock.now = ms(2299)
	a = q.Step(self, queenNear)
	if a.Stage != combat.QueenSpitWindUp {
		t.Fatalf("at 2.299s: stage %v, want still QueenSpitWindUp", a.Stage)
	}
	clock.now = ms(2300)
	a = q.Step(self, queenNear)
	if a.Stage != combat.QueenSpit {
		t.Fatalf("at 2.300s: stage %v, want QueenSpit", a.Stage)
	}
}

func TestQueen_WakingHerMidRestStartsAFullFlyWindUpFromThatMoment(t *testing.T) {
	// Noticed at 0: fly wind-up 0-1s, fly 1-2.5s, spit wind-up 2.5-3.5s, spit
	// 3.5-7.5s, rest runs from 7.5s to 10.5s.
	clock := &fakeClock{}
	q := combat.NewQueen(clock.read, combat.PresetExplorer)
	for ; clock.now <= ms(8000); clock.now += ms(100) {
		q.Step(queenAt, queenNear)
	}
	clock.now = ms(8000)
	if !q.Vulnerable() {
		t.Fatal("not vulnerable at 8.0s, want resting")
	}
	q.Wake()
	if q.Vulnerable() {
		t.Error("still vulnerable after Wake, want the rest over")
	}
	for _, s := range []struct {
		at   time.Duration
		want combat.QueenStage
	}{
		{ms(8000), combat.QueenFlyWindUp},
		{ms(8999), combat.QueenFlyWindUp},
		{ms(9000), combat.QueenFly},
	} {
		clock.now = s.at
		if got := q.Step(queenAt, queenNear).Stage; got != s.want {
			t.Fatalf("at %v: stage %v, want %v", s.at, got, s.want)
		}
	}
}

func TestQueen_OnLittleExplorerSheFliesAndSpitsSlowerButKeepsEveryStageTime(t *testing.T) {
	tests := []struct {
		name     string
		preset   combat.Preset
		wantFlew float64 // px flown in the 1.5s pass
	}{
		{"explorer", combat.PresetExplorer, 105},
		{"little explorer", combat.PresetLittleExplorer, 67.5},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clock := &fakeClock{}
			q := combat.NewQueen(clock.read, tt.preset)
			flew := 0.0
			for _, s := range []struct {
				at   time.Duration
				want combat.QueenStage
			}{
				{0, combat.QueenFlyWindUp},
				{ms(999), combat.QueenFlyWindUp},
				{ms(1000), combat.QueenFly},
				// 1.5s after the fly started (1.0s), a whole number of sway
				// cycles (QueenFlyWavePeriod is 0.5s) have passed, so the
				// sway is back to zero and the move sampled here is exactly
				// the straight-line distance flown.
				{ms(2500), combat.QueenFly},
				{ms(2501), combat.QueenSpitWindUp},
				{ms(3500), combat.QueenSpit},
				{ms(7499), combat.QueenSpit},
				{ms(7500), combat.QueenRest},
				{ms(10499), combat.QueenRest},
				{ms(10500), combat.QueenFlyWindUp},
			} {
				clock.now = s.at
				a := q.Step(queenAt, queenNear) // the Queen is held in place
				if a.Stage != s.want {
					t.Fatalf("at %v: stage %v, want %v", s.at, a.Stage, s.want)
				}
				flew += a.Move.Len()
			}
			if !near(geom.Vec{X: flew}, geom.Vec{X: tt.wantFlew}) {
				t.Errorf("flew %v px, want %v", flew, tt.wantFlew)
			}
		})
	}
}

func TestQueen_HoneyBlobsFlyTowardWhereTheCritterStoodAtLaunchAndVanishAtTheirRange(t *testing.T) {
	// Spit wind-up ends and the first blob leaves at 3.5s; the others at 4.0
	// and 4.5s. The critter stands right, then below, then left of the
	// Queen's centre (100, 76) as each blob leaves.
	critter := func(at time.Duration) geom.Vec {
		switch {
		case at < ms(4000):
			return geom.Vec{X: 160, Y: 76}
		case at < ms(4500):
			return geom.Vec{X: 100, Y: 136}
		}
		return geom.Vec{X: 40, Y: 76}
	}
	// Blobs fly 45 px/s for 3s (135 px): the same speed as the Grub's.
	// The spit ends with the last blob at 7.5s.
	want := map[time.Duration][]geom.Rect{
		ms(5500): {queenBlobBox(190, 76), queenBlobBox(100, 143.5), queenBlobBox(55, 76)},
		ms(7400): {queenBlobBox(-30.5, 76)},
		ms(7500): nil,
	}
	for at := time.Duration(0); at <= ms(7500); at += 10 * time.Millisecond {
		clock := &fakeClock{}
		q := combat.NewQueen(clock.read, combat.PresetExplorer)
		var last combat.QueenAction
		for t2 := time.Duration(0); t2 <= at; t2 += 10 * time.Millisecond {
			clock.now = t2
			last = q.Step(queenAt, critter(t2))
		}
		hurt, ok := want[at]
		if !ok {
			continue
		}
		wantStage := combat.QueenSpit
		if at == ms(7500) {
			wantStage = combat.QueenRest
		}
		if last.Stage != wantStage || !sameRects(last.Hazards, hurt) {
			t.Errorf("at %v: %v with hazards %v, want %v with %v", at, last.Stage, last.Hazards, wantStage, hurt)
		}
	}
}
