package world

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The nap arena is the 6x4-tile village room, 96x64 world pixels, so the
// camera stays at 0,0 and a pointer's view position is its world position.
// The critter enters on the start spawn at (24,40), a slime starts at
// (60,40) and the baker stands at Tiled (64,320), world (8,40), behind the
// entrance, its tap box around (8,30).
var (
	napEntrance = geom.Vec{X: 24, Y: 40}
	napBaker    = geom.Vec{X: 8, Y: 30}
)

// newNapScene starts a scene on the nap arena with the critter walked east
// from the entrance to x 40 or further, toward the slime.
func newNapScene(t *testing.T) *Scene {
	t.Helper()
	objects := villageStart + `,` + enemyObject(2, 60, 40, "sulky_slime") + `,` + pointNPC(3, "baker_badger", 64, 320)
	load := mapsLoader(map[string][]byte{"arena": roomMap(6, 4, "arena", objects, ``)})
	s, err := NewScene(nil, load, "arena", WithEnemies([]combat.EnemyDef{slimeDef}))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	walkEastTo(t, s, 40)
	return s
}

// standUntilLastPetal updates s with the critter standing still until a
// hazard takes its last petal, and returns how many ticks that took.
func standUntilLastPetal(t *testing.T, s *Scene) int {
	t.Helper()
	for tick := 1; tick <= 1000; tick++ {
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if s.health.Petals() == 0 {
			return tick
		}
	}
	t.Fatalf("no petal lost to zero after 1000 ticks: %d petals, critter at %v", s.health.Petals(), s.player.Pos)
	return 0
}

func TestScene_ACritterThatLosesItsLastPetalSleepsOnTheSpotIgnoringInputThenWakesAtTheEntrance(t *testing.T) {
	s := newNapScene(t)
	standUntilLastPetal(t, s)
	spot := s.player.Pos
	if !s.health.Napping() || s.action != anim.AnimNap {
		t.Fatalf("on the tick the last petal went: napping %v, action %q; want napping and %q", s.health.Napping(), s.action, anim.AnimNap)
	}
	if s.enemies[0].Pos == (geom.Vec{X: 60, Y: 40}) {
		t.Fatalf("the slime is still at its start %v; want it moved, so the reset shows", s.enemies[0].Pos)
	}

	// Every kind of input the critter would otherwise follow: walking, a
	// press on open ground, a press on the baker, and the paw.
	ignored := []engine.Frame{
		walkFrame(geom.Vec{X: -1}),
		pointFrame(true, geom.Vec{X: 10, Y: 40}),
		pointFrame(false, geom.Vec{}),
		pointFrame(true, napBaker),
		pointFrame(false, geom.Vec{}),
		pawFrame,
	}
	// 1.5 s is 90 ticks: the critter sleeps for the 89 after the hit.
	for tick := 1; tick < 90; tick++ {
		if err := s.Update(ignored[tick%len(ignored)]); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if s.player.Pos != spot || !s.health.Napping() || s.action != anim.AnimNap || s.player.Swinging() {
			t.Fatalf("%d ticks into the nap: critter at %v, napping %v, action %q, swinging %v; want asleep at %v showing %q",
				tick, s.player.Pos, s.health.Napping(), s.action, s.player.Swinging(), spot, anim.AnimNap)
		}
		if in, ok := s.TakeInteraction(); ok {
			t.Fatalf("%d ticks into the nap: started an interaction with %s; want none", tick, in.NPC)
		}
	}

	// 1.5 s after the hit it wakes, with the pointer still held: pointer
	// walking waits for a release.
	held := pointFrame(true, geom.Vec{X: 60, Y: 40})
	if err := s.Update(held); err != nil {
		t.Fatalf("Update: %v", err)
	}
	if s.player.Pos != napEntrance || s.health.Napping() || s.health.Petals() != 3 {
		t.Fatalf("1.5 s after the hit: critter at %v, napping %v, %d petals; want awake at the entrance %v with 3 petals",
			s.player.Pos, s.health.Napping(), s.health.Petals(), napEntrance)
	}
	if s.action == anim.AnimNap {
		t.Errorf("awake: action %q; want the nap action over", s.action)
	}
	if len(s.enemies) != 1 || s.enemies[0].Pos != (geom.Vec{X: 60, Y: 40}) || s.enemies[0].HP() != 1 {
		t.Fatalf("enemies after the nap: %d; want the one slime back at 60,40 with 1 hp", len(s.enemies))
	}
	for range 10 {
		if err := s.Update(held); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}
	if s.player.Pos != napEntrance {
		t.Errorf("pointer held through the wake: critter walked to %v; want it waiting at %v for a release", s.player.Pos, napEntrance)
	}
}

func TestScene_AVillagerTappedAsTheLastPetalGoesIsNotWalkedToDuringTheNap(t *testing.T) {
	// The same run twice: the first finds the tick the last petal goes, the
	// second presses on the baker on that tick. The slime's last hop lands
	// west of the critter, so the tick's step toward the baker keeps it in
	// the hop's way.
	n := standUntilLastPetal(t, newNapScene(t))

	s := newNapScene(t)
	for range n - 1 {
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}
	tap := pointFrame(true, napBaker)
	if err := s.Update(tap); err != nil {
		t.Fatalf("Update: %v", err)
	}
	if !s.health.Napping() {
		t.Fatalf("the tap changed the run: no nap on tick %d, %d petals", n, s.health.Petals())
	}
	spot := s.player.Pos

	for tick := 1; tick < 60; tick++ {
		if err := s.Update(tap); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if s.player.Pos != spot {
			t.Fatalf("%d ticks into the nap: critter at %v; want asleep at %v, not walking to the tapped baker", tick, s.player.Pos, spot)
		}
	}
}
