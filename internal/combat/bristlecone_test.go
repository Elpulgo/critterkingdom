package combat_test

import (
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The Bristlecone stands still at bristleconeAt in these tests unless a test
// moves it.
var bristleconeAt = geom.Vec{X: 100, Y: 100}

// bristleconeNear is a critter 60 px to the right of the Bristlecone: within
// the 96 px notice range.
var bristleconeNear = geom.Vec{X: 160, Y: 100}

// bristleconeBoxBody is the hurt-box of the 48x48 body standing at (x, 100).
func bristleconeBoxBody(x float64) geom.Rect {
	return combat.HurtBox(combat.BristleconeBox(geom.Vec{X: x, Y: 100}))
}

func TestBristlecone_PhaseScriptLandsOnEachStageAtItsExactTimeAndLoops(t *testing.T) {
	// Noticed at 0 s. Roll wind-up 1 s, until 1.0 s; roll 1.5 s, until 2.5 s;
	// shed 1 s, until 3.5 s; dizzy 3 s, until 6.5 s; then the loop repeats.
	want := map[time.Duration]combat.BristleconeStage{
		0:        combat.BristleconeRollWindUp,
		ms(999):  combat.BristleconeRollWindUp,
		ms(1000): combat.BristleconeRoll,
		ms(2499): combat.BristleconeRoll,
		ms(2500): combat.BristleconeRoll, // the step that ends the roll still rolls
		ms(2501): combat.BristleconeShed,
		ms(3499): combat.BristleconeShed,
		ms(3500): combat.BristleconeDizzy,
		ms(6499): combat.BristleconeDizzy,
		ms(6500): combat.BristleconeRollWindUp,
	}
	clock := &fakeClock{}
	b := combat.NewBristlecone(clock.read, combat.PresetExplorer)
	for at := time.Duration(0); at <= ms(6500); at += time.Millisecond {
		clock.now = at
		got := b.Step(bristleconeAt, bristleconeNear).Stage
		wantStage, ok := want[at]
		if !ok {
			continue
		}
		if got != wantStage {
			t.Fatalf("at %v: stage %v, want %v", at, got, wantStage)
		}
		if v := b.Vulnerable(); v != (wantStage == combat.BristleconeDizzy) {
			t.Errorf("at %v in %v: Vulnerable() = %v", at, got, v)
		}
	}
}

func TestBristlecone_IdleBristleconeDoesNothingWhileTheCritterIsOutOfNoticeRange(t *testing.T) {
	clock := &fakeClock{}
	b := combat.NewBristlecone(clock.read, combat.PresetExplorer)
	// 97 px to the right of the Bristlecone's feet: just outside the 96 px range.
	for clock.now = 0; clock.now <= 10*time.Second; clock.now += 100 * time.Millisecond {
		a := b.Step(bristleconeAt, geom.Vec{X: 197, Y: 100})
		if a.Stage != combat.BristleconeIdle || !a.Move.IsZero() || len(a.Hazards) != 0 {
			t.Fatalf("at %v: %v moving %v with %d hazards, want BristleconeIdle doing nothing",
				clock.now, a.Stage, a.Move, len(a.Hazards))
		}
	}
}

func TestBristlecone_NothingHurtsDuringTheWindUpOrWhileDizzy(t *testing.T) {
	clock := &fakeClock{}
	b := combat.NewBristlecone(clock.read, combat.PresetExplorer)

	safe := map[combat.BristleconeStage]bool{combat.BristleconeRollWindUp: true, combat.BristleconeDizzy: true}
	for ; clock.now <= 13*time.Second; clock.now += time.Millisecond {
		a := b.Step(bristleconeAt, bristleconeNear)
		if safe[a.Stage] && (len(a.Hazards) != 0 || !a.Move.IsZero()) {
			t.Fatalf("at %v in %v: move %v, hazards %v, want neither", clock.now, a.Stage, a.Move, a.Hazards)
		}
	}
}

func TestBristlecone_RollEndsAtAWallAndShedsPineconesBeforeGoingDizzy(t *testing.T) {
	clock := &fakeClock{}
	b := combat.NewBristlecone(clock.read, combat.PresetExplorer)
	self := bristleconeAt

	// Wind-up toward the critter to the right.
	clock.now = 0
	b.Step(self, bristleconeNear)
	clock.now = ms(1000)
	a := b.Step(self, bristleconeNear)
	if a.Stage != combat.BristleconeRoll {
		t.Fatalf("at 1.0s: stage %v, want BristleconeRoll", a.Stage)
	}
	self = self.Add(a.Move)

	// At 1.3s the roll has covered 24px (80px/s for 0.3s); the scene says a
	// wall only let 10px of that through.
	clock.now = ms(1300)
	a = b.Step(self, bristleconeNear)
	if a.Stage != combat.BristleconeRoll {
		t.Fatalf("at 1.3s: stage %v, want BristleconeRoll", a.Stage)
	}
	blockedMove := geom.Vec{X: 10}
	self = self.Add(blockedMove)
	a = b.Blocked()
	if a.Stage != combat.BristleconeShed {
		t.Fatalf("after Blocked at 1.3s: stage %v, want BristleconeShed", a.Stage)
	}
	if len(a.Hazards) != 0 {
		t.Errorf("Blocked's own Action already carries hazards: %v, want none until the next Step", a.Hazards)
	}

	// The very next Step, still at 1.3s, must shed BristleconeShedCount
	// pinecones from where the Bristlecone stopped.
	a = b.Step(self, bristleconeNear)
	if a.Stage != combat.BristleconeShed || len(a.Hazards) != combat.BristleconeShedCount {
		t.Fatalf("at 1.3s shed: stage %v with %d hazards, want BristleconeShed with %d",
			a.Stage, len(a.Hazards), combat.BristleconeShedCount)
	}
	// Pinecones fly out from the body, at the centre of the Bristlecone's
	// sprite box, not from its feet.
	body := geom.Vec{X: self.X, Y: self.Y - combat.BristleconeSize/2}
	for _, h := range a.Hazards {
		cx, cy := (h.Min.X+h.Max.X)/2, (h.Min.Y+h.Max.Y)/2
		if near := near(geom.Vec{X: cx, Y: cy}, body); !near {
			t.Errorf("pinecone centred at (%v, %v) right after the shed, want it at the Bristlecone's body (%v)", cx, cy, body)
		}
	}

	// The shed lasts BristleconeShedFlight (1s) from when it began at 1.3s.
	clock.now = ms(2299)
	a = b.Step(self, bristleconeNear)
	if a.Stage != combat.BristleconeShed {
		t.Fatalf("at 2.299s: stage %v, want still BristleconeShed", a.Stage)
	}
	clock.now = ms(2300)
	a = b.Step(self, bristleconeNear)
	if a.Stage != combat.BristleconeDizzy {
		t.Fatalf("at 2.300s: stage %v, want BristleconeDizzy", a.Stage)
	}
	if !b.Vulnerable() {
		t.Error("dizzy but not Vulnerable()")
	}
}

func TestBristlecone_WakingItMidDizzyStartsAFullRollWindUpFromThatMoment(t *testing.T) {
	// Noticed at 0: the roll wind-up 0-1s, roll 1-2.5s, shed 2.5-3.5s, dizzy
	// runs from 3.5s to 6.5s.
	clock := &fakeClock{}
	b := combat.NewBristlecone(clock.read, combat.PresetExplorer)
	for ; clock.now <= ms(4000); clock.now += ms(100) {
		b.Step(bristleconeAt, bristleconeNear)
	}
	clock.now = ms(4000)
	if !b.Vulnerable() {
		t.Fatal("not vulnerable at 4.0s, want dizzy")
	}
	b.Wake()
	if b.Vulnerable() {
		t.Error("still vulnerable after Wake, want the dizzy spell over")
	}
	for _, s := range []struct {
		at   time.Duration
		want combat.BristleconeStage
	}{
		{ms(4000), combat.BristleconeRollWindUp},
		{ms(4999), combat.BristleconeRollWindUp},
		{ms(5000), combat.BristleconeRoll},
	} {
		clock.now = s.at
		if got := b.Step(bristleconeAt, bristleconeNear).Stage; got != s.want {
			t.Fatalf("at %v: stage %v, want %v", s.at, got, s.want)
		}
	}
}

func TestBristlecone_OnLittleExplorerItRollsAndShedsSlowerButKeepsEveryStageTime(t *testing.T) {
	tests := []struct {
		name     string
		preset   combat.Preset
		wantRoll float64 // px rolled in the 1.5s roll
	}{
		{"explorer", combat.PresetExplorer, 120},
		{"little explorer", combat.PresetLittleExplorer, 75},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clock := &fakeClock{}
			b := combat.NewBristlecone(clock.read, tt.preset)
			rolled := 0.0
			for _, s := range []struct {
				at   time.Duration
				want combat.BristleconeStage
			}{
				{0, combat.BristleconeRollWindUp},
				{ms(999), combat.BristleconeRollWindUp},
				{ms(1000), combat.BristleconeRoll},
				{ms(2500), combat.BristleconeRoll},
				{ms(2501), combat.BristleconeShed},
				{ms(3500), combat.BristleconeDizzy},
				{ms(6499), combat.BristleconeDizzy},
				{ms(6500), combat.BristleconeRollWindUp},
			} {
				clock.now = s.at
				a := b.Step(bristleconeAt, bristleconeNear) // the Bristlecone is held in place
				if a.Stage != s.want {
					t.Fatalf("at %v: stage %v, want %v", s.at, a.Stage, s.want)
				}
				rolled += a.Move.Len()
			}
			if !near(geom.Vec{X: rolled}, geom.Vec{X: tt.wantRoll}) {
				t.Errorf("rolled %v px, want %v", rolled, tt.wantRoll)
			}
		})
	}
}
