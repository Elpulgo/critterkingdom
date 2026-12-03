package world_test

import (
	"fmt"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// soundLog records the sound effects a scene plays. It stands in for the
// speakers, so a test can hear whether a paw swung the stick.
type soundLog struct{ played []string }

func (a *soundLog) SetMusic(string)       {}
func (a *soundLog) Tick(float64, bool)    {}
func (a *soundLog) PlaySound(name string) { a.played = append(a.played, name) }

// pawedSlot is one report of the WithWallSlots onPaw sink.
type pawedSlot struct {
	mapName  string
	objectID int
}

// houseWallSlots returns the wall slots of the shipped house.
func houseWallSlots(t *testing.T) []world.WallSlot {
	t.Helper()
	m, err := assets.LoadMap("house")
	if err != nil {
		t.Fatalf("LoadMap(house): %v", err)
	}
	return m.WallSlots()
}

// pawInHouse starts the shipped house with the critter's feet at at, turns it
// by one tick of walking along face, and presses the paw once. It returns the
// slots the onPaw sink was told of, when withSlots gives the scene
// WithWallSlots, and the sounds the scene played on the paw's tick.
func pawInHouse(t *testing.T, at, face geom.Vec, withSlots bool) (pawed []pawedSlot, sounds []string) {
	t.Helper()
	audio := &soundLog{}
	opts := []world.Option{world.WithStartAt(at), world.WithAudio(audio)}
	if withSlots {
		opts = append(opts, world.WithWallSlots(
			func(string, int) string { return "" },
			func(mapName string, objectID int) { pawed = append(pawed, pawedSlot{mapName, objectID}) },
		))
	}
	s, err := world.NewScene(nil, assets.LoadMap, "house", opts...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	tick(t, s, face)
	audio.played = nil
	if err := s.Update(engine.Frame{Input: engine.Input{Paw: true}, View: tabletView, DT: 1.0 / 60}); err != nil {
		t.Fatalf("Update: %v", err)
	}
	return pawed, audio.played
}

func TestSceneWallSlot_PawingUpAtAHouseWallSlotReportsThatSlotInsteadOfSwinging(t *testing.T) {
	slots := houseWallSlots(t)
	if len(slots) == 0 {
		t.Fatal("the house has no wall slots")
	}
	for _, slot := range slots {
		t.Run(fmt.Sprintf("object %d", slot.ObjectID), func(t *testing.T) {
			// Feet 12 px below the wall, in the middle of the cell under
			// the slot: the 10 px tall feet box stays clear of the wall.
			below := geom.Vec{X: (slot.Rect.Min.X + slot.Rect.Max.X) / 2, Y: slot.Rect.Max.Y + 12}

			pawed, sounds := pawInHouse(t, below, geom.Vec{Y: -1}, true)

			if want := []pawedSlot{{"house", slot.ObjectID}}; !slices.Equal(pawed, want) {
				t.Errorf("paw reported slots %v; want %v", pawed, want)
			}
			if slices.Contains(sounds, "swing") {
				t.Error("pawing a wall slot swung the stick")
			}
		})
	}
}

func TestSceneWallSlot_ASlotOutOfReachBehindTheCritterOrInASceneWithoutWallSlotsIsNotPawed(t *testing.T) {
	// The house's last slot hangs over column 7. Two cells further down,
	// at (120, 76), its nearest point is 44 px away, out of reach, and the
	// shelf and table are out of reach too.
	slots := houseWallSlots(t)
	if len(slots) < 4 {
		t.Fatalf("the house has %d wall slots; want 4", len(slots))
	}
	slot := slots[3]
	x := (slot.Rect.Min.X + slot.Rect.Max.X) / 2
	below := geom.Vec{X: x, Y: slot.Rect.Max.Y + 12}
	tests := []struct {
		name      string
		at, face  geom.Vec
		withSlots bool
	}{
		{"slot out of reach", geom.Vec{X: x, Y: slot.Rect.Max.Y + 44}, geom.Vec{Y: -1}, true},
		{"slot behind the critter facing down", below, geom.Vec{Y: 1}, true},
		{"scene without WithWallSlots", below, geom.Vec{Y: -1}, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			pawed, sounds := pawInHouse(t, tt.at, tt.face, tt.withSlots)

			if len(pawed) != 0 {
				t.Errorf("paw reported slots %v; want none", pawed)
			}
			if !slices.Contains(sounds, "swing") {
				t.Errorf("paw played %v; want it to swing the stick as before", sounds)
			}
		})
	}
}
