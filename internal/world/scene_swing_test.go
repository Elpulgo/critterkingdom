package world

import (
	"math"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// beastDef is a Thistle Beast as in enemies.json: it takes two hits.
var beastDef = combat.EnemyDef{
	ID:               "thistle_beast",
	Behaviour:        combat.BehaviourCharge,
	HP:               2,
	Damage:           1,
	Speed:            60,
	TelegraphSeconds: 0.8,
}

// newDummyScene returns a peaceful scene on a 96 by 80 arena with the critter
// on the spawn at (24,40) facing down, and objects beside it. Every enemy is
// asleep, a test dummy that stands still and never hurts the critter.
func newDummyScene(t *testing.T, objects string) *Scene {
	t.Helper()
	load := mapsLoader(map[string][]byte{
		"arena": roomMap(6, 5, "arena", villageStart+objects, ``),
	})
	s, err := NewScene(nil, load, "arena", WithEnemies([]combat.EnemyDef{slimeDef, beastDef}), WithPeaceful())
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s
}

// swingOnce presses paw and stands for 20 more ticks, past the 15 ticks a
// swing lasts, and returns how many interactions started.
func swingOnce(t *testing.T, s *Scene) int {
	t.Helper()
	return run(t, s, append([]engine.Frame{pawFrame}, repeat(20, standFrame)...)...)
}

func TestScene_PawWithAVillagerInFrontTalksAndAnEnemyInSwingReachKeepsItsHP(t *testing.T) {
	// Grandma stands 20 px in front of the critter at world (24,60). The
	// slime at (34,52) has its hurt-box (29.2,39.2)-(38.8,48.8) inside the
	// box a swing down would hit, (13,28)-(35,50).
	s := newDummyScene(t, `,`+pointNPC(2, "grandma_hedgehog", 192, 480)+`,`+enemyObject(3, 34, 52, "sulky_slime"))
	slime := s.enemies[0]

	started := run(t, s, pawFrame)
	swung := s.player.Swinging()
	started += run(t, s, repeat(20, standFrame)...)

	if started != 1 {
		t.Errorf("%d interactions started; want exactly one, with grandma", started)
	}
	if swung {
		t.Errorf("paw started a swing; want talking to grandma to win over swinging")
	}
	if slime.HP() != 1 || slime.Defeated() {
		t.Errorf("slime has %d HP, defeated %v; want 1 HP, not hit", slime.HP(), slime.Defeated())
	}
}

func TestScene_AVillagerInTheSwingIsNeverHitWhileAnEnemyBesideItIs(t *testing.T) {
	// The swing goes straight down at the slime at (24,56), whose hurt-box
	// centre (24,48) is 16 px below the swing's origin (24,32), and hits the
	// box (13,28)-(35,50). The baker stands inside that box at world (34,40),
	// straight beside the critter and so outside the interact cone.
	s := newDummyScene(t, `,`+pointNPC(2, "baker_badger", 272, 320)+`,`+enemyObject(3, 24, 56, "sulky_slime"))
	slime := s.enemies[0]

	started := swingOnce(t, s)

	if started != 0 {
		t.Errorf("%d interactions started; want none with the baker beside the critter", started)
	}
	want := []villager{{"baker_badger", geom.Vec{X: 34, Y: 40}}}
	if got := villagersOf(s); !slices.Equal(got, want) {
		t.Errorf("villagers after the swing = %+v; want %+v, untouched", got, want)
	}
	if !slime.Defeated() {
		t.Errorf("slime has %d HP and is not defeated; want the swing to hit it", slime.HP())
	}
}

func TestScene_EachSwingHitsAnEnemyOnceSoItTakesAsManySwingsAsItHasHP(t *testing.T) {
	// The enemy sleeps at (24,56), its hurt-box (19.2,43.2)-(28.8,52.8)
	// inside the swing box (13,28)-(35,50) for all 15 ticks of every swing.
	tests := []struct {
		name  string
		enemy string
		hp    int
	}{
		{"one-HP slime", "sulky_slime", 1},
		{"two-HP beast", "thistle_beast", 2},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := newDummyScene(t, `,`+enemyObject(2, 24, 56, tc.enemy))
			e := s.enemies[0]

			for swings := 1; swings <= tc.hp; swings++ {
				swingOnce(t, s)
				wantHP := tc.hp - swings
				if e.HP() != wantHP || e.Defeated() != (wantHP == 0) {
					t.Fatalf("after %d swings: %d HP, defeated %v; want %d HP, defeated %v",
						swings, e.HP(), e.Defeated(), wantHP, wantHP == 0)
				}
			}
		})
	}
}

func TestScene_ATwoHPEnemyIsCalmedByOneSturdyStickSwingAndByTwoWithoutIt(t *testing.T) {
	// The beast sleeps at (24,56), its hurt-box inside the swing box
	// (13,28)-(35,50) for all 15 ticks of every swing.
	sturdyStick := WithSwingDamage(func() int { return 2 })
	tests := []struct {
		name       string
		opts       []Option
		wantSwings int
	}{
		{"with the Sturdy Stick", []Option{sturdyStick}, 1},
		{"without a swing damage", nil, 2},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			load := mapsLoader(map[string][]byte{
				"arena": roomMap(6, 5, "arena", villageStart+`,`+enemyObject(2, 24, 56, "thistle_beast"), ``),
			})
			opts := append([]Option{WithEnemies([]combat.EnemyDef{beastDef}), WithPeaceful()}, tc.opts...)
			s, err := NewScene(nil, load, "arena", opts...)
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}
			beast := s.enemies[0]

			swings := 0
			for !beast.Defeated() && swings < 3 {
				swingOnce(t, s)
				swings++
			}
			if !beast.Defeated() || swings != tc.wantSwings {
				t.Errorf("beast defeated %v after %d swings; want calmed by swing %d", beast.Defeated(), swings, tc.wantSwings)
			}
		})
	}
}

func TestScene_ASwingTurnsTowardALiveEnemyInsideTheAimConeAndOtherwiseGoesStraightAhead(t *testing.T) {
	// The swing starts at (24,32), 8 px above the critter's feet, facing
	// down. A slime at (36,58) has its hurt-box centre at (36,50), 12 px
	// right and 18 px down: 33.7 degrees off the facing, inside the 45 degree
	// cone. A slime at (50,40) has it at (50,32), straight beside the critter.
	tests := []struct {
		name    string
		slime   geom.Vec
		defeat  bool
		wantDir geom.Vec
	}{
		// (12,18) / sqrt(468).
		{"live enemy in the cone", geom.Vec{X: 36, Y: 58}, false, geom.Vec{X: 0.5547, Y: 0.8321}},
		{"enemy outside the cone", geom.Vec{X: 50, Y: 40}, false, geom.Vec{Y: 1}},
		{"defeated enemy in the cone", geom.Vec{X: 36, Y: 58}, true, geom.Vec{Y: 1}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := newDummyScene(t, `,`+enemyObject(2, tc.slime.X, tc.slime.Y, "sulky_slime"))
			if tc.defeat && !s.enemies[0].Hit(1) {
				t.Fatal("the slime was not hit")
			}

			run(t, s, pawFrame)

			got := s.player.SwingDir()
			if !s.player.Swinging() || math.Abs(got.X-tc.wantDir.X) > 1e-4 || math.Abs(got.Y-tc.wantDir.Y) > 1e-4 {
				t.Errorf("swinging %v along %v; want a swing along %v", s.player.Swinging(), got, tc.wantDir)
			}
			if s.player.Facing != entity.FacingDown {
				t.Errorf("critter faces %s; want down, the larger part of the swing", s.player.Facing)
			}
		})
	}
}

// swingsIn updates s with each of frames in turn and returns how many swings
// and how many interactions started during them.
func swingsIn(t *testing.T, s *Scene, frames ...engine.Frame) (swings, started int) {
	t.Helper()
	for _, f := range frames {
		was := s.player.Swinging()
		started += run(t, s, f)
		if s.player.Swinging() && !was {
			swings++
		}
	}
	return swings, started
}

func TestScene_TappingAnEnemyWalksTheCritterToItAndSwingsUntilItIsDefeated(t *testing.T) {
	// The beast sleeps at (80,40) across the arena from the critter at
	// (24,40); the pointer is held on it at (80,32) from the first tick, when
	// the camera is still at 0,0. Its hurt-box (75.2,27.2)-(84.8,36.8) is in
	// reach of a swing to the right once that swing's box, from x-4 to x+18,
	// gets there: from x 57.2, reached after 28 ticks of 1.2 px at x 57.6.
	s := newDummyScene(t, `,`+enemyObject(2, 80, 40, "thistle_beast"))
	beast := s.enemies[0]

	swings, _ := swingsIn(t, s, repeat(150, pointFrame(true, geom.Vec{X: 80, Y: 32}))...)

	if !beast.Defeated() || swings != 2 {
		t.Errorf("beast defeated %v after %d swings; want defeated by exactly 2", beast.Defeated(), swings)
	}
	if x := s.player.Pos.X; x < 57.2 || x > 58.4 {
		t.Errorf("critter at %v; want it stopped where the beast came in reach, x 57.6, not walked on to the pointer", s.player.Pos)
	}
}

func TestScene_SteeringAwayAfterTappingAnEnemyStopsTheWalkAndStartsNoSwing(t *testing.T) {
	// The beast sleeps at (80,40), tapped at (80,32); the critter at (24,40)
	// would have it in swing reach from x 57.2. (24,72) is far from the
	// beast's tap box (68,20)-(92,44).
	release := pointFrame(false, geom.Vec{})
	tests := []struct {
		name string
		then []engine.Frame
	}{
		{"stick", slices.Concat(repeat(10, walkFrame(geom.Vec{X: -1})), repeat(120, standFrame))},
		{"press elsewhere", repeat(120, pointFrame(true, geom.Vec{X: 24, Y: 72}))},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := newDummyScene(t, `,`+enemyObject(2, 80, 40, "thistle_beast"))
			beast := s.enemies[0]

			swings, _ := swingsIn(t, s, slices.Concat([]engine.Frame{pointFrame(true, geom.Vec{X: 80, Y: 32}), release}, tc.then)...)

			if swings != 0 || beast.HP() != 2 {
				t.Errorf("%d swings, beast has %d HP; want no swing and 2 HP", swings, beast.HP())
			}
			if x := s.player.Pos.X; x >= 57.2 {
				t.Errorf("critter at %v; want it never walked on into reach of the beast", s.player.Pos)
			}
		})
	}
}

func TestScene_APressOnAVillagerOverlappingAnEnemyTalksToTheVillagerAndLeavesTheEnemy(t *testing.T) {
	// Grandma stands at world (80,40), her tap box (70,16)-(90,42). The beast
	// sleeps at (80,44), its sprite box grown by 4 px (68,24)-(92,48). The
	// press at (80,36) is inside both.
	s := newDummyScene(t, `,`+pointNPC(2, "grandma_hedgehog", 640, 320)+`,`+enemyObject(3, 80, 44, "thistle_beast"))
	beast := s.enemies[0]

	swings, started := swingsIn(t, s, repeat(120, pointFrame(true, geom.Vec{X: 80, Y: 36}))...)

	if started != 1 {
		t.Errorf("%d interactions started; want exactly one, with grandma", started)
	}
	if swings != 0 || beast.HP() != 2 {
		t.Errorf("%d swings, beast has %d HP; want no swing and 2 HP", swings, beast.HP())
	}
}
