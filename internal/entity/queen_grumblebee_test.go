package entity_test

import (
	"math"
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// The fight's layout on open ground: the critter stands 60 px to the right
// of the Queen, inside its 96 px notice range, so the script starts at once.
// From t = 0 the stages are fly wind-up 0-1s, fly 1-2.5s, spit wind-up
// 2.5-3.5s, spit 3.5-7.5s (three honey-blobs 0.5s apart, 3s flight each) and
// rest 7.5-10.5s - the same timings as the Grub's and the Crab's scripts.
var (
	queenArea    = geom.Rect{Max: geom.Vec{X: 640, Y: 480}}
	queenStart   = geom.Vec{X: 300, Y: 200}
	queenCritter = geom.Vec{X: 360, Y: 200}
)

// queenStep is how far the fake clock moves between two Updates.
const queenStep = 100 * time.Millisecond

// runQueenTo updates q every queenStep until the clock reads to.
func runQueenTo(q *entity.QueenGrumblebee, clock *fakeClock, critter geom.Vec, to time.Duration) {
	for clock.now < to {
		clock.now = min(clock.now+queenStep, to)
		q.Update(critter, queenArea)
	}
}

// runQueenToRest updates q every queenStep until it rests, failing the test
// if it does not within a full loop of the script.
func runQueenToRest(t *testing.T, q *entity.QueenGrumblebee, clock *fakeClock) {
	t.Helper()
	for limit := clock.now + 20*time.Second; clock.now < limit; {
		clock.now += queenStep
		q.Update(queenCritter, queenArea)
		if q.Stage() == combat.QueenRest {
			return
		}
	}
	t.Fatalf("at %v: the Queen never rested, stage %v", clock.now, q.Stage())
}

func TestQueenGrumblebee_TakesAStarOnlyWhenHitWhileRestingWhateverTheDamage(t *testing.T) {
	tests := []struct {
		name      string
		critter   geom.Vec
		at        time.Duration
		stage     combat.QueenStage
		damage    int
		wantLand  bool
		wantStars int
	}{
		{"idle, critter far away", geom.Vec{X: 600, Y: 200}, 0, combat.QueenIdle, 1, false, 5},
		{"winding up a fly", queenCritter, 500 * time.Millisecond, combat.QueenFlyWindUp, 1, false, 5},
		{"flying", queenCritter, 1500 * time.Millisecond, combat.QueenFly, 1, false, 5},
		{"winding up a spit", queenCritter, 3 * time.Second, combat.QueenSpitWindUp, 1, false, 5},
		{"spitting", queenCritter, 5 * time.Second, combat.QueenSpit, 1, false, 5},
		{"resting, damage 1", queenCritter, 8 * time.Second, combat.QueenRest, 1, true, 4},
		{"resting, damage 2", queenCritter, 8 * time.Second, combat.QueenRest, 2, true, 4},
		{"resting, no damage", queenCritter, 8 * time.Second, combat.QueenRest, 0, false, 5},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clock := &fakeClock{}
			q := entity.NewQueenGrumblebee(queenStart, clock.read, combat.PresetExplorer)
			q.Update(tt.critter, queenArea)
			runQueenTo(q, clock, tt.critter, tt.at)
			if q.Stage() != tt.stage {
				t.Fatalf("at %v: stage %v, want %v", tt.at, q.Stage(), tt.stage)
			}

			if got := q.Hit(tt.damage); got != tt.wantLand {
				t.Errorf("Hit(%d) = %v, want %v", tt.damage, got, tt.wantLand)
			}
			if q.Stars() != tt.wantStars {
				t.Errorf("Stars() = %d, want %d", q.Stars(), tt.wantStars)
			}
		})
	}
}

func TestQueenGrumblebee_TheFirstHitOfARestEndsItAndTheQueenWindsUpItsNextFly(t *testing.T) {
	clock := &fakeClock{}
	q := entity.NewQueenGrumblebee(queenStart, clock.read, combat.PresetExplorer)
	runQueenToRest(t, q, clock)

	if !q.Hit(1) {
		t.Fatalf("at %v: the first hit of the rest did not land", clock.now)
	}
	if q.Hit(1) {
		t.Errorf("a second hit right after the first landed")
	}
	if q.Stars() != 4 {
		t.Errorf("Stars() = %d, want 4", q.Stars())
	}

	q.Update(queenCritter, queenArea)
	if q.Stage() != combat.QueenFlyWindUp {
		t.Errorf("after the hit: stage %v, want %v", q.Stage(), combat.QueenFlyWindUp)
	}
	if q.Hit(1) {
		t.Errorf("a hit during the next fly wind-up landed")
	}
}

func TestQueenGrumblebee_FiveHitsOnePerRestLeaveItHungryAndHarmless(t *testing.T) {
	clock := &fakeClock{}
	q := entity.NewQueenGrumblebee(queenStart, clock.read, combat.PresetExplorer)
	for want := 4; want >= 0; want-- {
		runQueenToRest(t, q, clock)
		if q.Hungry() {
			t.Fatalf("hungry with %d stars still to go", want+1)
		}
		if !q.Hit(1) || q.Stars() != want {
			t.Fatalf("at %v: hit while resting left %d stars, want %d", clock.now, q.Stars(), want)
		}
	}
	if !q.Hungry() {
		t.Fatalf("not hungry after the last star")
	}

	at := q.Pos
	for end := clock.now + 20*time.Second; clock.now < end; {
		clock.now += queenStep
		q.Update(queenCritter, queenArea)
		if q.Pos != at || len(q.Hazards()) != 0 || !q.Hungry() || q.Stage() != combat.QueenIdle {
			t.Fatalf("at %v: Pos %v hazards %v hungry %v stage %v, want it to stay at %v, idle, harmless and hungry",
				clock.now, q.Pos, q.Hazards(), q.Hungry(), q.Stage(), at)
		}
	}
	if q.Hit(2) || q.Stars() != 0 {
		t.Errorf("a hit on the hungry Queen landed, stars %d", q.Stars())
	}
}

// TestQueenGrumblebee_PeacefulStartsHungry covers the Peaceful preset's rule:
// a boss the scene spawns in Peaceful mode is already hungry with no stars
// and cannot be hit, exactly like NewHungryGrub's, NewHungryBristlecone's and
// NewHungryCrankyCrab's bosses (see spawnBosses).
func TestQueenGrumblebee_PeacefulStartsHungry(t *testing.T) {
	clock := &fakeClock{}
	hungry := entity.NewHungryQueenGrumblebee(queenStart, clock.read)
	if !hungry.Hungry() || hungry.Stars() != 0 {
		t.Fatalf("NewHungryQueenGrumblebee: hungry %v stars %d, want hungry with 0 stars", hungry.Hungry(), hungry.Stars())
	}
	if hungry.Hit(5) {
		t.Errorf("a hit on the Peaceful Queen landed")
	}
	hungry.Update(queenCritter, queenArea)
	if len(hungry.Hazards()) != 0 {
		t.Errorf("the Peaceful Queen hurt the critter: hazards %v", hungry.Hazards())
	}
}

func TestQueenGrumblebee_FeedingWorksOnlyWhenHungryAndOnlyOnce(t *testing.T) {
	clock := &fakeClock{}

	fighting := entity.NewQueenGrumblebee(queenStart, clock.read, combat.PresetExplorer)
	if fighting.Feed() || fighting.Friend() {
		t.Errorf("a Queen with all its stars took the berry")
	}

	hungry := entity.NewHungryQueenGrumblebee(queenStart, clock.read)
	if !hungry.Feed() {
		t.Fatalf("the hungry Queen did not take the berry")
	}
	if !hungry.Friend() || hungry.Hungry() {
		t.Errorf("after feeding: friend %v hungry %v, want a friend that is not hungry", hungry.Friend(), hungry.Hungry())
	}
	if hungry.Feed() {
		t.Errorf("the Queen took a second berry")
	}

	friend := entity.NewFriendQueenGrumblebee(queenStart, clock.read)
	if !friend.Friend() || friend.Feed() || friend.Hit(1) {
		t.Errorf("NewFriendQueenGrumblebee: friend %v, want a friend that cannot be fed or hit", friend.Friend())
	}
}

// queenWallTMJ is a 10 by 4 map of 16 px world tiles whose column 6, covering
// x = 96..112 top to bottom, is solid - the same wall the Grub's and the
// Crab's wall tests use.
const queenWallTMJ = `{
	"orientation": "orthogonal",
	"infinite": false,
	"width": 10,
	"height": 4,
	"tilewidth": 128,
	"tileheight": 128,
	"tilesets": [
		{"firstgid": 1, "name": "solid", "tilecount": 1}
	],
	"layers": [
		{
			"name": "collision",
			"type": "tilelayer",
			"width": 10,
			"height": 4,
			"data": [
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0
			]
		}
	]
}`

func TestQueenGrumblebee_FlyIntoAWallStopsAtTheWallAndWindsUpASpit(t *testing.T) {
	m, err := world.LoadMap([]byte(queenWallTMJ))
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}
	area := geom.Rect{Max: geom.Vec{X: 160, Y: 64}}
	// The critter stands to the right, past the wall, on the Queen's own row,
	// so her pass's line is straight along X; the wavy sway (perpendicular to
	// that line) moves her along Y as she goes, but the wall is a full-height
	// column, so only her X progress matters for when it stops her. The
	// Queen's 40 px wide feet box starts at (44, 48), spanning x 24..64, 32 px
	// short of the wall at x 96. Her pass right at 70 px/s from 1s covers
	// 28 px by 1.4s (edge 92, still clear) and wants 7 more by 1.5s (edge
	// 99), but only 4 px get through before the wall, so the pass stops there
	// (edge 96, x 76) and the spit wind-up begins at that step.
	critter := geom.Vec{X: 130, Y: 48}
	clock := &fakeClock{}
	q := entity.NewQueenGrumblebee(geom.Vec{X: 44, Y: 48}, clock.read, combat.PresetExplorer)
	q.Walls = m.Collision

	steps := []struct {
		at        time.Duration
		wantStage combat.QueenStage
		wantX     float64
	}{
		{0, combat.QueenFlyWindUp, 44},
		{1400 * time.Millisecond, combat.QueenFly, 72},
		{1500 * time.Millisecond, combat.QueenSpitWindUp, 76},
		{2400 * time.Millisecond, combat.QueenSpitWindUp, 76},
		{2500 * time.Millisecond, combat.QueenSpit, 76},
	}
	const tolerance = 1e-6
	for _, s := range steps {
		for clock.now < s.at {
			clock.now = min(clock.now+queenStep, s.at)
			q.Update(critter, area)
		}
		if s.at == 0 {
			q.Update(critter, area)
		}
		if q.Stage() != s.wantStage || math.Abs(q.Pos.X-s.wantX) > tolerance {
			t.Errorf("at %v: stage %v Pos.X %v, want %v at X %v", s.at, q.Stage(), q.Pos.X, s.wantStage, s.wantX)
		}
	}
}
