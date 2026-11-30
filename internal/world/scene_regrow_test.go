package world

import (
	"math"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The field is 10x4 tiles, 160x64 world pixels, with the start spawn at
// (24,40). A slime at (114,40) stands 90 px from the critter's feet, inside
// fightRange; one at (144,40) stands 120 px away, outside it. Both are far
// outside the slime's 48 px notice range, so they stay where they are.
func fieldMap(objects ...string) map[string][]byte {
	return map[string][]byte{"field": roomMap(10, 4, "field", strings.Join(append([]string{villageStart}, objects...), ","), ``)}
}

// newFieldScene starts a scene with opts on the field with the given objects
// added to its objects layer.
func newFieldScene(t *testing.T, opts []Option, objects ...string) *Scene {
	t.Helper()
	s, err := NewScene(nil, mapsLoader(fieldMap(objects...)), "field", append([]Option{WithEnemies([]combat.EnemyDef{slimeDef})}, opts...)...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s
}

// hurtOnce takes one petal from the critter as a hazard's hit would, so the
// fight cooldown starts now.
func hurtOnce(t *testing.T, s *Scene) {
	t.Helper()
	before := s.health.Petals()
	s.hurtCritter(1)
	if got := s.health.Petals(); got != before-1 {
		t.Fatalf("petals after a hit of 1 from %d = %d; want %d", before, got, before-1)
	}
}

// standFor updates s with the critter standing still for the given seconds of
// game time, at 60 ticks per second.
func standFor(t *testing.T, s *Scene, seconds float64) {
	t.Helper()
	update(t, s, standFrame, int(math.Round(seconds*60)))
}

// checkPetals fails when the critter does not have want petals, saying when.
func checkPetals(t *testing.T, s *Scene, when string, want int) {
	t.Helper()
	if got := s.health.Petals(); got != want {
		t.Errorf("%s: %d of %d petals; want %d", when, got, s.health.Max(), want)
	}
}

func TestScene_AHurtCritterOutOfAFightRegrowsAPetalTwentySecondsAfterTheFightCooldownUpToItsMaximum(t *testing.T) {
	s := newFieldScene(t, nil)
	hurtOnce(t, s)

	standFor(t, s, 24.5)
	checkPetals(t, s, "24.5 s after the hit, inside the 5 s cooldown plus 20 s", 2)
	standFor(t, s, 0.5)
	checkPetals(t, s, "25 s after the hit", 3)
	standFor(t, s, 60)
	checkPetals(t, s, "85 s after the hit", 3)
}

// The hall is 20x4 tiles, 320x64 world pixels: the den's west part, wall and
// door (see denObjects), with the locking room "hall" stretched to the east
// edge, x 80-320, and one slime in its far corner at (304,16), more than
// 190 px from the critter once it is through the door, well outside
// fightRange.
const hallObjects = `
	{"id": 1, "name": "start", "type": "player_spawn", "x": 448, "y": 352, "point": true},
	{"id": 2, "name": "hall", "type": "room", "x": 640, "y": 0, "width": 1920, "height": 512,
		"properties": [{"name": "locks_doors", "type": "bool", "value": true}]},
	{"id": 3, "type": "room_door", "x": 640, "y": 256, "width": 128, "height": 128,
		"properties": [{"name": "room", "type": "string", "value": "hall"}]}`

func TestScene_AHurtCritterInAFightRegrowsNoPetal(t *testing.T) {
	tests := []struct {
		name  string
		start func(t *testing.T) *Scene
	}{
		{"an awake slime 90 px away", func(t *testing.T) *Scene {
			return newFieldScene(t, nil, enemyObject(2, 114, 40, "sulky_slime"))
		}},
		{"a fighting Grub on the map", func(t *testing.T) *Scene {
			// Starting at (200,48), 164 px from the Grub and past its notice
			// range and the reach of its blobs, nothing can hurt the critter.
			s, _ := newGrubRoomScene(t, WithStartAt(geom.Vec{X: 200, Y: 48}))
			return s
		}},
		{"standing in a locked room", func(t *testing.T) *Scene {
			load := mapsLoader(map[string][]byte{
				"hall": roomMap(20, 4, "hall", hallObjects+`,`+enemyObject(4, 304, 16, "sulky_slime"), denWalls),
			})
			s, err := NewScene(nil, load, "hall", WithEnemies([]combat.EnemyDef{slimeDef}))
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}
			walkIntoDen(t, s)
			return s
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := tt.start(t)
			hurtOnce(t, s)

			standFor(t, s, 60)

			checkPetals(t, s, "60 s after the hit", 2)
		})
	}
}

func TestScene_AHurtCritterRegrowsBesideWhatIsNoFight(t *testing.T) {
	tests := []struct {
		name  string
		start func(t *testing.T) *Scene
	}{
		{"an awake slime 120 px away", func(t *testing.T) *Scene {
			return newFieldScene(t, nil, enemyObject(2, 144, 40, "sulky_slime"))
		}},
		{"a sleeping slime next to the critter in Peaceful mode", func(t *testing.T) *Scene {
			return newFieldScene(t, []Option{WithPeaceful()}, enemyObject(2, 33, 40, "sulky_slime"))
		}},
		{"a hungry Grub", func(t *testing.T) *Scene {
			s, _ := newGrubRoomScene(t, WithPeaceful())
			return s
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := tt.start(t)
			hurtOnce(t, s)

			standFor(t, s, 30)

			checkPetals(t, s, "30 s after the hit", 3)
		})
	}
}

func TestScene_RegrowthResumesWhereItStoppedOnceTheLastNearbyEnemyIsDefeated(t *testing.T) {
	s := newFieldScene(t, nil, enemyObject(2, 144, 40, "sulky_slime"))
	hurtOnce(t, s)
	// 5 s of cooldown, then 10 s counted toward the next petal.
	standFor(t, s, 15)

	// Step to 90 px from the slime: a fight, however long it lasts.
	s.player.Place(geom.Vec{X: 54, Y: 40})
	standFor(t, s, 30)
	checkPetals(t, s, "after 30 s 90 px from an awake slime", 2)

	// Walk up to the slime and defeat it: it runs off for a second, still
	// within fightRange, which is no fight either.
	s.player.Place(geom.Vec{X: 134, Y: 40})
	slime := s.enemies[0]
	if !slime.Hit(1) || !slime.Defeated() {
		t.Fatal("the slime was not defeated by a hit of 1")
	}
	standFor(t, s, 9.5)
	checkPetals(t, s, "9.5 s after the slime's defeat, 19.5 s out of a fight in all", 2)
	standFor(t, s, 1)
	checkPetals(t, s, "10.5 s after the slime's defeat, 20.5 s out of a fight in all", 3)
}
