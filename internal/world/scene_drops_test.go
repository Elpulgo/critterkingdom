package world

import (
	"math/rand/v2"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// dropRecorder is the session side of WithDrops: it records every item id
// handed to the picked sink.
type dropRecorder struct {
	got []string
}

func (r *dropRecorder) picked(itemID string) { r.got = append(r.got, itemID) }

// newDropScene returns a peaceful scene on arena (from maps) with the critter
// on the spawn at (24,40) facing down, a sleeping slime that always drops
// item, a seeded drop generator, the recorder rec as the picked sink and
// audio a.
func newDropScene(t *testing.T, maps map[string][]byte, item string, rec *dropRecorder, a Audio) *Scene {
	t.Helper()
	def := slimeDef
	def.Drops = []combat.Drop{{Item: item, Chance: 1}}
	s, err := NewScene(nil, mapsLoader(maps), "arena",
		WithEnemies([]combat.EnemyDef{def}), WithPeaceful(), WithAudio(a),
		WithDrops(rand.New(rand.NewPCG(1, 0)), rec.picked))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s
}

// slimeBelow is a slime at (24,56), 16 px below the critter's spawn: a swing
// down defeats it, and the drop it leaves is out of pickup reach until the
// critter walks down.
var slimeBelow = `,` + enemyObject(2, 24, 56, "sulky_slime")

// defeatSlimeBelow swings once at the slime below the critter and checks it
// left exactly one item at (24,56).
func defeatSlimeBelow(t *testing.T, s *Scene, item string) {
	t.Helper()
	swingOnce(t, s)
	want := []groundDrop{{itemID: item, pos: geom.Vec{X: 24, Y: 56}}}
	if !slices.Equal(s.drops, want) {
		t.Fatalf("drops after the swing defeated the slime = %+v; want %+v", s.drops, want)
	}
}

// walkOverSlimeSpot walks the critter 24 px down, over (24,56), and back up.
func walkOverSlimeSpot(t *testing.T, s *Scene) {
	t.Helper()
	run(t, s, repeat(20, walkFrame(geom.Vec{Y: 1}))...)
	run(t, s, repeat(20, walkFrame(geom.Vec{Y: -1}))...)
}

func TestScene_AHeartADefeatedSlimeLeavesRestoresOnePetalUpToTheMaximumAndIsUsedUp(t *testing.T) {
	tests := []struct {
		name        string
		startPetals int
		wantPetals  int
	}{
		{"hurt critter heals one petal", 2, 3},
		{"critter at full petals stays at the maximum", 3, 3},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var rec dropRecorder
			var a recordingAudio
			s := newDropScene(t, map[string][]byte{"arena": roomMap(6, 5, "arena", villageStart+slimeBelow, ``)}, "heart", &rec, &a)
			if lost := 3 - tt.startPetals; lost > 0 && !s.health.Hit(lost) {
				t.Fatal("the critter could not be hurt before the test")
			}
			defeatSlimeBelow(t, s, "heart")

			walkOverSlimeSpot(t, s)

			if got := s.health.Petals(); got != tt.wantPetals {
				t.Errorf("petals after walking over the heart = %d; want %d", got, tt.wantPetals)
			}
			if len(s.drops) != 0 {
				t.Errorf("drops after walking over the heart = %+v; want none, the heart is used up", s.drops)
			}
			if n := countOf(a.sounds, "heart_pickup"); n != 1 {
				t.Errorf("heart_pickup played %d times (sounds %v); want once", n, a.sounds)
			}
			if len(rec.got) != 0 {
				t.Errorf("picked sink got %v; want nothing, a heart is no inventory item", rec.got)
			}
		})
	}
}

func TestScene_ASnackDropWalkedOverIsReportedOnceAndNeverHeals(t *testing.T) {
	var rec dropRecorder
	var a recordingAudio
	s := newDropScene(t, map[string][]byte{"arena": roomMap(6, 5, "arena", villageStart+slimeBelow, ``)}, "berry", &rec, &a)
	if !s.health.Hit(1) {
		t.Fatal("the critter could not be hurt before the test")
	}
	defeatSlimeBelow(t, s, "berry")

	walkOverSlimeSpot(t, s)
	walkOverSlimeSpot(t, s)

	if !slices.Equal(rec.got, []string{"berry"}) {
		t.Errorf("picked sink got %v; want [berry], once", rec.got)
	}
	if got := s.health.Petals(); got != 2 {
		t.Errorf("petals after picking up the berry = %d; want 2, a berry does not heal", got)
	}
	if n := countOf(a.sounds, "pickup"); n != 1 {
		t.Errorf("pickup played %d times (sounds %v); want once", n, a.sounds)
	}
	if len(s.drops) != 0 {
		t.Errorf("drops after walking over the berry = %+v; want none", s.drops)
	}
}

func TestScene_ADroppedHeartIsGoneAfterWarpingAwayAndBack(t *testing.T) {
	// The arena has a warp to the house over (80,32)-(96,48), east of the
	// spawn, and a from_house spawn at (64,40). The house's from_arena spawn
	// is at (40,40) and its warp back over (0,32)-(16,48).
	maps := map[string][]byte{
		"arena": roomMap(6, 5, "arena", villageStart+slimeBelow+`,`+warpObject(3, 5, 2, "house", "from_arena")+
			`,{"id": 4, "name": "from_house", "type": "player_spawn", "x": 512, "y": 320, "point": true}`, ``),
		"house": roomMap(6, 4, "house",
			`{"id": 1, "name": "from_arena", "type": "player_spawn", "x": 320, "y": 320, "point": true},`+
				warpObject(2, 0, 2, "arena", "from_house"), ``),
	}
	var rec dropRecorder
	var a recordingAudio
	s := newDropScene(t, maps, "heart", &rec, &a)
	if !s.health.Hit(1) {
		t.Fatal("the critter could not be hurt before the test")
	}
	defeatSlimeBelow(t, s, "heart")

	updateUntilMap(t, s, "house", walkFrame(geom.Vec{X: 1}))
	updateUntilMap(t, s, "arena", walkFrame(geom.Vec{X: -1}))
	walkWestTo(t, s, 24)
	walkOverSlimeSpot(t, s)

	if len(s.drops) != 0 {
		t.Errorf("drops back on the arena = %+v; want none, they are left behind on leaving the map", s.drops)
	}
	if got := s.health.Petals(); got != 2 {
		t.Errorf("petals after walking over the heart's old spot = %d; want 2, no heart lies there any more", got)
	}
}

// countOf returns how many times name is in names.
func countOf(names []string, name string) int {
	n := 0
	for _, s := range names {
		if s == name {
			n++
		}
	}
	return n
}
