package world

import (
	"math"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// sparkleHall is a 96x192 room open from (16,16) to (80,176). The critter's
// feet start at (48,28), facing down, so a swing starts at (48,20) and goes
// straight down the hall unless an enemy within 40 px turns it.
var sparkleHall = []string{
	"######",
	"#....#",
	"#....#",
	"#....#",
	"#....#",
	"#....#",
	"#....#",
	"#....#",
	"#....#",
	"#....#",
	"#....#",
	"######",
}

// wand answers WithSparkle the way the Sparkle Wand does: every swing shoots.
var wand = WithSparkle(func() bool { return true })

// newSparkleScene returns a peaceful scene on picture with the critter's
// feet at (48,28) and objects in it, so every enemy is a sleeping dummy.
func newSparkleScene(t *testing.T, picture []string, opts []Option, objects ...string) *Scene {
	t.Helper()
	load := mapLoader(map[string][]byte{
		"hall": pictureMap(picture, append([]string{spawnAt(48, 28)}, objects...)...),
	})
	opts = append([]Option{WithEnemies([]combat.EnemyDef{slimeDef, beastDef}), WithPeaceful()}, opts...)
	s, err := NewScene(nil, load, "hall", opts...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s
}

// near reports whether a and b are within 1e-9 of each other on both axes.
func near(a, b geom.Vec) bool {
	return math.Abs(a.X-b.X) < 1e-9 && math.Abs(a.Y-b.Y) < 1e-9
}

// shootAndWait presses paw and stands for 1.5 s more, past the 64 ticks a
// sparkle can fly.
func shootAndWait(t *testing.T, s *Scene) {
	t.Helper()
	run(t, s, pawFrame)
	run(t, s, repeat(90, standFrame)...)
}

func TestScene_ASparkleHitsAnEnemyBeyondStickReachWithinItsRangeButNotPastItOrAWall(t *testing.T) {
	// A beast's hurt-box is 9.6 px square, centred 8 px above its feet. At
	// (48,100) it is centred 72 px below the swing's origin, past the stick
	// and the 40 px aim cone, and the sparkle's box touches it after 62 px.
	// At (48,150) it is out of reach: the sparkle ends 96 px down at y 116,
	// its box 5 px past that, and the hurt-box starts at y 137.2.
	walled := slices.Clone(sparkleHall)
	walled[4] = "######" // y 64 to 80, between the critter and the beast
	stick := WithSparkle(func() bool { return false })
	tests := []struct {
		name    string
		picture []string
		opt     Option
		beast   geom.Vec
		shoots  bool
		wantHP  int
	}{
		{"within range, beyond the stick", sparkleHall, wand, geom.Vec{X: 48, Y: 100}, true, 1},
		{"farther than the range", sparkleHall, wand, geom.Vec{X: 48, Y: 150}, true, 2},
		{"behind a wall", walled, wand, geom.Vec{X: 48, Y: 100}, true, 2},
		{"swinging a weapon that does not shoot", sparkleHall, stick, geom.Vec{X: 48, Y: 100}, false, 2},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := newSparkleScene(t, tc.picture, []Option{tc.opt}, enemyObject(2, tc.beast.X, tc.beast.Y, "thistle_beast"))
			beast := s.enemies[0]

			run(t, s, pawFrame)
			if !tc.shoots {
				if len(s.sparkles) != 0 {
					t.Fatalf("%d sparkles after the swing; want none", len(s.sparkles))
				}
			} else {
				// Launched at the swing's origin (48,20) heading down, and
				// 1.5 px on after its first tick at 90 px/s.
				wantPos, wantDir := geom.Vec{X: 48, Y: 21.5}, geom.Vec{Y: 1}
				if len(s.sparkles) != 1 || !near(s.sparkles[0].pos, wantPos) || !near(s.sparkles[0].dir, wantDir) {
					t.Fatalf("sparkles after the swing = %+v; want just one at %v heading %v", s.sparkles, wantPos, wantDir)
				}
			}
			run(t, s, repeat(90, standFrame)...)

			if beast.HP() != tc.wantHP {
				t.Errorf("beast has %d HP; want %d", beast.HP(), tc.wantHP)
			}
			if len(s.sparkles) != 0 {
				t.Errorf("%d sparkles still in flight after 1.5 s; want none", len(s.sparkles))
			}
		})
	}
}

func TestScene_OnePawPressWithTheWandHitsAnEnemyInsideTheSwingBoxOnlyOnce(t *testing.T) {
	// The beast at (48,44) has its hurt-box centred 16 px below the swing's
	// origin (48,20), inside the swing box for the whole swing.
	s := newSparkleScene(t, sparkleHall, []Option{wand}, enemyObject(2, 48, 44, "thistle_beast"))
	beast := s.enemies[0]

	shootAndWait(t, s)

	if beast.HP() != 1 || beast.Defeated() {
		t.Errorf("beast has %d HP, defeated %v; want 1 HP, hit once by the sparkle alone", beast.HP(), beast.Defeated())
	}
}

func TestScene_ASparkleHitsOnlyTheFirstEnemyOnItsLine(t *testing.T) {
	// Both beasts stand straight down the hall from the critter, hurt-boxes
	// centred 52 and 72 px below the swing's origin.
	s := newSparkleScene(t, sparkleHall, []Option{wand},
		enemyObject(2, 48, 80, "thistle_beast"), enemyObject(3, 48, 100, "thistle_beast"))
	near, far := s.enemies[0], s.enemies[1]

	shootAndWait(t, s)

	if near.HP() != 1 || far.HP() != 2 {
		t.Errorf("near beast has %d HP, far one %d; want 1 and 2, the sparkle spent on the first", near.HP(), far.HP())
	}
}

func TestScene_ASparkleDefeatIsReportedAndSoundsLikeASwingDefeat(t *testing.T) {
	// The one-HP slime at (48,100) is beyond stick reach, within sparkle
	// range.
	a := &recordingAudio{}
	var defeated []combat.EnemyDefeated
	s := newSparkleScene(t, sparkleHall, []Option{wand, WithAudio(a),
		WithEnemyDefeated(func(d combat.EnemyDefeated) { defeated = append(defeated, d) })},
		enemyObject(2, 48, 100, "sulky_slime"))

	shootAndWait(t, s)

	if want := []combat.EnemyDefeated{{EnemyID: "sulky_slime"}}; !slices.Equal(defeated, want) {
		t.Errorf("defeats reported = %+v; want %+v", defeated, want)
	}
	for _, sound := range []string{"hit_pop", "poof"} {
		if !slices.Contains(a.sounds, sound) {
			t.Errorf("sounds played = %v; want %q among them", a.sounds, sound)
		}
	}
}

func TestScene_EnteringAnotherMapLeavesNoSparkleInFlight(t *testing.T) {
	// The sparkle flies down a 192 px tall village from the swing's origin
	// (24,32), 64 ticks before it ends at y 128, while the critter walks
	// east from (24,40) into the warp at (64,32)-(80,48) once the 15-tick
	// swing is over. The meadow it warps to is as large, so a sparkle kept
	// across the warp would fly on there.
	meadowSpawn := `{"id": 1, "name": "from_village", "type": "player_spawn", "x": 192, "y": 320, "point": true}`
	load := mapLoader(map[string][]byte{
		"village": roomMap(6, 12, "village", villageStart+`,`+warpObject(2, 4, 2, "meadow", "from_village"), ``),
		"meadow":  roomMap(6, 12, "meadow", meadowSpawn, ``),
	})
	s, err := NewScene(nil, load, "village", wand)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	run(t, s, pawFrame)

	for range 100 {
		before := len(s.sparkles)
		run(t, s, walkFrame(geom.Vec{X: 1}))
		if s.mapName == "meadow" {
			if before != 1 || len(s.sparkles) != 0 {
				t.Fatalf("%d sparkles in flight before the warp and %d after; want 1 and none", before, len(s.sparkles))
			}
			return
		}
	}
	t.Fatalf("still on %q at %v after 100 ticks; want to have warped to the meadow", s.mapName, s.player.Pos)
}
