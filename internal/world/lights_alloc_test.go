package world

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/critter"
)

// The light mask asks a dark map for its lights every drawn frame, so doing
// that must not make a new slice each time.
func TestScene_AskingADarkMapForItsLightsEveryFrameAllocatesNothing(t *testing.T) {
	firefly := critter.Species{ID: "firefly", Sprite: "critters/firefly", Ability: critter.AbilityLight}
	tests := []struct {
		name      string
		companion *critter.Species
		lights    int
	}{
		{"lantern only", nil, 1},
		{"lantern and a glowing companion", &firefly, 2},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s, err := NewScene(nil, sceneLoader("house", "from_village"), "dark_cave")
			if err != nil {
				t.Fatalf("NewScene(dark_cave): %v", err)
			}
			if err := s.SetCompanion(tt.companion); err != nil {
				t.Fatalf("SetCompanion: %v", err)
			}
			s.Lights() // the first call sizes the scene's buffer

			n := 0
			allocs := testing.AllocsPerRun(100, func() {
				n = len(s.Lights())
			})
			if n != tt.lights {
				t.Fatalf("Lights() gave %d lights; want %d", n, tt.lights)
			}
			if allocs != 0 {
				t.Errorf("Lights() made %v allocations per call; want 0", allocs)
			}
		})
	}
}
