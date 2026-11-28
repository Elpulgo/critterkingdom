package world

import (
	"math"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/combat"
)

func TestScene_ASlimeHopThatTakesAPetalPlaysTheHurtActionForOneSecondWithoutRestarting(t *testing.T) {
	// The critter stands on the spawn at (24,40) with the slime at (33,40)
	// close enough to touch: its hop, from tick 37 to 67, hurts on landing
	// and keeps touching the critter while it is in the air.
	load := mapsLoader(map[string][]byte{
		"arena": roomMap(6, 4, "arena", villageStart+`,`+enemyObject(2, 33, 40, "sulky_slime"), ``),
	})
	s, err := NewScene(nil, load, "arena", WithEnemies([]combat.EnemyDef{slimeDef}))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}

	hit := false
	for range 100 {
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if s.health.Petals() == 2 {
			hit = true
			break
		}
	}
	if !hit {
		t.Fatalf("no petal lost in 100 ticks: %d petals", s.health.Petals())
	}
	if s.action != anim.AnimHurt || s.actionTime != 0 {
		t.Fatalf("on the tick the hop took a petal: action %q at %v s; want %q at 0 s", s.action, s.actionTime, anim.AnimHurt)
	}

	// For the rest of the second the hurt action plays on from the hit,
	// however often the hop still touches the critter.
	touching := 0
	for tick := 1; tick < 60; tick++ {
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
		want := float64(tick) / 60
		if s.action != anim.AnimHurt || math.Abs(s.actionTime-want) > 1e-6 {
			t.Fatalf("%d ticks after the hit: action %q at %v s; want %q at %v s", tick, s.action, s.actionTime, anim.AnimHurt, want)
		}
		for _, e := range s.enemies {
			for _, h := range e.Hazards() {
				if combat.Overlap(h, s.player.HurtBox()) {
					touching++
				}
			}
		}
	}
	if touching == 0 {
		t.Fatal("the hop never touched the critter again after the hit; want it still touching so a restart could show")
	}

	if err := s.Update(standFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}
	if s.action != "" {
		t.Errorf("one second after the hit: action %q at %v s; want none", s.action, s.actionTime)
	}
	if got := s.health.Petals(); got != 2 {
		t.Errorf("one second after the hit: %d petals; want 2, the hop took only one", got)
	}
}
