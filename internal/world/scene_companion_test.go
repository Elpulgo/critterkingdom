package world

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// frog is a companion species; without world art its sprite is never looked
// up.
var frog = critter.Species{ID: "frog", Sprite: "critters/frog"}

// walkUntil updates s walking dir until done reports true, failing after 300
// ticks.
func walkUntil(t *testing.T, s *Scene, dir geom.Vec, done func(p geom.Vec) bool) {
	t.Helper()
	for range 300 {
		if done(s.player.Pos) {
			return
		}
		if err := s.Update(walkFrame(dir)); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}
	t.Fatalf("critter at %v after 300 ticks walking %v", s.player.Pos, dir)
}

func TestScene_TheCompanionFollowsAStepBehindOnThePathTheCritterWalked(t *testing.T) {
	// A 12x8-tile meadow, 192x128 world pixels, with the start spawn at
	// (24,40) and no walls.
	load := mapsLoader(map[string][]byte{"meadow": roomMap(12, 8, "meadow", villageStart, ``)})
	tests := []struct {
		name string
		walk func(t *testing.T, s *Scene)
		// behind is where the companion should stand, from where the
		// critter stands.
		behind geom.Vec
	}{
		{
			name: "40 px east in a straight line",
			walk: func(t *testing.T, s *Scene) {
				walkUntil(t, s, geom.Vec{X: 1}, func(p geom.Vec) bool { return p.X >= 64 })
			},
			behind: geom.Vec{X: -14},
		},
		{
			name: "30 px east, then 30 px south round a corner",
			walk: func(t *testing.T, s *Scene) {
				walkUntil(t, s, geom.Vec{X: 1}, func(p geom.Vec) bool { return p.X >= 54 })
				walkUntil(t, s, geom.Vec{Y: 1}, func(p geom.Vec) bool { return p.Y >= 70 })
			},
			// On the southward leg, not on the diagonal back to the corner.
			behind: geom.Vec{Y: -14},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s, err := NewScene(nil, load, "meadow")
			if err != nil {
				t.Fatalf("NewScene(meadow): %v", err)
			}
			if err := s.SetCompanion(&frog); err != nil {
				t.Fatalf("SetCompanion(frog): %v", err)
			}

			tc.walk(t, s)

			got, ok := s.CompanionPos()
			want := s.player.Pos.Add(tc.behind)
			if !ok || !nearVec(got, want) {
				t.Errorf("companion at %v, %v with the critter at %v; want at %v", got, ok, s.player.Pos, want)
			}
		})
	}
}

func TestScene_WithoutACompanionOrAfterSendingItAwayThereIsNoCompanion(t *testing.T) {
	s := newVillageScene(t, sceneLoader("house", "from_village"))
	if pos, ok := s.CompanionPos(); ok {
		t.Fatalf("companion at %v in a new scene; want none", pos)
	}
	if err := s.SetCompanion(&frog); err != nil {
		t.Fatalf("SetCompanion(frog): %v", err)
	}
	if err := s.SetCompanion(nil); err != nil {
		t.Fatalf("SetCompanion(nil): %v", err)
	}
	walkUntil(t, s, geom.Vec{X: -1}, func(p geom.Vec) bool { return p.X <= 14 })
	if pos, ok := s.CompanionPos(); ok {
		t.Errorf("companion at %v after it was sent away; want none", pos)
	}
}

func TestScene_TheCompanionArrivesWithTheCritterOnTheNextMap(t *testing.T) {
	s := newVillageScene(t, sceneLoader("house", "from_village"))
	if err := s.SetCompanion(&frog); err != nil {
		t.Fatalf("SetCompanion(frog): %v", err)
	}

	updateUntilMap(t, s, "house", walkFrame(geom.Vec{X: 1}))

	// The house's from_village spawn is at (24,28).
	want := geom.Vec{X: 24, Y: 28}
	if got, ok := s.CompanionPos(); !ok || got != want {
		t.Errorf("companion on entering the house at %v, %v; want at the critter's feet %v", got, ok, want)
	}
}

func TestScene_TheCompanionWakesFromANapAtTheCrittersFeet(t *testing.T) {
	s := newNapScene(t)
	if err := s.SetCompanion(&frog); err != nil {
		t.Fatalf("SetCompanion(frog): %v", err)
	}
	standUntilLastPetal(t, s)

	for tick := 0; s.health.Napping(); tick++ {
		if tick == 200 {
			t.Fatal("still napping after 200 ticks")
		}
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}

	if got, ok := s.CompanionPos(); !ok || got != napEntrance {
		t.Errorf("companion on waking at %v, %v; want at the wake position %v", got, ok, napEntrance)
	}
}
