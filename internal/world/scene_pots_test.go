package world

import (
	"math/rand/v2"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// potBelow is a pot on the cell (16,48)-(32,64), straight below the critter's
// spawn at (24,40): walking down stops the critter's feet at y 48, and a
// swing down from the spawn touches it.
var potBelow = `,{"id": 2, "type": "pot", "x": 192, "y": 448, "point": true}`

// walkDown walks the critter down for 20 ticks, 24 px when nothing stops it.
func walkDown(t *testing.T, s *Scene) {
	t.Helper()
	run(t, s, repeat(20, walkFrame(geom.Vec{Y: 1}))...)
}

// newPotScene returns a scene on arena (from maps) with the critter on the
// spawn at (24,40) and pots dropping table, rolled with a seeded generator.
func newPotScene(t *testing.T, maps map[string][]byte, table []combat.Drop) *Scene {
	t.Helper()
	var rec dropRecorder
	s, err := NewScene(nil, mapsLoader(maps), "arena",
		WithPots(table), WithDrops(rand.New(rand.NewPCG(1, 0)), rec.picked))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s
}

func TestScene_APotStopsTheCritterUntilASwingBreaksIt(t *testing.T) {
	// No WithPots or WithDrops: the pot still blocks and breaks, and drops
	// nothing.
	load := mapsLoader(map[string][]byte{"arena": roomMap(6, 5, "arena", villageStart+potBelow, ``)})
	s, err := NewScene(nil, load, "arena")
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}

	walkDown(t, s)
	if y := s.player.Pos.Y; y != 48 {
		t.Fatalf("critter's feet at y %v after walking into the pot; want stopped at 48, the pot's top edge", y)
	}

	swingOnce(t, s)
	walkDown(t, s)

	if y := s.player.Pos.Y; y <= 60 {
		t.Errorf("critter's feet at y %v after the pot broke and it walked on down; want past the pot's cell", y)
	}
	if len(s.drops) != 0 {
		t.Errorf("drops from a pot without WithPots = %+v; want none", s.drops)
	}
}

func TestScene_ABrokenPotLeavesItsDropsOnceAndAHeartFromItHeals(t *testing.T) {
	s := newPotScene(t, map[string][]byte{"arena": roomMap(6, 5, "arena", villageStart+potBelow, ``)},
		[]combat.Drop{{Item: "heart", Chance: 1}})
	if !s.health.Hit(1) {
		t.Fatal("the critter could not be hurt before the test")
	}

	swingOnce(t, s)
	swingOnce(t, s) // at the broken pot
	want := []groundDrop{{itemID: "heart", pos: geom.Vec{X: 24, Y: 56}}}
	if !slices.Equal(s.drops, want) {
		t.Fatalf("drops after two swings at the pot = %+v; want one heart at the pot's centre, %+v", s.drops, want)
	}

	walkDown(t, s)

	if got := s.health.Petals(); got != 3 {
		t.Errorf("petals after walking over the pot's heart = %d; want 3", got)
	}
	if len(s.drops) != 0 {
		t.Errorf("drops after walking over the heart = %+v; want none", s.drops)
	}
}

func TestScene_ABrokenPotIsWholeAndSolidAgainAfterWarpingAwayAndBack(t *testing.T) {
	// The arena has a warp to the house over (80,32)-(96,48), east of the
	// spawn, and a from_house spawn at (64,40). The house's from_arena spawn
	// is at (40,40) and its warp back over (0,32)-(16,48).
	maps := map[string][]byte{
		"arena": roomMap(6, 5, "arena", villageStart+potBelow+`,`+warpObject(3, 5, 2, "house", "from_arena")+
			`,{"id": 4, "name": "from_house", "type": "player_spawn", "x": 512, "y": 320, "point": true}`, ``),
		"house": roomMap(6, 4, "house",
			`{"id": 1, "name": "from_arena", "type": "player_spawn", "x": 320, "y": 320, "point": true},`+
				warpObject(2, 0, 2, "arena", "from_house"), ``),
	}
	s := newPotScene(t, maps, nil)
	swingOnce(t, s)

	updateUntilMap(t, s, "house", walkFrame(geom.Vec{X: 1}))
	updateUntilMap(t, s, "arena", walkFrame(geom.Vec{X: -1}))
	walkWestTo(t, s, 24)
	walkDown(t, s)

	if y := s.player.Pos.Y; y != 48 {
		t.Errorf("critter's feet at y %v walking down into the pot after coming back; want stopped at 48 by the whole pot", y)
	}
}
