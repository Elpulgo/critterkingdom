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
// of the Crab, inside its 96 px notice range, so the script starts at once.
// From t = 0 the stages are scuttle wind-up 0-1s, scuttle 1-2.5s, bubble
// wind-up 2.5-3.5s, bubble spit 3.5-7.5s and tired 7.5-10.5s.
var (
	crabArea    = geom.Rect{Max: geom.Vec{X: 640, Y: 480}}
	crabStart   = geom.Vec{X: 300, Y: 200}
	crabCritter = geom.Vec{X: 360, Y: 200}
)

// crabStep is how far the fake clock moves between two Updates.
const crabStep = 100 * time.Millisecond

// runCrabTo updates c every crabStep until the clock reads to.
func runCrabTo(c *entity.CrankyCrab, clock *fakeClock, critter geom.Vec, to time.Duration) {
	for clock.now < to {
		clock.now = min(clock.now+crabStep, to)
		c.Update(critter, crabArea)
	}
}

// runCrabToTired updates c every crabStep until it is tired, failing the
// test if it does not within a full loop of the script.
func runCrabToTired(t *testing.T, c *entity.CrankyCrab, clock *fakeClock) {
	t.Helper()
	for limit := clock.now + 20*time.Second; clock.now < limit; {
		clock.now += crabStep
		c.Update(crabCritter, crabArea)
		if c.Stage() == combat.CrabTired {
			return
		}
	}
	t.Fatalf("at %v: the Crab never went tired, stage %v", clock.now, c.Stage())
}

func TestCrankyCrab_TakesAStarOnlyWhenHitWhileTiredWhateverTheDamage(t *testing.T) {
	tests := []struct {
		name      string
		critter   geom.Vec
		at        time.Duration
		stage     combat.CrabStage
		damage    int
		wantLand  bool
		wantStars int
	}{
		{"idle, critter far away", geom.Vec{X: 600, Y: 200}, 0, combat.CrabIdle, 1, false, 5},
		{"winding up a scuttle", crabCritter, 500 * time.Millisecond, combat.CrabScuttleWindUp, 1, false, 5},
		{"scuttling", crabCritter, 1500 * time.Millisecond, combat.CrabScuttle, 1, false, 5},
		{"winding up a bubble spit", crabCritter, 3 * time.Second, combat.CrabBubbleWindUp, 1, false, 5},
		{"spitting bubbles", crabCritter, 4 * time.Second, combat.CrabBubbleSpit, 1, false, 5},
		{"tired, damage 1", crabCritter, 8 * time.Second, combat.CrabTired, 1, true, 4},
		{"tired, damage 2", crabCritter, 8 * time.Second, combat.CrabTired, 2, true, 4},
		{"tired, no damage", crabCritter, 8 * time.Second, combat.CrabTired, 0, false, 5},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clock := &fakeClock{}
			c := entity.NewCrankyCrab(crabStart, clock.read, combat.PresetExplorer)
			c.Update(tt.critter, crabArea)
			runCrabTo(c, clock, tt.critter, tt.at)
			if c.Stage() != tt.stage {
				t.Fatalf("at %v: stage %v, want %v", tt.at, c.Stage(), tt.stage)
			}

			if got := c.Hit(tt.damage); got != tt.wantLand {
				t.Errorf("Hit(%d) = %v, want %v", tt.damage, got, tt.wantLand)
			}
			if c.Stars() != tt.wantStars {
				t.Errorf("Stars() = %d, want %d", c.Stars(), tt.wantStars)
			}
		})
	}
}

func TestCrankyCrab_TheFirstHitOfATiredSpellEndsItAndTheCrabWindsUpItsNextScuttle(t *testing.T) {
	clock := &fakeClock{}
	c := entity.NewCrankyCrab(crabStart, clock.read, combat.PresetExplorer)
	runCrabToTired(t, c, clock)

	if !c.Hit(1) {
		t.Fatalf("at %v: the first hit of the tired spell did not land", clock.now)
	}
	if c.Hit(1) {
		t.Errorf("a second hit right after the first landed")
	}
	if c.Stars() != 4 {
		t.Errorf("Stars() = %d, want 4", c.Stars())
	}

	c.Update(crabCritter, crabArea)
	if c.Stage() != combat.CrabScuttleWindUp {
		t.Errorf("after the hit: stage %v, want %v", c.Stage(), combat.CrabScuttleWindUp)
	}
	if c.Hit(1) {
		t.Errorf("a hit during the next scuttle wind-up landed")
	}
}

func TestCrankyCrab_FiveHitsOnePerTiredSpellLeaveItHungryAndHarmless(t *testing.T) {
	clock := &fakeClock{}
	c := entity.NewCrankyCrab(crabStart, clock.read, combat.PresetExplorer)
	for want := 4; want >= 0; want-- {
		runCrabToTired(t, c, clock)
		if c.Hungry() {
			t.Fatalf("hungry with %d stars still to go", want+1)
		}
		if !c.Hit(1) || c.Stars() != want {
			t.Fatalf("at %v: hit while tired left %d stars, want %d", clock.now, c.Stars(), want)
		}
	}
	if !c.Hungry() {
		t.Fatalf("not hungry after the last star")
	}

	at := c.Pos
	for end := clock.now + 20*time.Second; clock.now < end; {
		clock.now += crabStep
		c.Update(crabCritter, crabArea)
		if c.Pos != at || len(c.Hazards()) != 0 || !c.Hungry() || c.Stage() != combat.CrabIdle {
			t.Fatalf("at %v: Pos %v hazards %v hungry %v stage %v, want it to stay at %v, idle, harmless and hungry",
				clock.now, c.Pos, c.Hazards(), c.Hungry(), c.Stage(), at)
		}
	}
	if c.Hit(2) || c.Stars() != 0 {
		t.Errorf("a hit on the hungry Crab landed, stars %d", c.Stars())
	}
}

// TestCrankyCrab_PeacefulStartsHungry covers the Peaceful preset's rule: a
// boss the scene spawns in Peaceful mode is already hungry with no stars and
// cannot be hit, exactly like NewHungryGrub's and NewHungryBristlecone's
// bosses (see spawnBosses).
func TestCrankyCrab_PeacefulStartsHungry(t *testing.T) {
	clock := &fakeClock{}
	hungry := entity.NewHungryCrankyCrab(crabStart, clock.read)
	if !hungry.Hungry() || hungry.Stars() != 0 {
		t.Fatalf("NewHungryCrankyCrab: hungry %v stars %d, want hungry with 0 stars", hungry.Hungry(), hungry.Stars())
	}
	if hungry.Hit(5) {
		t.Errorf("a hit on the Peaceful Crab landed")
	}
	hungry.Update(crabCritter, crabArea)
	if len(hungry.Hazards()) != 0 {
		t.Errorf("the Peaceful Crab hurt the critter: hazards %v", hungry.Hazards())
	}
}

func TestCrankyCrab_FeedingWorksOnlyWhenHungryAndOnlyOnce(t *testing.T) {
	clock := &fakeClock{}

	fighting := entity.NewCrankyCrab(crabStart, clock.read, combat.PresetExplorer)
	if fighting.Feed() || fighting.Friend() {
		t.Errorf("a Crab with all its stars took the berry")
	}

	hungry := entity.NewHungryCrankyCrab(crabStart, clock.read)
	if !hungry.Feed() {
		t.Fatalf("the hungry Crab did not take the berry")
	}
	if !hungry.Friend() || hungry.Hungry() {
		t.Errorf("after feeding: friend %v hungry %v, want a friend that is not hungry", hungry.Friend(), hungry.Hungry())
	}
	if hungry.Feed() {
		t.Errorf("the Crab took a second berry")
	}

	friend := entity.NewFriendCrankyCrab(crabStart, clock.read)
	if !friend.Friend() || friend.Feed() || friend.Hit(1) {
		t.Errorf("NewFriendCrankyCrab: friend %v, want a friend that cannot be fed or hit", friend.Friend())
	}
}

func TestCrankyCrab_ScuttleIntoAWallStopsAtTheWallAndWindsUpABubbleSpit(t *testing.T) {
	// Reuses bristleconeWallTMJ: a 10 by 4 map of 16 px world tiles whose
	// column 6, covering x = 96..112 top to bottom, is solid.
	m, err := world.LoadMap([]byte(bristleconeWallTMJ))
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}
	area := geom.Rect{Max: geom.Vec{X: 160, Y: 64}}
	// The Crab's 40 px wide feet box at (48, 48) spans x 28..68, 28 px short
	// of the wall at x 96. Its scuttle right at 80 px/s from 1s covers 8 px
	// a 100ms tick: by 1.3s it has covered 24 px (x 72, edge 92, clear of
	// the wall); the 1.4s tick wants another 8 px (edge 100) but the wall
	// only lets 4 px through (edge 96, x 76), so the scuttle stops there and
	// the bubble wind-up begins at that step.
	critter := geom.Vec{X: 130, Y: 48}
	clock := &fakeClock{}
	c := entity.NewCrankyCrab(geom.Vec{X: 48, Y: 48}, clock.read, combat.PresetExplorer)
	c.Walls = m.Collision

	steps := []struct {
		at        time.Duration
		wantStage combat.CrabStage
		wantX     float64
	}{
		{0, combat.CrabScuttleWindUp, 48},
		{1300 * time.Millisecond, combat.CrabScuttle, 72},
		{1400 * time.Millisecond, combat.CrabBubbleWindUp, 76},
		{2300 * time.Millisecond, combat.CrabBubbleWindUp, 76},
		{2400 * time.Millisecond, combat.CrabBubbleSpit, 76},
	}
	for _, s := range steps {
		for clock.now < s.at {
			clock.now = min(clock.now+crabStep, s.at)
			c.Update(critter, area)
		}
		if s.at == 0 {
			c.Update(critter, area)
		}
		if c.Stage() != s.wantStage || !near(c.Pos, geom.Vec{X: s.wantX, Y: 48}) {
			t.Errorf("at %v: stage %v Pos %v, want %v at (%v, 48)", s.at, c.Stage(), c.Pos, s.wantStage, s.wantX)
		}
	}
}

// crabRowGapTMJ is a 10 by 5 map of 16 px world tiles: a room bordered at
// columns 0 and 9 on every row except row 2, where the border is open - a
// gap in the room's east and west walls on that one row only. The Crab
// spawns on row 1, a row the gap is not on.
const crabRowGapTMJ = `{
	"orientation": "orthogonal",
	"infinite": false,
	"width": 10,
	"height": 5,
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
			"height": 5,
			"data": [
				1, 0, 0, 0, 0, 0, 0, 0, 0, 1,
				1, 0, 0, 0, 0, 0, 0, 0, 0, 1,
				0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
				1, 0, 0, 0, 0, 0, 0, 0, 0, 1,
				1, 1, 1, 1, 1, 1, 1, 1, 1, 1
			]
		}
	]
}`

// TestCrankyCrab_NeverLeavesItsRowSoAGapOnlyOnADifferentRowCannotBeReached is
// the Crab's room-confinement guarantee (see CrankyCrab.Update): because a
// scuttle only ever moves along X, a Crab spawned off the one row with a
// gap in the room's walls can never drift onto that row and slip out,
// however long it scuttles and wherever the critter stands.
func TestCrankyCrab_NeverLeavesItsRowSoAGapOnlyOnADifferentRowCannotBeReached(t *testing.T) {
	m, err := world.LoadMap([]byte(crabRowGapTMJ))
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}
	area := geom.Rect{Max: m.Size()}
	// Row 1 (y = 16..32 world px) holds the Crab, centred at y = 24; row 2
	// (y = 32..48), the gap's row, is where the critter stands, beyond the
	// east gap at x = 152, as if luring the Crab to cut toward it.
	start := geom.Vec{X: 80, Y: 24}
	critter := geom.Vec{X: 152, Y: 40}
	clock := &fakeClock{}
	c := entity.NewCrankyCrab(start, clock.read, combat.PresetExplorer)
	c.Walls = m.Collision

	const tick = 100 * time.Millisecond
	for i := 0; i < 400; i++ {
		clock.now += tick
		c.Update(critter, area)
		if c.Pos.Y != start.Y {
			t.Fatalf("at %v: Pos.Y = %v, want it to stay exactly %v, the Crab's own row", clock.now, c.Pos.Y, start.Y)
		}
		if c.Pos.X < 16 || c.Pos.X > 144 {
			t.Fatalf("at %v: Pos.X = %v, want it to stay within row 1's own walls (16..144), never through the gap on row 2", clock.now, c.Pos.X)
		}
	}
}
