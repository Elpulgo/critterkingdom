package world

import (
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/session"
)

// bossObject returns a boss object of the boss bossID standing at the world
// pixel x, y.
func bossObject(id int, x, y float64, bossID string) string {
	return fmt.Sprintf(`{"id": %d, "type": "boss", "x": %v, "y": %v, "point": true,
		"properties": [{"name": "boss", "type": "string", "value": %q}]}`,
		id, x*8, y*8, bossID)
}

// The Grub room is 20x5 tiles, 320x80 world pixels. The Grub stands at
// (36,48) with a wall over the whole column x 48..64 just east of it, so a
// roll toward a critter east of the wall at the same height stops at once.
// The start spawn at (128,48) is 92 px from the Grub, inside its notice
// range, and from_village at (200,48) is past the reach of its blobs, which
// fly 135 px from the middle of its body. A warp over the tile
// (304,0)-(320,16) leads to the village, whose warp leads back to start.
var grubRoom = mapsLoader(map[string][]byte{
	"grubroom": roomMap(20, 5, "grubroom", strings.Join([]string{
		`{"id": 1, "name": "start", "type": "player_spawn", "x": 1024, "y": 384, "point": true}`,
		`{"id": 2, "name": "from_village", "type": "player_spawn", "x": 1600, "y": 384, "point": true}`,
		bossObject(3, 36, 48, "grumbling_grub"),
		warpObject(4, 19, 0, "village", "start"),
	}, ","), `{"id": 5, "x": 384, "y": 0, "width": 128, "height": 640}`),
	"village": roomMap(6, 4, "village", villageStart+`,`+warpObject(2, 4, 2, "grubroom", "start"), ``),
})

// grubStart is where the Grub of the Grub room stands.
var grubStart = geom.Vec{X: 36, Y: 48}

// newGrubRoomScene starts a scene on the Grub room with opts and records
// every befriended boss it reports.
func newGrubRoomScene(t *testing.T, opts ...Option) (*Scene, *[]BossBefriended) {
	t.Helper()
	var befriended []BossBefriended
	opts = append(opts, WithBossBefriended(func(b BossBefriended) {
		befriended = append(befriended, b)
	}))
	s, err := NewScene(nil, grubRoom, "grubroom", opts...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s, &befriended
}

// hitInSulks updates the scene of the Grub room with the critter walked out
// of the Grub's reach east of the wall, and hits the Grub once in each of
// its next n sulks.
func hitInSulks(t *testing.T, s *Scene, n int) {
	t.Helper()
	walkEastTo(t, s, 200)
	hits := 0
	for tick := 0; tick < 3000 && hits < n; tick++ {
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if s.Boss().Stage() != combat.GrubSulk {
			continue
		}
		if !s.Boss().Hit(1) {
			t.Fatalf("hit %d, in a sulk at %v: Hit(1) = false; want it to land", hits+1, s.now())
		}
		hits++
	}
	if hits != n {
		t.Fatalf("%d hits landed in 3000 ticks; want %d, one per sulk", hits, n)
	}
}

// pawBesideTheGrub places the critter 16 px below the Grub's feet, inside
// entity.InteractReach, and presses paw once.
func pawBesideTheGrub(t *testing.T, s *Scene) {
	t.Helper()
	s.player.Place(s.Boss().Pos.Add(geom.Vec{Y: 16}))
	if err := s.Update(pawFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

func TestScene_TheGrubTakesNoPetalDuringItsRollWindUpAndOneWhenTheRollReachesTheCritter(t *testing.T) {
	// The critter stands on the spawn at (24,40); the Grub at (36,40) is so
	// close that its hurt-box already overlaps the critter's while it winds
	// up, and its roll goes straight over the critter toward the west edge.
	load := mapsLoader(map[string][]byte{
		"arena": roomMap(8, 4, "arena", villageStart+`,`+bossObject(2, 36, 40, "grumbling_grub"), ``),
	})
	s, err := NewScene(nil, load, "arena")
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}

	// The Grub notices the critter on tick 1, at 1/60 s, so its 1 s roll
	// wind-up ends at 61/60 s, tick 61. Tick 60 is the last step short of it.
	for tick := 1; tick <= 60; tick++ {
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if got := s.health.Petals(); got != 3 {
			t.Fatalf("tick %d, %v into the game, Grub %v: %d petals; want 3, no hit during the wind-up", tick, s.now(), s.Boss().Stage(), got)
		}
	}
	// The roll stops at the west edge within half a second and a 1 s spit
	// wind-up follows, so by tick 140 the Grub has done nothing else that
	// hurts.
	var hurtIn combat.GrubStage
	for tick := 61; tick <= 140; tick++ {
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if hurtIn == combat.GrubIdle && s.health.Petals() < 3 {
			hurtIn = s.Boss().Stage()
		}
	}
	if got := s.health.Petals(); got != 2 {
		t.Errorf("after the roll: %d petals; want 2, exactly one petal lost", got)
	}
	if hurtIn != combat.GrubRoll {
		t.Errorf("the petal was lost while the Grub was in %v; want GrubRoll", hurtIn)
	}
}

func TestScene_TheGrubIsBeatenByOneHitInEachOfFiveSulksAndBefriendedByAPaw(t *testing.T) {
	s, befriended := newGrubRoomScene(t)
	if left, total, ok := s.BossStars(); left != 5 || total != 5 || !ok {
		t.Fatalf("BossStars at the start = %d, %d, %v; want 5, 5, true", left, total, ok)
	}

	hitInSulks(t, s, 1)
	if left, total, ok := s.BossStars(); left != 4 || total != 5 || !ok {
		t.Errorf("BossStars after one hit = %d, %d, %v; want 4, 5, true", left, total, ok)
	}
	hitInSulks(t, s, 4)

	g := s.Boss()
	if !g.Hungry() || g.Stars() != 0 {
		t.Fatalf("after five hits: hungry %v with %d stars; want hungry with 0", g.Hungry(), g.Stars())
	}
	if _, _, ok := s.BossStars(); ok {
		t.Error("BossStars ok for a hungry Grub; want the star row gone")
	}
	if got := s.health.Petals(); got != 3 {
		t.Fatalf("critter has %d petals; want 3, it stayed out of the Grub's reach", got)
	}

	// The critter is still east of the wall, far out of reach.
	if err := s.Update(pawFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}
	if len(*befriended) != 0 || g.Friend() {
		t.Fatalf("befriended %v after a paw %v from the Grub; want none, it is out of reach", *befriended, g.Pos.Sub(s.player.Pos).Len())
	}

	pawBesideTheGrub(t, s)
	for range 30 {
		if err := s.Update(pawFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}
	want := []BossBefriended{{Boss: "grumbling_grub", Sticker: "grumbling_grub"}}
	if len(*befriended) != 1 || (*befriended)[0] != want[0] {
		t.Errorf("befriended %v after 31 paw presses beside the Grub; want %v, reported once", *befriended, want)
	}
	if !g.Friend() {
		t.Error("the fed Grub is not a friend")
	}
	if _, _, ok := s.BossStars(); ok {
		t.Error("BossStars ok for a befriended Grub; want the star row gone")
	}
}

func TestScene_PawBesideAGrubThatStillHasStarsSwingsAndDoesNotFeedIt(t *testing.T) {
	s, befriended := newGrubRoomScene(t)

	pawBesideTheGrub(t, s)

	if len(*befriended) != 0 {
		t.Errorf("befriended %v; want none, the Grub still has its stars", *befriended)
	}
	if g := s.Boss(); g.Friend() || g.Hungry() || g.Stars() != 5 {
		t.Errorf("Grub after the paw: friend %v, hungry %v, %d stars; want neither, with 5", g.Friend(), g.Hungry(), g.Stars())
	}
	if !s.player.Swinging() {
		t.Error("the critter did not swing; want the paw to swing as without a Grub")
	}
}

func TestScene_AStickSwingTakesAStarFromASulkingGrubAndNoneOnceTheSulkIsOver(t *testing.T) {
	s, _ := newGrubRoomScene(t)
	walkEastTo(t, s, 200)
	for tick := 0; s.Boss().Stage() != combat.GrubSulk; tick++ {
		if tick == 1000 {
			t.Fatalf("no sulk in 1000 ticks; the Grub is in %v", s.Boss().Stage())
		}
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}
	// The critter turns up with its feet 14 px below the Grub's. A swing up
	// starts 8 px above its feet and hits the box 12 px above to 10 px below
	// the Grub's feet, which overlaps the Grub's hurt-box, from 25.6 px to
	// 6.4 px above its feet.
	s.player.Place(s.Boss().Pos.Add(geom.Vec{Y: 15.2}))
	if err := s.Update(walkFrame(geom.Vec{Y: -1})); err != nil {
		t.Fatalf("Update: %v", err)
	}
	swingOnce(t, s)
	if got, stage := s.Boss().Stars(), s.Boss().Stage(); got != 4 || stage != combat.GrubRollWindUp {
		t.Fatalf("after a swing in the sulk: %d stars, %v; want 4, the sulk ended by a roll wind-up", got, stage)
	}

	// The next swing, 21 ticks later, falls in the 1 s roll wind-up.
	swingOnce(t, s)
	if got := s.Boss().Stars(); got != 4 {
		t.Errorf("after a swing in the roll wind-up: %d stars; want 4, no hit outside the sulk", got)
	}
}

func TestScene_ASturdyStickSwingStillTakesExactlyOneStarFromASulkingGrub(t *testing.T) {
	s, _ := newGrubRoomScene(t, WithSwingDamage(func() int { return 2 }))
	walkEastTo(t, s, 200)
	for tick := 0; s.Boss().Stage() != combat.GrubSulk; tick++ {
		if tick == 1000 {
			t.Fatalf("no sulk in 1000 ticks; the Grub is in %v", s.Boss().Stage())
		}
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}
	// As in the stick test: the critter turns up 15.2 px below the Grub's
	// feet, so the swing up overlaps its hurt-box.
	s.player.Place(s.Boss().Pos.Add(geom.Vec{Y: 15.2}))
	if err := s.Update(walkFrame(geom.Vec{Y: -1})); err != nil {
		t.Fatalf("Update: %v", err)
	}
	swingOnce(t, s)
	if got := s.Boss().Stars(); got != 4 {
		t.Errorf("after a Sturdy Stick swing in the sulk: %d stars; want 4, one star per hit whatever the weapon", got)
	}
}

func TestScene_ANapPutsTheGrubBackToFiveStarsAtItsMarker(t *testing.T) {
	s, _ := newGrubRoomScene(t)
	hitInSulks(t, s, 1)

	// West of the Grub, where its rolls and blobs reach the critter.
	s.player.Place(geom.Vec{X: 20, Y: 48})
	standUntilNap(t, s)

	g := s.Boss()
	if g.Stars() != 5 || g.Pos != grubStart || g.Hungry() || g.Friend() {
		t.Errorf("Grub after the nap: %d stars at %v, hungry %v, friend %v; want 5 stars at %v, fighting",
			g.Stars(), g.Pos, g.Hungry(), g.Friend(), grubStart)
	}
	if left, total, ok := s.BossStars(); left != 5 || total != 5 || !ok {
		t.Errorf("BossStars after the nap = %d, %d, %v; want 5, 5, true", left, total, ok)
	}
}

func TestScene_ABefriendedGrubStaysAFriendAfterANapAndAfterReEnteringTheMap(t *testing.T) {
	s, befriended := newGrubRoomScene(t)
	hitInSulks(t, s, 5)
	pawBesideTheGrub(t, s)
	if len(*befriended) != 1 {
		t.Fatalf("befriended %v; want the Grub reported once", *befriended)
	}

	checkFriend := func(when string) {
		t.Helper()
		g := s.Boss()
		if g == nil {
			t.Fatalf("%s: no Grub on the map", when)
		}
		if !g.Friend() || g.Pos != grubStart {
			t.Errorf("%s: Grub at %v, friend %v; want a friend at %v", when, g.Pos, g.Friend(), grubStart)
		}
		if _, _, ok := s.BossStars(); ok {
			t.Errorf("%s: BossStars ok; want no star row for a friend", when)
		}
		if g.Hit(1) {
			t.Errorf("%s: Hit(1) landed on a friend", when)
		}
		pawBesideTheGrub(t, s)
		for range 600 {
			if err := s.Update(standFrame); err != nil {
				t.Fatalf("Update: %v", err)
			}
			if len(g.Hazards()) > 0 {
				t.Fatalf("%s: the friend has hazards %v", when, g.Hazards())
			}
		}
		if len(*befriended) != 1 {
			t.Errorf("%s: befriended %v; want it reported only the first time", when, *befriended)
		}
	}

	// Every petal gone at once is a nap on the next tick.
	s.health.Hit(s.health.Max())
	if err := s.Update(standFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}
	if s.health.Napping() || s.health.Petals() != 3 {
		t.Fatalf("after a tick on 0 petals: napping %v with %d petals; want awake with 3", s.health.Napping(), s.health.Petals())
	}
	checkFriend("after a nap")

	// Out through the warp in the corner and back in from the village.
	s.player.Place(geom.Vec{X: 312, Y: 14})
	updateUntilMap(t, s, "village", standFrame)
	updateUntilMap(t, s, "grubroom", walkFrame(geom.Vec{X: 1}))
	checkFriend("after re-entering the map")
}

func TestScene_StartingOnAMapWithAnUnknownBossFailsNamingIt(t *testing.T) {
	load := mapsLoader(map[string][]byte{
		"arena": roomMap(6, 4, "arena", villageStart+`,`+bossObject(5, 60, 40, "grumpy_badger"), ``),
	})

	s, err := NewScene(nil, load, "arena")
	if err == nil {
		t.Fatalf("NewScene = %v; want an error for the boss grumpy_badger", s)
	}
	for _, want := range []string{"object 5", `"grumpy_badger"`} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("NewScene error = %q; want it to contain %s", err, want)
		}
	}
}

func TestScene_InPeacefulModeTheGrubStartsHungryHarmlessAndOnePawBefriendsIt(t *testing.T) {
	// The critter spawns at (24,40), on top of the Grub at (28,40).
	load := mapsLoader(map[string][]byte{
		"arena": roomMap(8, 4, "arena", villageStart+`,`+bossObject(2, 28, 40, "grumbling_grub"), ``),
	})
	var befriended []BossBefriended
	s, err := NewScene(nil, load, "arena", WithPeaceful(), WithBossBefriended(func(b BossBefriended) {
		befriended = append(befriended, b)
	}))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	if _, _, ok := s.BossStars(); ok {
		t.Error("BossStars ok before the first tick; want no star row in Peaceful mode")
	}

	// Ten seconds on the Grub, longer than a whole roll, spit and sulk.
	for tick := 1; tick <= 600; tick++ {
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if got := s.health.Petals(); got != 3 {
			t.Fatalf("tick %d on the Grub: %d petals; want 3", tick, got)
		}
		if _, _, ok := s.BossStars(); ok {
			t.Fatalf("tick %d: BossStars ok; want no star row in Peaceful mode", tick)
		}
	}
	if got := s.Boss().Pos; got != (geom.Vec{X: 28, Y: 40}) {
		t.Errorf("Grub at %v after 10 s; want unmoved at 28,40", got)
	}

	if err := s.Update(pawFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}
	want := BossBefriended{Boss: "grumbling_grub", Sticker: "grumbling_grub"}
	if len(befriended) != 1 || befriended[0] != want {
		t.Errorf("befriended %v after one paw press; want [%v]", befriended, want)
	}
	if !s.Boss().Friend() {
		t.Error("the Grub is not a friend after the paw")
	}
}

func TestScene_TurningPeacefulOnMidFightMakesTheGrubHungryWhereItStandsSoItStopsHurtingTheCritter(t *testing.T) {
	// As in the roll test: the critter on the spawn at (24,40), the Grub at
	// (36,40), so close that its roll goes straight over the critter.
	load := mapsLoader(map[string][]byte{
		"arena": roomMap(8, 4, "arena", villageStart+`,`+bossObject(2, 36, 40, "grumbling_grub"), ``),
	})
	var befriended []BossBefriended
	s, err := NewScene(nil, load, "arena", WithBossBefriended(func(b BossBefriended) {
		befriended = append(befriended, b)
	}))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	for tick := 0; s.health.Petals() == 3; tick++ {
		if tick == 600 {
			t.Fatal("the Grub took no petal in 10 s; want the fight under way first")
		}
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}

	s.SetPeaceful(true)
	at := s.Boss().Pos
	if _, _, ok := s.BossStars(); ok {
		t.Error("BossStars ok right after Peaceful turned on; want the star row gone")
	}
	// Ten seconds beside the Grub, longer than a whole roll, spit and sulk.
	for tick := 1; tick <= 600; tick++ {
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if got := s.health.Petals(); got != 2 {
			t.Fatalf("tick %d after Peaceful turned on: %d petals; want 2, no more lost", tick, got)
		}
	}
	if got := s.Boss().Pos; got != at {
		t.Errorf("Grub at %v after Peaceful turned on at %v; want it hungry where it stood", got, at)
	}

	s.player.Place(at.Add(geom.Vec{Y: 16}))
	if err := s.Update(pawFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}
	if len(befriended) != 1 || !s.Boss().Friend() {
		t.Errorf("after one paw beside the Grub: befriended %v, friend %v; want it befriended", befriended, s.Boss().Friend())
	}
}

func TestScene_TheStarRowStaysHiddenWhileTheTitleShowsAndIsFullOnceTheTitleHasFaded(t *testing.T) {
	// The star row sits where the title does, at the top of the screen. The
	// title shows until the critter has walked 0.6 s, then fades over 1 s.
	s, _ := newGrubRoomScene(t)
	if _, _, ok := s.BossStars(); !ok {
		t.Fatal("BossStars on a fresh Grub room: ok = false; want a fighting Grub")
	}
	if got := s.bossStarsAlpha(); got != 0 {
		t.Errorf("star row strength with the title on screen = %v; want 0, the row would cover the title", got)
	}

	// 40 ticks walking east is 2/3 s, past the 0.6 s that starts the fade;
	// 60 more ticks standing finish its 1 s.
	for range 40 {
		if err := s.Update(walkFrame(geom.Vec{X: 1})); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}
	for range 60 {
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}
	if _, _, ok := s.BossStars(); !ok {
		t.Fatal("BossStars after the title faded: ok = false; want the Grub still fighting")
	}
	if got := s.bossStarsAlpha(); got != 1 {
		t.Errorf("star row strength once the title has faded = %v; want 1", got)
	}
}

func TestScene_FeedingTheGrubTakesABerryWhenThereIsOneAndBefriendsItEvenWithout(t *testing.T) {
	catalog, err := inventory.ParseCatalog([]byte(`[
		{"id": "berry", "name": {"en": "Berry", "sv": "Bär"}, "icon": "berry"}
	]`))
	if err != nil {
		t.Fatalf("ParseCatalog: %v", err)
	}
	for _, tc := range []struct {
		name          string
		berries, left int
	}{
		{name: "two berries leave one", berries: 2, left: 1},
		{name: "no berry still befriends", berries: 0, left: 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			play := session.New(nil, catalog)
			if tc.berries > 0 {
				if err := play.Inventory().Add("berry", tc.berries); err != nil {
					t.Fatalf("Add berry: %v", err)
				}
			}
			// The critter spawns at (24,40), on top of the hungry Grub at
			// (28,40).
			load := mapsLoader(map[string][]byte{
				"arena": roomMap(8, 4, "arena", villageStart+`,`+bossObject(2, 28, 40, "grumbling_grub"), ``),
			})
			var calls []string
			s, err := NewScene(nil, load, "arena", WithPeaceful(),
				WithBossFed(func() bool {
					calls = append(calls, "fed")
					return play.Spend("berry")
				}),
				WithBossBefriended(func(BossBefriended) {
					calls = append(calls, "befriended")
				}))
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			if err := s.Update(pawFrame); err != nil {
				t.Fatalf("Update: %v", err)
			}
			if err := s.Update(pawFrame); err != nil {
				t.Fatalf("Update: %v", err)
			}

			if want := []string{"fed", "befriended"}; !slices.Equal(calls, want) {
				t.Errorf("calls after two paw presses = %v, want %v", calls, want)
			}
			if got := play.Inventory().Count("berry"); got != tc.left {
				t.Errorf("berries after feeding = %d, want %d", got, tc.left)
			}
			if !s.Boss().Friend() {
				t.Error("the Grub is not a friend after the paw")
			}
		})
	}
}

// grubHall is the Grub room made 10 tiles, 160 world pixels, tall, with the
// wall column x 48..64 running its whole height, so the critter can wait out
// of the Grub's reach east of the wall and then shoot at it from 70 px below
// its feet, far beyond the stick's swing box.
var grubHall = mapsLoader(map[string][]byte{
	"grubhall": roomMap(20, 10, "grubroom", strings.Join([]string{
		`{"id": 1, "name": "start", "type": "player_spawn", "x": 1024, "y": 384, "point": true}`,
		bossObject(3, 36, 48, "grumbling_grub"),
	}, ","), `{"id": 5, "x": 384, "y": 0, "width": 128, "height": 1280}`),
})

// newGrubHallScene starts a scene on the Grub hall with opts.
func newGrubHallScene(t *testing.T, opts ...Option) *Scene {
	t.Helper()
	s, err := NewScene(nil, grubHall, "grubhall", opts...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s
}

// waitForGrubStage stands the critter east of the Grub's wall until the
// Grub is in stage.
func waitForGrubStage(t *testing.T, s *Scene, stage combat.GrubStage) {
	t.Helper()
	walkEastTo(t, s, 200)
	for tick := 0; s.Boss().Stage() != stage; tick++ {
		if tick == 1000 {
			t.Fatalf("no %v in 1000 ticks; the Grub is in %v", stage, s.Boss().Stage())
		}
		run(t, s, standFrame)
	}
}

// shootUpAt places the critter at offset from the Grub's feet, turns it up
// with one tick of walking and presses paw.
func shootUpAt(t *testing.T, s *Scene, offset geom.Vec) {
	t.Helper()
	s.player.Place(s.Boss().Pos.Add(offset))
	run(t, s, walkFrame(geom.Vec{Y: -1}), pawFrame)
}

func TestScene_ASparkleTakesOneStarFromASulkingGrubBeyondStickReachAndNoneOutsideTheSulk(t *testing.T) {
	// From 70 px below the Grub's feet the swing starts about 61 px below
	// the bottom of its hurt-box (25.6 to 6.4 px above its feet), so only
	// the sparkle reaches it, after about 42 ticks. 50 ticks after the paw
	// a sparkle that had flown on past the Grub would still be in flight:
	// its 96 px range takes 64 ticks.
	tests := []struct {
		name      string
		stage     combat.GrubStage
		wantStars int
	}{
		{"sulking", combat.GrubSulk, 4},
		{"winding up its spit", combat.GrubSpitWindUp, 5},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			// The wand hits for 2; a boss still loses one star a hit.
			s := newGrubHallScene(t, wand, WithSwingDamage(func() int { return 2 }))
			waitForGrubStage(t, s, tc.stage)

			shootUpAt(t, s, geom.Vec{Y: 70})
			run(t, s, repeat(50, standFrame)...)

			if got := s.Boss().Stars(); got != tc.wantStars {
				t.Errorf("Grub has %d stars; want %d", got, tc.wantStars)
			}
			if len(s.sparkles) != 0 {
				t.Errorf("%d sparkles in flight 50 ticks after the paw; want none, gone at the Grub", len(s.sparkles))
			}
		})
	}
}

func TestScene_OnASparkleSwingTheSwingBoxTakesNoStarFromASulkingGrub(t *testing.T) {
	// 18 px left of and 15.2 px below the Grub's feet, the swing up's box,
	// x from 29 to 7 px left of the Grub, overlaps its hurt-box, which
	// reaches 9.6 px left of it, while the sparkle flying straight up, its
	// box 23 to 13 px left of the Grub, passes it by.
	tests := []struct {
		name      string
		opts      []Option
		wantStars int
	}{
		{"a stick swing", nil, 4},
		{"a wand swing", []Option{wand}, 5},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := newGrubHallScene(t, tc.opts...)
			waitForGrubStage(t, s, combat.GrubSulk)

			shootUpAt(t, s, geom.Vec{X: -18, Y: 15.2})
			run(t, s, repeat(20, standFrame)...)

			if got := s.Boss().Stars(); got != tc.wantStars {
				t.Errorf("Grub has %d stars after %s in its sulk; want %d", got, tc.name, tc.wantStars)
			}
		})
	}
}

func TestScene_ASparkleFliesPastAHungryGrubAndAFriend(t *testing.T) {
	// In Peaceful mode the Grub starts hungry. A sparkle shot from 70 px
	// below its feet is 94.5 px up, past the top of its hurt-box, 63 ticks
	// after the paw, one tick short of the end of its range.
	s := newGrubHallScene(t, wand, WithPeaceful())
	if !s.Boss().Hungry() {
		t.Fatal("the Grub is not hungry in Peaceful mode")
	}

	shootUpAt(t, s, geom.Vec{Y: 70})
	run(t, s, repeat(62, standFrame)...)
	if len(s.sparkles) != 1 {
		t.Errorf("%d sparkles in flight past the hungry Grub; want 1", len(s.sparkles))
	}
	run(t, s, repeat(30, standFrame)...)

	pawBesideTheGrub(t, s)
	if !s.Boss().Friend() {
		t.Fatal("the Grub is not a friend after a paw beside it")
	}
	shootUpAt(t, s, geom.Vec{Y: 70})
	run(t, s, repeat(62, standFrame)...)
	if len(s.sparkles) != 1 {
		t.Errorf("%d sparkles in flight past the befriended Grub; want 1", len(s.sparkles))
	}
}
