package world

import (
	"math/rand/v2"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

func TestScene_APotWithoutHoldsRollsThePotTableWhenLiftedAndAPotWithHoldsHidesOnlyThat(t *testing.T) {
	// Every entry always drops, so the generator's draws do not matter.
	table := []combat.Drop{{Item: "heart", Chance: 1}, {Item: "berry", Chance: 1}}
	tests := []struct {
		name  string
		holds string
		// dropped is what reaches the WithDrops picked sink.
		dropped []string
	}{
		{"a pot without holds leaves a heart and a berry", "", []string{"berry"}},
		{"a pot holding a heart leaves only the heart", "heart", nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var rec dropRecorder
			s, err := NewScene(nil, potRoom(tt.holds), "room",
				WithPots(table), WithDrops(rand.New(rand.NewPCG(1, 0)), rec.picked))
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}
			s.health.Hit(1)

			// Lift the pot east of the critter, then walk over its cell
			// twice: what it left is picked up once.
			liftPot(t, s, geom.Vec{X: 1})
			walkEastTo(t, s, 80)
			walkWestTo(t, s, 44)

			if got := s.health.Petals(); got != 3 {
				t.Errorf("%d petals after walking over the pot's heart, hurt once; want 3", got)
			}
			if !slices.Equal(rec.got, tt.dropped) {
				t.Errorf("drops handed to the picked sink = %v; want %v", rec.got, tt.dropped)
			}
		})
	}
}
