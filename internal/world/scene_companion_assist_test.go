package world

import (
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// sturdyMushroomDef is a Grumpy Mushroom as in enemies.json but with the
// Thistle Beast's two hit points: it never moves, and when the critter comes
// within 56 px it puffs up for 0.9 s and sends four spores up, down, left
// and right 48 px from the middle of its sprite box.
var sturdyMushroomDef = combat.EnemyDef{
	ID:               "grumpy_mushroom",
	Behaviour:        combat.BehaviourPuff,
	HP:               2,
	Damage:           1,
	Speed:            25,
	TelegraphSeconds: 0.9,
}

// The assist arena is 6x5 tiles, 96x80 world pixels, with the critter on the
// start spawn at (24,40). The mushroom object stands at (56,60), 37.7 px from
// the critter's feet, so an awake mushroom notices the critter and puffs. Its
// sprite box and hurt-box are both centred on (56,52), so its spores fly
// along x 51..61 and y 47..57, clear of the critter's hurt-box
// (19.2,27.2)-(28.8,36.8): the critter is never hurt and stays awake. The
// companion stands at assistCompanionAt, 12 px below the critter's feet, so
// it stays there while the critter stands still. It is 32 px from the
// mushroom's hurt-box centre, within combat.NipRadius, and the mushroom's
// left spore flies over it. The room "glade" covers x 40..96, the mushroom
// and not the critter; it does not lock its doors.
var assistCompanionAt = geom.Vec{X: 24, Y: 52}

const (
	assistMushroom = `,{"id": 2, "type": "enemy", "x": 448, "y": 480, "point": true,
		"properties": [{"name": "enemy", "type": "string", "value": "grumpy_mushroom"}]}`
	gladeRoom = `,{"id": 9, "name": "glade", "type": "room", "x": 320, "y": 0, "width": 448, "height": 640}`
)

// newAssistScene starts a scene with opts on the assist arena with the
// sturdy mushroom and objects added to its objects layer.
func newAssistScene(t *testing.T, objects string, opts ...Option) *Scene {
	t.Helper()
	load := mapsLoader(map[string][]byte{"arena": roomMap(6, 5, "arena", villageStart+assistMushroom+objects, ``)})
	s, err := NewScene(nil, load, "arena", append(opts, WithEnemies([]combat.EnemyDef{sturdyMushroomDef}))...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s
}

// companionAt sets frog as s's companion and puts it at at, which must be
// within entity.FollowDistance of the critter for it to stay there while the
// critter stands still.
func companionAt(t *testing.T, s *Scene, at geom.Vec) {
	t.Helper()
	if err := s.SetCompanion(&frog); err != nil {
		t.Fatalf("SetCompanion(frog): %v", err)
	}
	s.companion.follower.Place(at)
}

// standTicks updates s with the critter standing still n times, calling
// check, when non-nil, after each tick with the tick's number, counting
// from 1.
func standTicks(t *testing.T, s *Scene, n int, check func(tick int)) {
	t.Helper()
	for tick := 1; tick <= n; tick++ {
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if check != nil {
			check(tick)
		}
	}
}

// nipSchedule returns the hit points a two-HP enemy in range of the
// companion from tick 1 has after tick: nipped on tick 181, 3 s after tick 1
// at 1/60 s, and on tick 361, 6 s after it.
func nipSchedule(tick int) int {
	switch {
	case tick >= 361:
		return 0
	case tick >= 181:
		return 1
	}
	return 2
}

func TestScene_TheCompanionNipsANearbyEnemyForOneHitPointEveryThreeSecondsUntilItIsDefeated(t *testing.T) {
	a := &recordingAudio{}
	var defeated []combat.EnemyDefeated
	var cleared []RoomCleared
	s := newAssistScene(t, gladeRoom,
		WithAudio(a),
		WithEnemyDefeated(func(d combat.EnemyDefeated) { defeated = append(defeated, d) }),
		WithRoomCleared(func(c RoomCleared) { cleared = append(cleared, c) }))
	mushroom := s.enemies[0]
	companionAt(t, s, assistCompanionAt)

	// The mushroom is in range from tick 1, 1/60 s into the game, so 3 s
	// later is tick 181 and 6 s later tick 361. Each tick on which anything
	// happens is logged.
	middle := geom.Vec{X: 56, Y: 52}
	var log []string
	hp, sounds, defeats, clears := mushroom.HP(), 0, 0, 0
	standTicks(t, s, 420, func(tick int) {
		var happened []string
		if mushroom.HP() != hp {
			hp = mushroom.HP()
			happened = append(happened, fmt.Sprintf("hp %d", hp))
		}
		if len(a.sounds) > sounds {
			happened = append(happened, "sounds "+strings.Join(a.sounds[sounds:], "+"))
			sounds = len(a.sounds)
		}
		for _, d := range defeated[defeats:] {
			happened = append(happened, "defeated "+d.EnemyID)
		}
		defeats = len(defeated)
		for _, c := range cleared[clears:] {
			happened = append(happened, "cleared "+c.Room)
		}
		clears = len(cleared)
		if len(happened) > 0 {
			log = append(log, fmt.Sprintf("tick %d: %s", tick, strings.Join(happened, ", ")))
		}

		var want []burst
		switch tick {
		case 181:
			want = []burst{{kind: burstPop, pos: middle}}
		case 361:
			// The nip clears the glade, so the companion cheers with
			// sparkles heartsLift above its feet.
			want = []burst{{kind: burstPop, pos: middle}, {kind: burstPoof, pos: middle}, {kind: burstSparkle, pos: geom.Vec{X: 24, Y: 36}}}
		default:
			return
		}
		if got := burstsUnderWay(s); !slices.Equal(got, want) {
			t.Errorf("tick %d: bursts = %+v; want %+v", tick, got, want)
		}
		if s.hitstop != 0 {
			t.Errorf("tick %d: hitstop = %v; want 0, a nip holds nothing still", tick, s.hitstop)
		}
	})

	want := []string{
		"tick 181: hp 1, sounds hit_pop",
		"tick 361: hp 0, sounds hit_pop+poof+sparkle, defeated grumpy_mushroom, cleared glade",
	}
	if !slices.Equal(log, want) {
		t.Errorf("what happened over 7 s beside the companion:\n%s\nwant:\n%s", strings.Join(log, "\n"), strings.Join(want, "\n"))
	}
}

func TestScene_WithoutACompanionAnAwakeEnemyBesideTheCritterIsNeverNipped(t *testing.T) {
	// The mushroom's hurt-box centre (56,52) is 34.2 px from the critter's
	// feet, within combat.NipRadius.
	s := newAssistScene(t, ``)
	mushroom := s.enemies[0]

	standTicks(t, s, 600, nil)

	if got := s.health.Petals(); got != 3 {
		t.Fatalf("the critter has %d petals; want 3, so it was awake the whole time", got)
	}
	if mushroom.HP() != 2 || mushroom.Defeated() {
		t.Errorf("after 10 s beside the critter with no companion: %d HP, defeated %v; want 2 HP, never nipped", mushroom.HP(), mushroom.Defeated())
	}
}

func TestScene_TheCompanionLeavesASleepingEnemyAloneAndNipsItThreeSecondsAfterItWakes(t *testing.T) {
	s := newAssistScene(t, ``, WithPeaceful())
	mushroom := s.enemies[0]
	companionAt(t, s, assistCompanionAt)

	standTicks(t, s, 600, nil)
	if mushroom.HP() != 2 {
		t.Fatalf("after 10 s asleep beside the companion: %d HP; want 2, a sleeping enemy is never nipped", mushroom.HP())
	}

	// Awake from the next tick on, which counts as tick 1.
	s.SetPeaceful(false)
	standTicks(t, s, 181, func(tick int) {
		if got, want := mushroom.HP(), nipSchedule(tick); got != want {
			t.Fatalf("tick %d after waking: %d HP; want %d, the first nip 3 s after it is in range awake", tick, got, want)
		}
	})
}

func TestScene_TheCompanionNeverNipsASulkingGrub(t *testing.T) {
	s, _ := newGrubRoomScene(t)
	// The critter waits east of the wall, out of reach of the Grub's blobs,
	// until 3 s into a spit, when every blob has flown far east of the Grub.
	// Then it and the companion stand below the Grub for the last second of
	// the spit and the whole 3 s sulk: the companion 30 px below the middle
	// of the Grub's hurt-box at (36,32), the critter 10 px behind it. Were
	// the Grub nipped like an enemy, the nip would land 3 s later, in the
	// middle of the sulk.
	walkEastTo(t, s, 200)
	var spitFrom time.Duration
	for tick := 0; spitFrom == 0 || s.now()-spitFrom < 3*time.Second; tick++ {
		if tick == 1500 {
			t.Fatalf("no spit 3 s along in 25 s; the Grub is in %v", s.Boss().Stage())
		}
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if spitFrom == 0 && s.Boss().Stage() == combat.GrubSpit {
			spitFrom = s.now()
		}
	}
	s.player.Place(geom.Vec{X: 36, Y: 72})
	companionAt(t, s, geom.Vec{X: 36, Y: 62})

	sulkTicks := 0
	for tick := 1; sulkTicks == 0 || s.Boss().Stage() == combat.GrubSulk; tick++ {
		if tick == 600 {
			t.Fatalf("no whole sulk in 10 s; the Grub is in %v", s.Boss().Stage())
		}
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if d := rectCenter(s.Boss().HurtBox()).Sub(s.companion.follower.Pos).Len(); d > combat.NipRadius {
			t.Fatalf("tick %d: the companion is %.1f px from the Grub; want within %v", tick, d, combat.NipRadius)
		}
		if s.Boss().Stage() == combat.GrubSulk {
			sulkTicks++
		}
		if got := s.Boss().Stars(); got != combat.GrubStars {
			t.Fatalf("tick %d, Grub in %v: %d stars; want all %d, the companion never nips a boss", tick, s.Boss().Stage(), got, combat.GrubStars)
		}
	}
	if got := s.health.Petals(); got != 3 {
		t.Fatalf("the critter has %d petals; want 3, so it was awake the whole time", got)
	}
	// A hit would have ended the sulk at once; this one ran its whole 3 s.
	if sulkTicks < 180 {
		t.Errorf("the sulk lasted %d ticks; want its whole 3 s, 180 ticks", sulkTicks)
	}
}

func TestScene_AHazardOverTheCompanionAloneCostsNoPetalAndDoesNotDelayItsNips(t *testing.T) {
	a := &recordingAudio{}
	s := newAssistScene(t, ``, WithAudio(a))
	mushroom := s.enemies[0]
	companionAt(t, s, assistCompanionAt)

	sporeOver := 0
	standTicks(t, s, 361, func(tick int) {
		for _, h := range mushroom.Hazards() {
			if h.Contains(assistCompanionAt) {
				sporeOver++
				break
			}
		}
		if got, want := mushroom.HP(), nipSchedule(tick); got != want {
			t.Fatalf("tick %d: the mushroom has %d HP; want %d, nipped at 3 s and 6 s as if no spore flew", tick, got, want)
		}
	})

	if sporeOver == 0 {
		t.Fatal("no spore ever flew over the companion; the test shows nothing")
	}
	if got := s.health.Petals(); got != 3 {
		t.Errorf("the critter has %d petals; want 3, a spore over the companion alone hurts no one", got)
	}
	if slices.Contains(a.sounds, hurtSound) {
		t.Errorf("sounds played = %q; want no %q", a.sounds, hurtSound)
	}
	if got, ok := s.CompanionPos(); !ok || got != assistCompanionAt {
		t.Errorf("companion at %v, %v; want still a step behind the critter at %v", got, ok, assistCompanionAt)
	}
}

// The trio map is 10x5 tiles, 160x80 world pixels, with the critter on the
// start spawn at (24,40) facing down. The room "trio" covers x 40..160 and
// holds three slimes, asleep in Peaceful mode so they neither move nor get
// nipped, 40 px apart at trioSlimes. Each slime's hurt-box is centred 8 px
// above its feet, so a swing down from 16 px above a slime's feet hits that
// slime and no other.
var trioSlimes = []geom.Vec{{X: 56, Y: 60}, {X: 96, Y: 60}, {X: 136, Y: 60}}

const trioRoom = `,{"id": 9, "name": "trio", "type": "room", "x": 320, "y": 0, "width": 960, "height": 640}`

// newTrioScene starts a Peaceful scene with opts on the trio map.
func newTrioScene(t *testing.T, opts ...Option) *Scene {
	t.Helper()
	objects := trioRoom
	for i, p := range trioSlimes {
		objects += `,` + enemyObject(2+i, p.X, p.Y, "sulky_slime")
	}
	load := mapsLoader(map[string][]byte{"trio": roomMap(10, 5, "trio", villageStart+objects, ``)})
	s, err := NewScene(nil, load, "trio", append(opts, WithPeaceful(), WithEnemies([]combat.EnemyDef{slimeDef}))...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	if len(s.enemies) != len(trioSlimes) {
		t.Fatalf("%d enemies on the trio map; want %d", len(s.enemies), len(trioSlimes))
	}
	return s
}

// swingAtTrioSlime places the critter 16 px above the feet of the i-th slime
// of the trio map and presses paw once, which swings down and defeats it on
// that tick.
func swingAtTrioSlime(t *testing.T, s *Scene, slimes []*entity.Enemy, i int) {
	t.Helper()
	s.player.Place(trioSlimes[i].Sub(geom.Vec{Y: 16}))
	if err := s.Update(pawFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}
	if !slimes[i].Defeated() {
		t.Fatalf("swing %d did not defeat the slime at %v", i+1, trioSlimes[i])
	}
}

// sparklesUnderWay returns where each sparkle burst under way in s started.
func sparklesUnderWay(s *Scene) []geom.Vec {
	var out []geom.Vec
	for _, b := range s.fx.bursts {
		if b.kind == burstSparkle {
			out = append(out, b.pos)
		}
	}
	return out
}

// cheerSounds returns how many times a has played the cheer's sparkle.
func cheerSounds(a *recordingAudio) int {
	n := 0
	for _, name := range a.sounds {
		if name == "sparkle" {
			n++
		}
	}
	return n
}

// aboveCompanion returns the point 16 px above the feet of s's companion,
// where its cheer's sparkles start.
func aboveCompanion(t *testing.T, s *Scene) geom.Vec {
	t.Helper()
	pos, ok := s.CompanionPos()
	if !ok {
		t.Fatal("no companion")
	}
	return pos.Sub(geom.Vec{Y: 16})
}

func TestScene_ClearingAThreeEnemyRoomCheersTheCompanionOnceOnTheLastDefeatForOneSecond(t *testing.T) {
	a := &recordingAudio{}
	var cleared []RoomCleared
	s := newTrioScene(t, WithAudio(a), WithRoomCleared(func(c RoomCleared) { cleared = append(cleared, c) }))
	if err := s.SetCompanion(&frog); err != nil {
		t.Fatalf("SetCompanion(frog): %v", err)
	}
	slimes := slices.Clone(s.enemies)

	for i := range 2 {
		swingAtTrioSlime(t, s, slimes, i)
		if got := sparklesUnderWay(s); len(got) != 0 || cheerSounds(a) != 0 || s.CompanionCheering() {
			t.Fatalf("slime %d of 3 defeated: sparkles at %v, %d sparkle sounds, cheering %v; want no cheer before the last", i+1, got, cheerSounds(a), s.CompanionCheering())
		}
		update(t, s, standFrame, 20) // the swing ends
	}

	swingAtTrioSlime(t, s, slimes, 2)
	if len(cleared) != 1 {
		t.Fatalf("rooms cleared = %v; want trio, on the tick its last slime is defeated", cleared)
	}
	if got, want := sparklesUnderWay(s), []geom.Vec{aboveCompanion(t, s)}; !slices.Equal(got, want) {
		t.Errorf("sparkles on the clearing tick at %v; want one burst above the companion at %v", got, want)
	}
	if got := cheerSounds(a); got != 1 {
		t.Errorf("sparkle played %d times on the clearing tick; want once", got)
	}
	if !s.CompanionCheering() {
		t.Fatal("the companion is not cheering on the clearing tick")
	}

	// The swing's hitstop holds the scene clock still for a few ticks; the
	// cheer lasts 1 s of scene time from the clearing tick.
	from := s.now()
	for tick := 1; tick <= 120; tick++ {
		update(t, s, standFrame, 1)
		since := s.now() - from
		if got, want := s.CompanionCheering(), since < time.Second; got != want {
			t.Fatalf("tick %d after the clear, %v of scene time on: cheering %v; want %v, a cheer lasts 1 s", tick, since, got, want)
		}
	}
	update(t, s, standFrame, 120)
	if got := cheerSounds(a); got != 1 || len(cleared) != 1 || s.CompanionCheering() {
		t.Errorf("3 s after the clear: %d sparkle sounds, rooms cleared %v, cheering %v; want the one cheer only", got, cleared, s.CompanionCheering())
	}
}

func TestScene_BefriendingABossCheersTheCompanionOnceBesideTheBosssOwnSparkles(t *testing.T) {
	a := &recordingAudio{}
	s, befriended := newGrubRoomScene(t, WithAudio(a))
	hitInSulks(t, s, combat.GrubStars)
	// The critter stands 16 px below the Grub's feet at (36,48), and the
	// companion 12 px below the critter, where it stays while the critter
	// stands still.
	s.player.Place(geom.Vec{X: 36, Y: 64})
	companionAt(t, s, geom.Vec{X: 36, Y: 76})

	if err := s.Update(pawFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}

	if len(*befriended) != 1 {
		t.Fatalf("befriended %v; want the Grub", *befriended)
	}
	middle := rectCenter(s.Boss().HurtBox())
	if got, want := sparklesUnderWay(s), []geom.Vec{middle, {X: 36, Y: 60}}; !slices.Equal(got, want) {
		t.Errorf("sparkles on the befriending tick at %v; want the Grub's own at %v and the cheer above the companion at %v", got, want[0], want[1])
	}
	if got := cheerSounds(a); got != 1 {
		t.Errorf("sparkle played %d times on the befriending tick; want once", got)
	}
	if !s.CompanionCheering() {
		t.Error("the companion is not cheering on the befriending tick")
	}

	update(t, s, pawFrame, 30)
	if got := cheerSounds(a); got != 1 {
		t.Errorf("sparkle played %d times after 30 more paws beside the friend; want only the one cheer", got)
	}
}

func TestScene_WithoutACompanionNeitherAClearedRoomNorABefriendedBossCheers(t *testing.T) {
	t.Run("a cleared room", func(t *testing.T) {
		a := &recordingAudio{}
		var cleared []RoomCleared
		s := newTrioScene(t, WithAudio(a), WithRoomCleared(func(c RoomCleared) { cleared = append(cleared, c) }))
		slimes := slices.Clone(s.enemies)
		for i := range slimes {
			swingAtTrioSlime(t, s, slimes, i)
			if i < len(slimes)-1 {
				update(t, s, standFrame, 20)
			}
		}

		if len(cleared) != 1 {
			t.Fatalf("rooms cleared = %v; want trio", cleared)
		}
		if got := sparklesUnderWay(s); len(got) != 0 || cheerSounds(a) != 0 || s.CompanionCheering() {
			t.Errorf("on the clearing tick: sparkles at %v, %d sparkle sounds, cheering %v; want no cheer", got, cheerSounds(a), s.CompanionCheering())
		}
	})
	t.Run("a befriended boss", func(t *testing.T) {
		a := &recordingAudio{}
		s, befriended := newGrubRoomScene(t, WithAudio(a))
		hitInSulks(t, s, combat.GrubStars)

		pawBesideTheGrub(t, s)

		if len(*befriended) != 1 {
			t.Fatalf("befriended %v; want the Grub", *befriended)
		}
		middle := rectCenter(s.Boss().HurtBox())
		if got, want := sparklesUnderWay(s), []geom.Vec{middle}; !slices.Equal(got, want) || cheerSounds(a) != 0 || s.CompanionCheering() {
			t.Errorf("on the befriending tick: sparkles at %v, %d sparkle sounds, cheering %v; want only the Grub's own sparkles at %v", got, cheerSounds(a), s.CompanionCheering(), want)
		}
	})
}

// meadowMushroomDef is a Grumpy Mushroom as in enemies.json, with one hit
// point: it never moves, so it stays where the test puts it.
var meadowMushroomDef = combat.EnemyDef{
	ID:               "grumpy_mushroom",
	Behaviour:        combat.BehaviourPuff,
	HP:               1,
	Damage:           1,
	Speed:            25,
	TelegraphSeconds: 0.9,
}

// The meadow is 10x5 tiles, 160x80 world pixels, with the critter on the
// start spawn at (24,40) facing down and a companion following it. Each
// mushroom's hurt-box is centred 8 px above its feet. meadowFirst is where
// the first mushroom stands; the critter swings at it from 16 px above its
// feet, at (56,44).
var meadowFirst = geom.Vec{X: 56, Y: 60}

// newMeadowScene starts a scene with opts on the meadow, with a mushroom at
// each of feet and objects added to its objects layer, and frog following
// the critter.
func newMeadowScene(t *testing.T, feet []geom.Vec, objects string, opts ...Option) *Scene {
	t.Helper()
	for i, p := range feet {
		objects += `,` + enemyObject(2+i, p.X, p.Y, "grumpy_mushroom")
	}
	load := mapsLoader(map[string][]byte{"meadow": roomMap(10, 5, "meadow", villageStart+objects, ``)})
	s, err := NewScene(nil, load, "meadow", append(opts, WithEnemies([]combat.EnemyDef{meadowMushroomDef}))...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	if len(s.enemies) != len(feet) {
		t.Fatalf("%d enemies on the meadow; want %d", len(s.enemies), len(feet))
	}
	if err := s.SetCompanion(&frog); err != nil {
		t.Fatalf("SetCompanion(frog): %v", err)
	}
	return s
}

// swingDownAt places the critter 16 px above feet and presses paw once,
// which swings down at whatever stands there on that tick.
func swingDownAt(t *testing.T, s *Scene, feet geom.Vec) {
	t.Helper()
	s.player.Place(feet.Sub(geom.Vec{Y: 16}))
	if err := s.Update(pawFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

func TestScene_TheCompanionCheersTheLastOfTwoNearbyMeadowEnemiesNotTheFirst(t *testing.T) {
	// The second mushroom's hurt-box centre (96,52) is 40.8 px from the
	// critter swinging at the first, within combat.CheerRadius.
	second := geom.Vec{X: 96, Y: 60}
	a := &recordingAudio{}
	s := newMeadowScene(t, []geom.Vec{meadowFirst, second}, ``, WithAudio(a))
	mushrooms := slices.Clone(s.enemies)

	swingDownAt(t, s, meadowFirst)
	if !mushrooms[0].Defeated() || mushrooms[1].Defeated() {
		t.Fatalf("after the first swing: defeated %v, %v; want only the first", mushrooms[0].Defeated(), mushrooms[1].Defeated())
	}
	if got := sparklesUnderWay(s); len(got) != 0 || cheerSounds(a) != 0 || s.CompanionCheering() {
		t.Fatalf("first of two defeated with the other awake nearby: sparkles at %v, %d sparkle sounds, cheering %v; want no cheer", got, cheerSounds(a), s.CompanionCheering())
	}
	update(t, s, standFrame, 20) // the swing ends

	swingDownAt(t, s, second)
	if !mushrooms[1].Defeated() {
		t.Fatal("the second swing did not defeat the second mushroom")
	}
	if got, want := sparklesUnderWay(s), []geom.Vec{aboveCompanion(t, s)}; !slices.Equal(got, want) {
		t.Errorf("sparkles on the last defeat at %v; want one burst above the companion at %v", got, want)
	}
	if got := cheerSounds(a); got != 1 {
		t.Errorf("sparkle played %d times on the last defeat; want once", got)
	}
	if !s.CompanionCheering() {
		t.Error("the companion is not cheering on the last defeat")
	}
}

func TestScene_DefeatingTheFirstMeadowEnemyCheersOnceUnlessAnotherAwakeEnemyIsNear(t *testing.T) {
	cases := []struct {
		name     string
		second   geom.Vec
		objects  string
		opts     []Option
		alsoDown bool // the swing defeats the second mushroom too
	}{
		{
			// Peaceful puts both mushrooms to sleep; the second's hurt-box
			// centre (96,52) is 40.8 px from the critter.
			name:   "a sleeping enemy nearby does not hold the cheer back",
			second: geom.Vec{X: 96, Y: 60},
			opts:   []Option{WithPeaceful()},
		},
		{
			// The second's hurt-box centre (146,52) is 90.4 px from the
			// critter, beyond combat.CheerRadius.
			name:   "an awake enemy farther than 80 px does not hold the cheer back",
			second: geom.Vec{X: 146, Y: 60},
		},
		{
			// The room "spot" covers x 40..72, the first mushroom and not
			// the second, which is far away: the room's clear is the one
			// cheer, and the open-field rule adds none.
			name:    "the last enemy of a room is cheered once, by the room",
			second:  geom.Vec{X: 146, Y: 60},
			objects: `,{"id": 9, "name": "spot", "type": "room", "x": 320, "y": 0, "width": 256, "height": 640}`,
		},
		{
			// Side by side, both hurt-boxes are under the one swing.
			name:     "two enemies defeated by one swing cheer once",
			second:   geom.Vec{X: 60, Y: 60},
			alsoDown: true,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			a := &recordingAudio{}
			s := newMeadowScene(t, []geom.Vec{meadowFirst, tc.second}, tc.objects, append(tc.opts, WithAudio(a))...)
			mushrooms := slices.Clone(s.enemies)

			swingDownAt(t, s, meadowFirst)

			if !mushrooms[0].Defeated() || mushrooms[1].Defeated() != tc.alsoDown {
				t.Fatalf("after the swing: defeated %v, %v; want true, %v", mushrooms[0].Defeated(), mushrooms[1].Defeated(), tc.alsoDown)
			}
			if got, want := sparklesUnderWay(s), []geom.Vec{aboveCompanion(t, s)}; !slices.Equal(got, want) {
				t.Errorf("sparkles on the defeat at %v; want one burst above the companion at %v", got, want)
			}
			if got := cheerSounds(a); got != 1 {
				t.Errorf("sparkle played %d times on the defeat; want once", got)
			}
			if !s.CompanionCheering() {
				t.Error("the companion is not cheering on the defeat")
			}
		})
	}
}

func TestScene_TheCompanionCheersWhenItsOwnNipDefeatsTheLastNearbyMeadowEnemy(t *testing.T) {
	// No room: the sturdy mushroom stands in the open, its hurt-box centre
	// (56,52) 34.2 px from the critter's feet. The second nip, on tick 361,
	// defeats it.
	a := &recordingAudio{}
	s := newAssistScene(t, ``, WithAudio(a))
	companionAt(t, s, assistCompanionAt)

	standTicks(t, s, 361, func(tick int) {
		want := 0
		if tick == 361 {
			want = 1
		}
		if got := cheerSounds(a); got != want {
			t.Fatalf("tick %d: sparkle played %d times; want %d, one cheer on the nip that defeats the mushroom", tick, got, want)
		}
	})
	if !s.CompanionCheering() {
		t.Error("the companion is not cheering on the tick its nip won the fight")
	}
}
