package world

import (
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/combat"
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
			want = []burst{{kind: burstPop, pos: middle}, {kind: burstPoof, pos: middle}}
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
		"tick 361: hp 0, sounds hit_pop+poof, defeated grumpy_mushroom, cleared glade",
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
