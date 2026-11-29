package combat_test

import (
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The Grub stands still at grubAt in these tests unless a test moves it; its
// sprite box centre, where blobs leave from, is (100, 84).
var grubAt = geom.Vec{X: 100, Y: 100}

// near60 is a critter 60 px to the right of the Grub's centre: within the
// 96 px notice range.
var near60 = geom.Vec{X: 160, Y: 84}

func ms(n int) time.Duration { return time.Duration(n) * time.Millisecond }

// blobBox is a 14x14 blob box centred on (x, y).
func blobBox(x, y float64) geom.Rect {
	return geom.Rect{Min: geom.Vec{X: x - 7, Y: y - 7}, Max: geom.Vec{X: x + 7, Y: y + 7}}
}

func sameRects(a, b []geom.Rect) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if !near(a[i].Min, b[i].Min) || !near(a[i].Max, b[i].Max) {
			return false
		}
	}
	return true
}

func TestGrub_PhaseScriptLandsOnEachStageAtItsExactTimeAndLoops(t *testing.T) {
	far := geom.Vec{X: 300, Y: 100}
	// Noticed at 1.0 s. Roll wind-up 1 s, until 2.0 s; roll 1.5 s, until
	// 3.5 s; spit wind-up 1 s, until 4.5 s; spit of three blobs 0.5 s apart
	// that each fly 3 s, until 8.5 s; sulk 3 s, until 11.5 s.
	want := map[time.Duration]combat.GrubStage{
		ms(999):   combat.GrubIdle,
		ms(1000):  combat.GrubRollWindUp,
		ms(1999):  combat.GrubRollWindUp,
		ms(2000):  combat.GrubRoll,
		ms(3499):  combat.GrubRoll,
		ms(3500):  combat.GrubRoll, // the step that ends the roll still rolls
		ms(3501):  combat.GrubSpitWindUp,
		ms(4499):  combat.GrubSpitWindUp,
		ms(4500):  combat.GrubSpit,
		ms(8499):  combat.GrubSpit,
		ms(8500):  combat.GrubSulk,
		ms(11499): combat.GrubSulk,
		ms(11500): combat.GrubRollWindUp,
		ms(12499): combat.GrubRollWindUp,
		ms(12500): combat.GrubRoll,
	}
	every := func(step int) []time.Duration {
		var at []time.Duration
		for n := 0; n <= 12500; n += step {
			at = append(at, ms(n))
		}
		return at
	}
	schedules := []struct {
		name string
		at   []time.Duration
		// Overrides want for steps whose stage depends on the schedule: a
		// coarse step that crosses the roll's end still reports the roll.
		alsoWant map[time.Duration]combat.GrubStage
	}{
		{"every millisecond", every(1), nil},
		{"only at the checkpoints", []time.Duration{
			ms(999), ms(1000), ms(1999), ms(2000), ms(3499), ms(3500), ms(3501), ms(4499), ms(4500),
			ms(8499), ms(8500), ms(11499), ms(11500), ms(12499), ms(12500),
		}, nil},
		{"in big jumps", []time.Duration{ms(1000), ms(2600), ms(3700), ms(4500), ms(9000), ms(11800), ms(12500)},
			map[time.Duration]combat.GrubStage{
				ms(2600):  combat.GrubRoll,
				ms(3700):  combat.GrubRoll, // ends the roll that ended at 3.5 s
				ms(9000):  combat.GrubSulk,
				ms(11800): combat.GrubRollWindUp, // began at 11.5 s, so it ends at 12.5 s
			}},
	}
	for _, s := range schedules {
		t.Run(s.name, func(t *testing.T) {
			clock := &fakeClock{}
			grub := combat.NewGrub(clock.read, combat.PresetExplorer)
			for _, at := range s.at {
				clock.now = at
				target := far
				if at >= time.Second {
					target = near60
				}
				got := grub.Step(grubAt, target).Stage
				wantStage, ok := s.alsoWant[at]
				if !ok {
					wantStage, ok = want[at]
				}
				if !ok {
					continue
				}
				if got != wantStage {
					t.Fatalf("at %v: stage %v, want %v", at, got, wantStage)
				}
				if v := grub.Vulnerable(); v != (wantStage == combat.GrubSulk) {
					t.Errorf("at %v in %v: Vulnerable() = %v", at, got, v)
				}
			}
		})
	}
}

func TestGrub_IdleGrubDoesNothingWhileTheCritterIsOutOfNoticeRange(t *testing.T) {
	clock := &fakeClock{}
	grub := combat.NewGrub(clock.read, combat.PresetExplorer)
	// 97 px to the right of the Grub's feet: just outside the 96 px range.
	for clock.now = 0; clock.now <= 10*time.Second; clock.now += 100 * time.Millisecond {
		a := grub.Step(grubAt, geom.Vec{X: 197, Y: 100})
		if a.Stage != combat.GrubIdle || !a.Move.IsZero() || len(a.Hazards) != 0 {
			t.Fatalf("at %v: %v moving %v with %d hazards, want GrubIdle doing nothing", clock.now, a.Stage, a.Move, len(a.Hazards))
		}
	}
}

func TestGrub_NothingHurtsDuringEitherWindUpOrTheSulkAndEachWindUpIsATelegraph(t *testing.T) {
	clock := &fakeClock{}
	grub := combat.NewGrub(clock.read, combat.PresetExplorer)

	safe := map[combat.GrubStage]bool{combat.GrubRollWindUp: true, combat.GrubSpitWindUp: true, combat.GrubSulk: true}
	began := map[combat.GrubStage]time.Duration{}
	prev := combat.GrubIdle
	windUps := 0
	// Two full loops: 2 x 10.5 s.
	for ; clock.now <= 21*time.Second; clock.now += time.Millisecond {
		a := grub.Step(grubAt, near60)
		if safe[a.Stage] && (len(a.Hazards) != 0 || !a.Move.IsZero()) {
			t.Fatalf("at %v in %v: move %v, hazards %v, want neither", clock.now, a.Stage, a.Move, a.Hazards)
		}
		if a.Stage != prev {
			if prev == combat.GrubRollWindUp || prev == combat.GrubSpitWindUp {
				if d := clock.now - began[prev]; d < combat.MinTelegraph {
					t.Errorf("%v lasted %v, want at least %v", prev, d, combat.MinTelegraph)
				}
				windUps++
			}
			began[a.Stage], prev = clock.now, a.Stage
		}
	}
	if windUps != 4 {
		t.Errorf("saw %d finished wind-ups in two loops, want 4", windUps)
	}
}

func TestGrub_RollFollowsTheLinePickedAtWindUpAndEndsAtAWallOrAfterItsLongestTime(t *testing.T) {
	// The hurt-box of the 32x32 body standing at (x, 100), shrunk by 6.4 on
	// each side.
	body := func(x float64) geom.Rect {
		return geom.Rect{Min: geom.Vec{X: x - 9.6, Y: 74.4}, Max: geom.Vec{X: x + 9.6, Y: 93.6}}
	}
	type step struct {
		at        time.Duration
		blocked   bool // the scene could not make this step's move in full
		wantStage combat.GrubStage
		wantMove  geom.Vec
		wantHurt  []geom.Rect
	}
	tests := []struct {
		name    string
		steps   []step
		wantEnd geom.Vec
	}{
		{"an open roll runs its 1.5 s at 80 px/s", []step{
			{ms(0), false, combat.GrubRollWindUp, geom.Vec{}, nil},
			// The critter has moved below the Grub; the line stays to the right.
			{ms(999), false, combat.GrubRollWindUp, geom.Vec{}, nil},
			{ms(1000), false, combat.GrubRoll, geom.Vec{}, []geom.Rect{body(100)}},
			{ms(1500), false, combat.GrubRoll, geom.Vec{X: 40}, []geom.Rect{body(100)}},
			{ms(2500), false, combat.GrubRoll, geom.Vec{X: 80}, []geom.Rect{body(140)}},
			{ms(2501), false, combat.GrubSpitWindUp, geom.Vec{}, nil},
			{ms(3499), false, combat.GrubSpitWindUp, geom.Vec{}, nil},
			{ms(3500), false, combat.GrubSpit, geom.Vec{}, []geom.Rect{blobBox(220, 84)}},
		}, geom.Vec{X: 220, Y: 100}},
		{"a roll cut short by a wall stops and winds up the spit from then", []step{
			{ms(0), false, combat.GrubRollWindUp, geom.Vec{}, nil},
			{ms(1000), false, combat.GrubRoll, geom.Vec{}, []geom.Rect{body(100)}},
			{ms(1500), false, combat.GrubRoll, geom.Vec{X: 40}, []geom.Rect{body(100)}},
			// The scene only makes 10 px of this 16 px and says so.
			{ms(1700), true, combat.GrubSpitWindUp, geom.Vec{X: 10}, nil},
			{ms(1800), false, combat.GrubSpitWindUp, geom.Vec{}, nil},
			{ms(2699), false, combat.GrubSpitWindUp, geom.Vec{}, nil},
			{ms(2700), false, combat.GrubSpit, geom.Vec{}, []geom.Rect{blobBox(150, 84)}},
		}, geom.Vec{X: 150, Y: 100}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clock := &fakeClock{}
			grub := combat.NewGrub(clock.read, combat.PresetExplorer)
			self := grubAt
			for _, s := range tt.steps {
				clock.now = s.at
				target := geom.Vec{X: 160, Y: 100} // to the right when the wind-up starts
				if s.at > 0 {
					target = geom.Vec{X: self.X, Y: 180} // then straight below
				}
				if s.wantStage == combat.GrubSpit {
					// The critter is back on the right when the blob leaves.
					target = geom.Vec{X: self.X + 100, Y: 84}
				}
				a := grub.Step(self, target)
				move := a.Move
				if s.blocked {
					move = s.wantMove
					a = grub.Blocked()
				} else if !near(move, s.wantMove) {
					t.Errorf("at %v: move %v, want %v", s.at, move, s.wantMove)
				}
				if a.Stage != s.wantStage {
					t.Fatalf("at %v: stage %v, want %v", s.at, a.Stage, s.wantStage)
				}
				if !s.blocked && !sameRects(a.Hazards, s.wantHurt) {
					t.Errorf("at %v: hazards %v, want %v", s.at, a.Hazards, s.wantHurt)
				}
				self = self.Add(move)
			}
			if !near(self, tt.wantEnd) {
				t.Errorf("Grub ends at %v, want %v", self, tt.wantEnd)
			}
		})
	}
}

func TestGrub_BlobsFlyTowardWhereTheCritterStoodAtLaunchAndVanishAtTheirRange(t *testing.T) {
	// Spit wind-up ends and the first blob leaves at 3.5 s; the others at 4.0
	// and 4.5 s. The critter stands right, then below, then left of the
	// Grub's centre (100, 84) as each blob leaves.
	critter := func(at time.Duration) geom.Vec {
		switch {
		case at < ms(4000):
			return near60
		case at < ms(4500):
			return geom.Vec{X: 100, Y: 144}
		}
		return geom.Vec{X: 40, Y: 84}
	}
	// Blobs fly 45 px/s for 3 s (135 px). The spit ends with the last blob at 7.5 s.
	want := map[time.Duration][]geom.Rect{
		ms(5500): {blobBox(190, 84), blobBox(100, 151.5), blobBox(55, 84)},
		ms(6400): {blobBox(230.5, 84), blobBox(100, 192), blobBox(14.5, 84)},
		ms(6500): {blobBox(100, 196.5), blobBox(10, 84)}, // the first has flown 135 px
		ms(7400): {blobBox(-30.5, 84)},
		ms(7500): nil,
	}
	fine := []time.Duration{}
	for n := 0; n <= 7500; n += 10 {
		fine = append(fine, ms(n))
	}
	coarse := []time.Duration{0, ms(1200), ms(2600), ms(3600), ms(4200), ms(4700), ms(5500), ms(6400), ms(6500), ms(7400), ms(7500)}

	for name, schedule := range map[string][]time.Duration{"fine steps": fine, "coarse steps": coarse} {
		t.Run(name, func(t *testing.T) {
			clock := &fakeClock{}
			grub := combat.NewGrub(clock.read, combat.PresetExplorer)
			for _, at := range schedule {
				clock.now = at
				a := grub.Step(grubAt, critter(at)) // the Grub is held in place
				hurt, ok := want[at]
				if !ok {
					continue
				}
				wantStage := combat.GrubSpit
				if at == ms(7500) {
					wantStage = combat.GrubSulk
				}
				if a.Stage != wantStage || !sameRects(a.Hazards, hurt) {
					t.Errorf("at %v: %v with hazards %v, want %v with %v", at, a.Stage, a.Hazards, wantStage, hurt)
				}
			}
		})
	}
}

func TestGrub_WakingItMidSulkStartsAFullRollWindUpFromThatMoment(t *testing.T) {
	// Noticed at 0: the sulk runs from 7.5 s to 10.5 s.
	clock := &fakeClock{}
	grub := combat.NewGrub(clock.read, combat.PresetExplorer)
	for ; clock.now <= ms(8200); clock.now += ms(100) {
		grub.Step(grubAt, near60)
	}
	clock.now = ms(8200)
	if !grub.Vulnerable() {
		t.Fatal("not vulnerable at 8.2 s, want sulking")
	}
	grub.Wake()
	if grub.Vulnerable() {
		t.Error("still vulnerable after Wake, want the sulk over")
	}
	for _, s := range []struct {
		at   time.Duration
		want combat.GrubStage
	}{
		{ms(8200), combat.GrubRollWindUp},
		{ms(9199), combat.GrubRollWindUp},
		{ms(9200), combat.GrubRoll},
	} {
		clock.now = s.at
		if got := grub.Step(grubAt, near60).Stage; got != s.want {
			t.Fatalf("at %v: stage %v, want %v", s.at, got, s.want)
		}
	}
}

func TestGrub_WakeOutsideTheSulkChangesNothing(t *testing.T) {
	tests := []struct {
		name      string
		wakeAt    time.Duration
		nextAt    time.Duration // when the next stage starts on schedule
		wantStage combat.GrubStage
		wantNext  combat.GrubStage
	}{
		{"during the roll wind-up", ms(500), ms(1000), combat.GrubRollWindUp, combat.GrubRoll},
		{"during the roll", ms(1200), ms(2501), combat.GrubRoll, combat.GrubSpitWindUp},
		{"during the spit wind-up", ms(3000), ms(3500), combat.GrubSpitWindUp, combat.GrubSpit},
		{"during the spit", ms(5000), ms(7500), combat.GrubSpit, combat.GrubSulk},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clock := &fakeClock{}
			grub := combat.NewGrub(clock.read, combat.PresetExplorer)
			grub.Step(grubAt, near60) // noticed at 0
			clock.now = tt.wakeAt
			grub.Step(grubAt, near60)
			grub.Wake()
			if got := grub.Step(grubAt, near60).Stage; got != tt.wantStage {
				t.Fatalf("right after Wake: stage %v, want %v", got, tt.wantStage)
			}
			clock.now = tt.nextAt - time.Millisecond
			grub.Step(grubAt, near60)
			clock.now = tt.nextAt
			if got := grub.Step(grubAt, near60).Stage; got != tt.wantNext {
				t.Errorf("at %v: stage %v, want %v on schedule", tt.nextAt, got, tt.wantNext)
			}
		})
	}
}

func TestGrub_OnLittleExplorerItRollsAndSpitsSlowerButKeepsEveryStageTime(t *testing.T) {
	tests := []struct {
		name     string
		preset   combat.Preset
		wantRoll float64 // px rolled in the 1.5 s roll
		wantBlob float64 // px the first blob has flown 1 s after launch
	}{
		{"explorer", combat.PresetExplorer, 120, 45},
		{"little explorer", combat.PresetLittleExplorer, 75, 30},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clock := &fakeClock{}
			grub := combat.NewGrub(clock.read, tt.preset)
			rolled := 0.0
			for _, s := range []struct {
				at   time.Duration
				want combat.GrubStage
			}{
				{0, combat.GrubRollWindUp},
				{ms(999), combat.GrubRollWindUp},
				{ms(1000), combat.GrubRoll},
				{ms(2500), combat.GrubRoll},
				{ms(2501), combat.GrubSpitWindUp},
				{ms(3499), combat.GrubSpitWindUp},
				{ms(3500), combat.GrubSpit},
				{ms(4500), combat.GrubSpit},
				{ms(7499), combat.GrubSpit},
				{ms(7500), combat.GrubSulk},
				{ms(10499), combat.GrubSulk},
				{ms(10500), combat.GrubRollWindUp},
			} {
				clock.now = s.at
				a := grub.Step(grubAt, near60) // the Grub is held in place
				if a.Stage != s.want {
					t.Fatalf("at %v: stage %v, want %v", s.at, a.Stage, s.want)
				}
				rolled += a.Move.Len()
				if s.at == ms(4500) {
					if want := blobBox(100+tt.wantBlob, 84); !sameRects(a.Hazards[:1], []geom.Rect{want}) {
						t.Errorf("first blob at %v, want %v", a.Hazards[0], want)
					}
				}
			}
			if !near(geom.Vec{X: rolled}, geom.Vec{X: tt.wantRoll}) {
				t.Errorf("rolled %v px, want %v", rolled, tt.wantRoll)
			}
		})
	}
}
