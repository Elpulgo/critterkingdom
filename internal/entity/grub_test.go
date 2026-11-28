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
// of the Grub, inside its 96 px notice range, so the script starts at once.
// From t = 0 the stages are roll wind-up 0-1 s, roll 1-2.5 s, spit wind-up
// 2.5-3.5 s, spit 3.5-7.5 s (three blobs 0.5 s apart, 3 s flight each) and
// sulk 7.5-10.5 s.
var (
	grubArea    = geom.Rect{Max: geom.Vec{X: 640, Y: 480}}
	grubStart   = geom.Vec{X: 300, Y: 200}
	grubCritter = geom.Vec{X: 360, Y: 200}
)

// grubStep is how far the fake clock moves between two Updates.
const grubStep = 100 * time.Millisecond

// runGrubTo updates g every grubStep until the clock reads to.
func runGrubTo(g *entity.Grub, clock *fakeClock, critter geom.Vec, to time.Duration) {
	for clock.now < to {
		clock.now = min(clock.now+grubStep, to)
		g.Update(critter, grubArea)
	}
}

// runGrubToSulk updates g every grubStep until it sulks, failing the test if
// it does not within a full cycle.
func runGrubToSulk(t *testing.T, g *entity.Grub, clock *fakeClock) {
	t.Helper()
	for limit := clock.now + 15*time.Second; clock.now < limit; {
		clock.now += grubStep
		g.Update(grubCritter, grubArea)
		if g.Stage() == combat.GrubSulk {
			return
		}
	}
	t.Fatalf("at %v: Grub never sulked, stage %v", clock.now, g.Stage())
}

func TestGrub_TakesAStarOnlyWhenHitWhileSulkingWhateverTheDamage(t *testing.T) {
	tests := []struct {
		name      string
		critter   geom.Vec
		at        time.Duration
		stage     combat.GrubStage
		damage    int
		wantLand  bool
		wantStars int
	}{
		{"idle, critter far away", geom.Vec{X: 500, Y: 200}, 0, combat.GrubIdle, 1, false, 5},
		{"winding up a roll", grubCritter, 500 * time.Millisecond, combat.GrubRollWindUp, 1, false, 5},
		{"rolling", grubCritter, 1500 * time.Millisecond, combat.GrubRoll, 1, false, 5},
		{"winding up a spit", grubCritter, 3 * time.Second, combat.GrubSpitWindUp, 1, false, 5},
		{"spitting", grubCritter, 5 * time.Second, combat.GrubSpit, 1, false, 5},
		{"sulking, damage 1", grubCritter, 8 * time.Second, combat.GrubSulk, 1, true, 4},
		{"sulking, damage 2", grubCritter, 8 * time.Second, combat.GrubSulk, 2, true, 4},
		{"sulking, no damage", grubCritter, 8 * time.Second, combat.GrubSulk, 0, false, 5},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clock := &fakeClock{}
			g := entity.NewGrub(grubStart, clock.read, combat.PresetExplorer)
			g.Update(tt.critter, grubArea)
			runGrubTo(g, clock, tt.critter, tt.at)
			if g.Stage() != tt.stage {
				t.Fatalf("at %v: stage %v, want %v", tt.at, g.Stage(), tt.stage)
			}

			if got := g.Hit(tt.damage); got != tt.wantLand {
				t.Errorf("Hit(%d) = %v, want %v", tt.damage, got, tt.wantLand)
			}
			if g.Stars() != tt.wantStars {
				t.Errorf("Stars() = %d, want %d", g.Stars(), tt.wantStars)
			}
		})
	}
}

func TestGrub_TheFirstHitOfASulkEndsItAndTheGrubWindsUpItsNextRoll(t *testing.T) {
	clock := &fakeClock{}
	g := entity.NewGrub(grubStart, clock.read, combat.PresetExplorer)
	runGrubToSulk(t, g, clock)

	if !g.Hit(1) {
		t.Fatalf("at %v: the first hit of the sulk did not land", clock.now)
	}
	if g.Hit(1) {
		t.Errorf("a second hit right after the first landed")
	}
	if g.Stars() != 4 {
		t.Errorf("Stars() = %d, want 4", g.Stars())
	}

	g.Update(grubCritter, grubArea)
	if g.Stage() != combat.GrubRollWindUp {
		t.Errorf("after the hit: stage %v, want %v", g.Stage(), combat.GrubRollWindUp)
	}
	if g.Hit(1) {
		t.Errorf("a hit during the next roll wind-up landed")
	}
}

func TestGrub_FiveHitsOnePerSulkLeaveItHungryAndHarmless(t *testing.T) {
	clock := &fakeClock{}
	g := entity.NewGrub(grubStart, clock.read, combat.PresetExplorer)
	for want := 4; want >= 0; want-- {
		runGrubToSulk(t, g, clock)
		if g.Hungry() {
			t.Fatalf("hungry with %d stars still to go", want+1)
		}
		if !g.Hit(1) || g.Stars() != want {
			t.Fatalf("at %v: hit while sulking left %d stars, want %d", clock.now, g.Stars(), want)
		}
	}
	if !g.Hungry() {
		t.Fatalf("not hungry after the last star")
	}

	at := g.Pos
	for end := clock.now + 20*time.Second; clock.now < end; {
		clock.now += grubStep
		g.Update(grubCritter, grubArea)
		if g.Pos != at || len(g.Hazards()) != 0 || !g.Hungry() || g.Stage() != combat.GrubIdle {
			t.Fatalf("at %v: Pos %v hazards %v hungry %v stage %v, want it to stay at %v, idle, harmless and hungry", clock.now, g.Pos, g.Hazards(), g.Hungry(), g.Stage(), at)
		}
	}
	if g.Hit(2) || g.Stars() != 0 {
		t.Errorf("a hit on the hungry Grub landed, stars %d", g.Stars())
	}
}

func TestGrub_FeedingWorksOnlyWhenHungryAndOnlyOnce(t *testing.T) {
	clock := &fakeClock{}

	fighting := entity.NewGrub(grubStart, clock.read, combat.PresetExplorer)
	if fighting.Feed() || fighting.Friend() {
		t.Errorf("a Grub with all its stars took the berry")
	}

	hungry := entity.NewHungryGrub(grubStart, clock.read)
	if !hungry.Hungry() || hungry.Stars() != 0 {
		t.Fatalf("NewHungryGrub: hungry %v stars %d, want hungry with 0 stars", hungry.Hungry(), hungry.Stars())
	}
	if !hungry.Feed() {
		t.Fatalf("the hungry Grub did not take the berry")
	}
	if !hungry.Friend() || hungry.Hungry() {
		t.Errorf("after feeding: friend %v hungry %v, want a friend that is not hungry", hungry.Friend(), hungry.Hungry())
	}
	if hungry.Feed() {
		t.Errorf("the Grub took a second berry")
	}

	friend := entity.NewFriendGrub(grubStart, clock.read)
	if !friend.Friend() || friend.Feed() || friend.Hit(1) {
		t.Errorf("NewFriendGrub: friend %v, want a friend that cannot be fed or hit", friend.Friend())
	}
}

// grubWallTMJ is a 10 by 4 map of 16 px world tiles whose column 6, covering
// x = 96..112 from top to bottom, is solid.
const grubWallTMJ = `{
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

func TestGrub_RollIntoAWallStopsAtTheWallAndGoesOnToItsSpitWindUp(t *testing.T) {
	m, err := world.LoadMap([]byte(grubWallTMJ))
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}
	area := geom.Rect{Max: geom.Vec{X: 160, Y: 64}}
	// The critter stands 82 px to the right, past the wall. The Grub's
	// 24 px wide feet box at (48, 48) spans x 36..60, 36 px short of the
	// wall at x 96. Its roll right at 80 px/s from 1 s reaches the wall at
	// 1.45 s, well before the 1.5 s of a full roll: at the 1.5 s step it
	// wants 40 px, gets 36 to x 84, and the spit wind-up starts there.
	critter := geom.Vec{X: 130, Y: 48}
	clock := &fakeClock{}
	g := entity.NewGrub(geom.Vec{X: 48, Y: 48}, clock.read, combat.PresetExplorer)
	g.Walls = m.Collision

	steps := []struct {
		at        time.Duration
		wantStage combat.GrubStage
		wantX     float64
	}{
		{0, combat.GrubRollWindUp, 48},
		{1400 * time.Millisecond, combat.GrubRoll, 80},
		{1500 * time.Millisecond, combat.GrubSpitWindUp, 84},
		{2400 * time.Millisecond, combat.GrubSpitWindUp, 84},
		{2500 * time.Millisecond, combat.GrubSpit, 84},
	}
	for _, s := range steps {
		for clock.now < s.at {
			clock.now = min(clock.now+grubStep, s.at)
			g.Update(critter, area)
		}
		if s.at == 0 {
			g.Update(critter, area)
		}
		if g.Stage() != s.wantStage || !near(g.Pos, geom.Vec{X: s.wantX, Y: 48}) {
			t.Errorf("at %v: stage %v Pos %v, want %v at (%v, 48)", s.at, g.Stage(), g.Pos, s.wantStage, s.wantX)
		}
	}
}
