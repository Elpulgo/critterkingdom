package entity_test

import (
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// The fight's layout on open ground: the critter stands 60 px to the right
// of the Bristlecone, inside its 96 px notice range, so the script starts at
// once. From t = 0 the stages are roll wind-up 0-1s, roll 1-2.5s, shed
// 2.5-3.5s and dizzy 3.5-6.5s.
var (
	bristleconeArea    = geom.Rect{Max: geom.Vec{X: 640, Y: 480}}
	bristleconeStart   = geom.Vec{X: 300, Y: 200}
	bristleconeCritter = geom.Vec{X: 360, Y: 200}
)

// bristleconeStep is how far the fake clock moves between two Updates.
const bristleconeStep = 100 * time.Millisecond

// runBristleconeTo updates b every bristleconeStep until the clock reads to.
func runBristleconeTo(b *entity.Bristlecone, clock *fakeClock, critter geom.Vec, to time.Duration) {
	for clock.now < to {
		clock.now = min(clock.now+bristleconeStep, to)
		b.Update(critter, bristleconeArea)
	}
}

// runBristleconeToDizzy updates b every bristleconeStep until it is dizzy,
// failing the test if it does not within a full cycle.
func runBristleconeToDizzy(t *testing.T, b *entity.Bristlecone, clock *fakeClock) {
	t.Helper()
	for limit := clock.now + 15*time.Second; clock.now < limit; {
		clock.now += bristleconeStep
		b.Update(bristleconeCritter, bristleconeArea)
		if b.Stage() == combat.BristleconeDizzy {
			return
		}
	}
	t.Fatalf("at %v: Bristlecone never went dizzy, stage %v", clock.now, b.Stage())
}

func TestBristlecone_TakesAStarOnlyWhenHitWhileDizzyWhateverTheDamage(t *testing.T) {
	tests := []struct {
		name      string
		critter   geom.Vec
		at        time.Duration
		stage     combat.BristleconeStage
		damage    int
		wantLand  bool
		wantStars int
	}{
		{"idle, critter far away", geom.Vec{X: 500, Y: 200}, 0, combat.BristleconeIdle, 1, false, 5},
		{"winding up a roll", bristleconeCritter, 500 * time.Millisecond, combat.BristleconeRollWindUp, 1, false, 5},
		{"rolling", bristleconeCritter, 1500 * time.Millisecond, combat.BristleconeRoll, 1, false, 5},
		{"shedding pinecones", bristleconeCritter, 3 * time.Second, combat.BristleconeShed, 1, false, 5},
		{"dizzy, damage 1", bristleconeCritter, 4 * time.Second, combat.BristleconeDizzy, 1, true, 4},
		{"dizzy, damage 2", bristleconeCritter, 4 * time.Second, combat.BristleconeDizzy, 2, true, 4},
		{"dizzy, no damage", bristleconeCritter, 4 * time.Second, combat.BristleconeDizzy, 0, false, 5},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clock := &fakeClock{}
			b := entity.NewBristlecone(bristleconeStart, clock.read, combat.PresetExplorer)
			b.Update(tt.critter, bristleconeArea)
			runBristleconeTo(b, clock, tt.critter, tt.at)
			if b.Stage() != tt.stage {
				t.Fatalf("at %v: stage %v, want %v", tt.at, b.Stage(), tt.stage)
			}

			if got := b.Hit(tt.damage); got != tt.wantLand {
				t.Errorf("Hit(%d) = %v, want %v", tt.damage, got, tt.wantLand)
			}
			if b.Stars() != tt.wantStars {
				t.Errorf("Stars() = %d, want %d", b.Stars(), tt.wantStars)
			}
		})
	}
}

func TestBristlecone_TheFirstHitOfADizzySpellEndsItAndTheBristleconeWindsUpItsNextRoll(t *testing.T) {
	clock := &fakeClock{}
	b := entity.NewBristlecone(bristleconeStart, clock.read, combat.PresetExplorer)
	runBristleconeToDizzy(t, b, clock)

	if !b.Hit(1) {
		t.Fatalf("at %v: the first hit of the dizzy spell did not land", clock.now)
	}
	if b.Hit(1) {
		t.Errorf("a second hit right after the first landed")
	}
	if b.Stars() != 4 {
		t.Errorf("Stars() = %d, want 4", b.Stars())
	}

	b.Update(bristleconeCritter, bristleconeArea)
	if b.Stage() != combat.BristleconeRollWindUp {
		t.Errorf("after the hit: stage %v, want %v", b.Stage(), combat.BristleconeRollWindUp)
	}
	if b.Hit(1) {
		t.Errorf("a hit during the next roll wind-up landed")
	}
}

func TestBristlecone_FiveHitsOnePerDizzySpellLeaveItHungryAndHarmless(t *testing.T) {
	clock := &fakeClock{}
	b := entity.NewBristlecone(bristleconeStart, clock.read, combat.PresetExplorer)
	for want := 4; want >= 0; want-- {
		runBristleconeToDizzy(t, b, clock)
		if b.Hungry() {
			t.Fatalf("hungry with %d stars still to go", want+1)
		}
		if !b.Hit(1) || b.Stars() != want {
			t.Fatalf("at %v: hit while dizzy left %d stars, want %d", clock.now, b.Stars(), want)
		}
	}
	if !b.Hungry() {
		t.Fatalf("not hungry after the last star")
	}

	at := b.Pos
	for end := clock.now + 20*time.Second; clock.now < end; {
		clock.now += bristleconeStep
		b.Update(bristleconeCritter, bristleconeArea)
		if b.Pos != at || len(b.Hazards()) != 0 || !b.Hungry() || b.Stage() != combat.BristleconeIdle {
			t.Fatalf("at %v: Pos %v hazards %v hungry %v stage %v, want it to stay at %v, idle, harmless and hungry",
				clock.now, b.Pos, b.Hazards(), b.Hungry(), b.Stage(), at)
		}
	}
	if b.Hit(2) || b.Stars() != 0 {
		t.Errorf("a hit on the hungry Bristlecone landed, stars %d", b.Stars())
	}
}

// TestBristlecone_PeacefulStartsHungry covers the Peaceful preset's rule: a
// boss the scene spawns in Peaceful mode is already hungry with no stars and
// cannot be hit, exactly like NewHungryGrub's boss (see spawnBosses).
func TestBristlecone_PeacefulStartsHungry(t *testing.T) {
	clock := &fakeClock{}
	hungry := entity.NewHungryBristlecone(bristleconeStart, clock.read)
	if !hungry.Hungry() || hungry.Stars() != 0 {
		t.Fatalf("NewHungryBristlecone: hungry %v stars %d, want hungry with 0 stars", hungry.Hungry(), hungry.Stars())
	}
	if hungry.Hit(5) {
		t.Errorf("a hit on the Peaceful Bristlecone landed")
	}
	hungry.Update(bristleconeCritter, bristleconeArea)
	if len(hungry.Hazards()) != 0 {
		t.Errorf("the Peaceful Bristlecone hurt the critter: hazards %v", hungry.Hazards())
	}
}

func TestBristlecone_FeedingWorksOnlyWhenHungryAndOnlyOnce(t *testing.T) {
	clock := &fakeClock{}

	fighting := entity.NewBristlecone(bristleconeStart, clock.read, combat.PresetExplorer)
	if fighting.Feed() || fighting.Friend() {
		t.Errorf("a Bristlecone with all its stars took the berry")
	}

	hungry := entity.NewHungryBristlecone(bristleconeStart, clock.read)
	if !hungry.Feed() {
		t.Fatalf("the hungry Bristlecone did not take the berry")
	}
	if !hungry.Friend() || hungry.Hungry() {
		t.Errorf("after feeding: friend %v hungry %v, want a friend that is not hungry", hungry.Friend(), hungry.Hungry())
	}
	if hungry.Feed() {
		t.Errorf("the Bristlecone took a second berry")
	}

	friend := entity.NewFriendBristlecone(bristleconeStart, clock.read)
	if !friend.Friend() || friend.Feed() || friend.Hit(1) {
		t.Errorf("NewFriendBristlecone: friend %v, want a friend that cannot be fed or hit", friend.Friend())
	}
}

// bristleconeWallTMJ is a 10 by 4 map of 16 px world tiles whose column 6,
// covering x = 96..112 from top to bottom, is solid.
const bristleconeWallTMJ = `{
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

func TestBristlecone_RollIntoAWallStopsAtTheWallShedsPineconesThenGoesDizzy(t *testing.T) {
	m, err := world.LoadMap([]byte(bristleconeWallTMJ))
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}
	area := geom.Rect{Max: geom.Vec{X: 160, Y: 64}}
	// The critter stands past the wall. The Bristlecone's 36 px wide feet
	// box at (48, 48) spans x 30..66, 30 px short of the wall at x 96. Its
	// roll right at 80 px/s from 1s reaches the wall at 1.375s, well before
	// the 1.5s of a full roll: at the 1.4s step it wants 32px, gets 30 to
	// x 78, and sheds its pinecones there.
	critter := geom.Vec{X: 130, Y: 48}
	clock := &fakeClock{}
	b := entity.NewBristlecone(geom.Vec{X: 48, Y: 48}, clock.read, combat.PresetExplorer)
	b.Walls = m.Collision

	steps := []struct {
		at        time.Duration
		wantStage combat.BristleconeStage
		wantX     float64
	}{
		{0, combat.BristleconeRollWindUp, 48},
		{1300 * time.Millisecond, combat.BristleconeRoll, 72},
		{1400 * time.Millisecond, combat.BristleconeShed, 78},
		{2300 * time.Millisecond, combat.BristleconeShed, 78},
		{2400 * time.Millisecond, combat.BristleconeDizzy, 78},
	}
	for _, s := range steps {
		for clock.now < s.at {
			clock.now = min(clock.now+bristleconeStep, s.at)
			b.Update(critter, area)
		}
		if s.at == 0 {
			b.Update(critter, area)
		}
		if b.Stage() != s.wantStage || !near(b.Pos, geom.Vec{X: s.wantX, Y: 48}) {
			t.Errorf("at %v: stage %v Pos %v, want %v at (%v, 48)", s.at, b.Stage(), b.Pos, s.wantStage, s.wantX)
		}
	}
}

// bristleconeFlushWallTMJ is a 10 by 20 map of 16 px world tiles whose
// column 6, covering x = 96..112 down every row, is solid: a wall tall
// enough for the Bristlecone to roll alongside it for a good distance.
const bristleconeFlushWallTMJ = `{
	"orientation": "orthogonal",
	"infinite": false,
	"width": 10,
	"height": 20,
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
			"height": 20,
			"data": [
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0,
				0, 0, 0, 0, 0, 0, 1, 0, 0, 0
			]
		}
	]
}`

// TestBristlecone_ARollAlongAWallItAlreadySitsFlushAgainstKeepsSlidingNotShedAtOnce
// is the regression for a Bristlecone that has already bumped a wall once
// and sits flush against it. A later roll aimed mostly along that wall,
// with only a small component back into it, must still cover a meaningful
// distance: it should slide down the wall, not treat the wall-normal axis
// being clamped to nothing as a bump and shed on the spot.
func TestBristlecone_ARollAlongAWallItAlreadySitsFlushAgainstKeepsSlidingNotShedAtOnce(t *testing.T) {
	m, err := world.LoadMap([]byte(bristleconeFlushWallTMJ))
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}
	area := geom.Rect{Max: m.Size()}

	// The Bristlecone's 36 px wide feet box at x = 78 spans x 60..96,
	// already flush against the wall at x = 96: its east edge touches the
	// wall exactly, with no gap left. The critter stands mostly south of
	// it, only 5 px east, toward the wall, inside the 96 px notice range
	// (distance ~85 px).
	start := geom.Vec{X: 78, Y: 85}
	critter := start.Add(geom.Vec{X: 5, Y: 85})
	clock := &fakeClock{}
	b := entity.NewBristlecone(start, clock.read, combat.PresetExplorer)
	b.Walls = m.Collision

	const tick = 16 * time.Millisecond
	shed := false
	for i := 0; i < 500 && !shed; i++ {
		clock.now += tick
		b.Update(critter, area)
		shed = b.Stage() == combat.BristleconeShed
	}
	if !shed {
		t.Fatalf("the Bristlecone never reached BristleconeShed within %v", clock.now)
	}
	if d := b.Pos.Sub(start).Len(); d < 40 {
		t.Errorf("a roll flush against a wall, aimed mostly along it, moved only %.1f px before it shed its pinecones; want at least 40 px, sliding down the wall rather than bumping it at once", d)
	}
}
