package world

import (
	"fmt"
	"math/rand/v2"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/critter"
)

// bedObject returns a bed prop covering the world rectangle (x,y)-(x+16,y+32),
// one tile wide and two tall like the house's bed.
func bedObject(id, x, y int) string {
	return fmt.Sprintf(`{"id": %d, "name": "bed", "type": "bed", "x": %d, "y": %d, "width": 128, "height": 256}`,
		id, x*tiledScale, y*tiledScale)
}

// The critter of newPropScene starts at (24,40) facing down. bedInFront
// covers (16,48)-(32,80), its top edge 8 px in front of the critter's feet.
var bedInFront = bedObject(10, 16, 48)

// pressPaw updates s for one tick with the paw button pressed.
func pressPaw(t *testing.T, s *Scene) {
	t.Helper()
	if err := s.Update(pawFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

func TestScene_SleepingInTheBedTurnsDayIntoNightAndNightIntoDay(t *testing.T) {
	s := newPropScene(t, ``, bedInFront)
	if got := s.TimeOfDay(); got != critter.Day {
		t.Fatalf("TimeOfDay() on a new scene = %q; want %q", got, critter.Day)
	}

	pressPaw(t, s)
	if got := s.TimeOfDay(); got != critter.Night {
		t.Fatalf("TimeOfDay() after pawing the bed = %q; want %q", got, critter.Night)
	}

	standStill(t, s, 1)
	pressPaw(t, s)
	if got := s.TimeOfDay(); got != critter.Day {
		t.Errorf("TimeOfDay() after pawing the bed twice = %q; want %q", got, critter.Day)
	}
}

func TestScene_PawSleepsOnlyWithABedInFrontAndNoVillagerInReach(t *testing.T) {
	tests := []struct {
		name      string
		objects   string
		props     string
		want      critter.TimeOfDay
		wantNPC   string // the villager the paw talks to, or "" for none
		wantSwing bool   // whether the critter swings its stick
	}{
		{
			name:  "bed in front sleeps without a swing",
			props: bedInFront,
			want:  critter.Night,
		},
		{
			// (16,72)-(32,104): its nearest point is 32 px away.
			name:      "bed out of reach swings instead",
			props:     bedObject(10, 16, 72),
			want:      critter.Day,
			wantSwing: true,
		},
		{
			// (16,0)-(32,32): its nearest point is 8 px behind the critter.
			name:      "bed behind the critter swings instead",
			props:     bedObject(10, 16, 0),
			want:      critter.Day,
			wantSwing: true,
		},
		{
			// Grandma stands at world (36,58), farther than the bed's top
			// edge but inside the cone and in reach.
			name:    "villager in reach wins over the bed",
			objects: `,` + pointNPC(2, "grandma_hedgehog", 36*tiledScale, 58*tiledScale),
			props:   bedInFront,
			want:    critter.Day,
			wantNPC: "grandma_hedgehog",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := newPropScene(t, tt.objects, tt.props)

			pressPaw(t, s)

			if got := s.TimeOfDay(); got != tt.want {
				t.Errorf("TimeOfDay() = %q; want %q", got, tt.want)
			}
			in, _ := s.TakeInteraction()
			if in.NPC != tt.wantNPC {
				t.Errorf("paw talked to %q; want %q", in.NPC, tt.wantNPC)
			}
			if got := s.player.Swinging(); got != tt.wantSwing {
				t.Errorf("swing under way = %t; want %t", got, tt.wantSwing)
			}
		})
	}
}

func TestScene_ANightOnlyCritterComesOutAfterSleepingAndLeavesAfterSleepingAgain(t *testing.T) {
	// The den zone covers world (96,16)-(144,48) and holds one meadow critter.
	den := `,{"id": 3, "name": "den", "type": "spawn_zone", "x": 768, "y": 128, "width": 384, "height": 256,
		"properties": [{"name": "habitat", "type": "string", "value": "meadow"},
			{"name": "max", "type": "int", "value": 1}]}`
	s := newPropScene(t, den, bedInFront)
	s.AddWildCritters([]critter.Species{species("moth", "meadow", critter.Common, critter.Night)}, rand.New(rand.NewPCG(7, 0)))

	inDen := func() int {
		n := 0
		for _, w := range s.wild {
			if w.zone == "den" {
				n++
			}
		}
		return n
	}

	standStill(t, s, 1)
	if got := inDen(); got != 0 {
		t.Fatalf("den has %d wild critters by day; want 0", got)
	}

	pressPaw(t, s)
	standStill(t, s, 1)
	if got := inDen(); got != 1 {
		t.Fatalf("den has %d wild critters the tick after sleeping into the night; want 1", got)
	}

	pressPaw(t, s)
	standStill(t, s, 1)
	if got := inDen(); got != 0 {
		t.Errorf("den has %d wild critters after sleeping into the day; want 0", got)
	}
}

func TestScene_TheWorldIsTintedAtNightOnLitMapsOnly(t *testing.T) {
	tests := []struct {
		name  string
		dark  bool
		sleep bool
		want  bool
	}{
		{name: "lit house by day is not tinted", want: false},
		{name: "lit house is tinted on the tick the critter sleeps", sleep: true, want: true},
		{name: "dark house at night keeps only its darkness", dark: true, sleep: true, want: false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			// A 10x6-tile house with the critter's spawn at (24,40) facing
			// the bed.
			room := fmt.Appendf(nil, `{
				"orientation": "orthogonal", "infinite": false,
				"width": 10, "height": 6, "tilewidth": 128, "tileheight": 128,
				"properties": [
					{"name": "biome", "type": "string", "value": "house"},
					{"name": "dark", "type": "bool", "value": %t}],
				"layers": [
					{"name": "props", "type": "objectgroup", "objects": [%s]},
					{"name": "objects", "type": "objectgroup", "objects": [%s]}
				]
			}`, tt.dark, bedInFront, villageStart)
			s, err := NewScene(nil, mapLoader(map[string][]byte{"house": room}), "house")
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			if tt.sleep {
				pressPaw(t, s)
				if got := s.TimeOfDay(); got != critter.Night {
					t.Fatalf("TimeOfDay() after pawing the bed = %q; want %q", got, critter.Night)
				}
			} else {
				standStill(t, s, 1)
			}

			if got := s.NightTint(); got != tt.want {
				t.Errorf("NightTint() at %q = %t; want %t", s.TimeOfDay(), got, tt.want)
			}
		})
	}
}

func TestScene_SleepingInTheBedCrossfadesOnTheTickTheTimeOfDayChanges(t *testing.T) {
	tests := []struct {
		name      string
		props     string
		wantTime  critter.TimeOfDay
		wantAlpha float64
	}{
		{name: "bed in front starts the crossfade", props: bedInFront, wantTime: critter.Night, wantAlpha: 1},
		// (16,72)-(32,104): its nearest point is 32 px away, so the paw swings.
		{name: "no bed in front starts none", props: bedObject(10, 16, 72), wantTime: critter.Day, wantAlpha: 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := newPropScene(t, ``, tt.props)

			pressPaw(t, s)

			if got := s.TimeOfDay(); got != tt.wantTime {
				t.Errorf("TimeOfDay() after the paw = %q; want %q", got, tt.wantTime)
			}
			if got := s.transition.alpha(); got != tt.wantAlpha {
				t.Errorf("crossfade alpha after the paw = %v; want %v", got, tt.wantAlpha)
			}
		})
	}
}
