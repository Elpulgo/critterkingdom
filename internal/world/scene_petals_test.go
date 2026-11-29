package world

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
)

// petalCount is the critter's petals and petal maximum at one moment.
type petalCount struct{ petals, max int }

func TestScene_EachBigPetalCollectedRaisesThePetalMaximumByOneUpToFiveWithoutRefillingPetals(t *testing.T) {
	// Three Big Petals lie on the field east of the start spawn at (24,40),
	// which the critter walks over in about a second, well inside the fight
	// cooldown of the hit, so no petal regrows meanwhile. The picked sink does
	// what cmd/game does on collecting one.
	var s *Scene
	var got []petalCount
	picked := func(_ string, it ItemSpawn) {
		if it.ItemID == "big_petal" {
			s.GrowMaxPetals()
		}
		p, m := s.Petals()
		got = append(got, petalCount{p, m})
	}
	shown := func(string, ItemSpawn) bool { return true }
	s = newFieldScene(t, []Option{WithItems(shown, picked)},
		itemObject(5, 48, 40, "big_petal"), itemObject(6, 80, 40, "big_petal"), itemObject(7, 112, 40, "big_petal"))
	hurtOnce(t, s)

	walkEastTo(t, s, 120)

	want := []petalCount{{2, 4}, {2, 5}, {2, 5}}
	if !slices.Equal(got, want) {
		t.Errorf("petals/maximum after each Big Petal = %v; want %v", got, want)
	}
}

func TestScene_ACritterStartedWithFivePetalsWakesFromANapWithFive(t *testing.T) {
	s := newFieldScene(t, []Option{WithMaxPetals(5)})
	if p, m := s.Petals(); p != 5 || m != 5 {
		t.Fatalf("at start: %d of %d petals; want 5 of 5", p, m)
	}

	s.hurtCritter(combat.MaxPetals)
	if !s.health.Napping() {
		t.Fatalf("after a hit of %d: %d petals, not napping; want a nap", combat.MaxPetals, s.health.Petals())
	}
	standFor(t, s, napTime.Seconds()+0.5)

	if p, m := s.Petals(); s.health.Napping() || p != 5 || m != 5 {
		t.Errorf("after the nap: napping %v, %d of %d petals; want awake with 5 of 5", s.health.Napping(), p, m)
	}
}
