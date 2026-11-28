package world

import (
	"math/rand/v2"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The glade is 6x4 tiles, 96x64 world pixels, with its start spawn at (24,40)
// and one meadow zone "patch" over (48,16)-(96,48) that holds 1 critter and
// refills a freed place after 2 s.
const gladeZone = `{"id": 9, "name": "patch", "type": "spawn_zone", "x": 384, "y": 128, "width": 384, "height": 256,
	"properties": [{"name": "habitat", "type": "string", "value": "meadow"},
		{"name": "max", "type": "int", "value": 1},
		{"name": "respawn_s", "type": "float", "value": 2}]}`

// newGladeScene starts a scene on the glade, with the extra objects (each
// with a leading comma) and opts, and one snail in the patch, and updates it
// once standing still.
func newGladeScene(t *testing.T, objects string, opts ...Option) *Scene {
	t.Helper()
	load := mapLoader(map[string][]byte{
		"glade": roomMap(6, 4, "glade", villageStart+`,`+gladeZone+objects, ``),
	})
	s, err := NewScene(nil, load, "glade", opts...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	s.AddWildCritters([]critter.Species{species("snail", "meadow", critter.Common)}, rand.New(rand.NewPCG(7, 0)))
	standStill(t, s, 1)
	if len(s.wild) != 1 {
		t.Fatalf("%d wild critters in the glade; want the patch's 1", len(s.wild))
	}
	return s
}

// faceFromTheLeft places the critter 16 px left of w, facing it.
func faceFromTheLeft(s *Scene, w *wildCritter) {
	s.player.Place(w.Pos.Sub(geom.Vec{X: 16}))
	s.player.Facing = entity.FacingRight
}

func TestScene_PawInFrontOfAWildCritterReportsItOnceInsteadOfHopping(t *testing.T) {
	var got []WildEncounter
	s := newGladeScene(t, ``, WithWildEncounter(func(e WildEncounter) {
		got = append(got, e)
	}))
	w := s.wild[0]
	faceFromTheLeft(s, w)

	if err := s.Update(pawFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}
	afterPaw := slices.Clone(got)
	standStill(t, s, 30)

	if len(afterPaw) != 1 || afterPaw[0].ID != w.id || afterPaw[0].Species == nil || afterPaw[0].Species.ID != "snail" {
		t.Fatalf("sink calls on the paw tick = %+v; want one with the snail's spawn id %d", afterPaw, w.id)
	}
	if len(got) != 1 {
		t.Errorf("sink calls after 30 more idle ticks = %+v; want only the one from the paw", got)
	}
	if h := s.player.HopHeight(); h != 0 || s.greet != 0 {
		t.Errorf("hop height %v, greeting %v s left; want no hop and no greeting when paw meets a wild critter", h, s.greet)
	}
}

func TestScene_PawInFrontOfAWildCritterWithoutAnEncounterSinkHopsAndGreets(t *testing.T) {
	s := newGladeScene(t, ``)
	faceFromTheLeft(s, s.wild[0])

	if err := s.Update(pawFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}

	if h := s.player.HopHeight(); h <= 0 || s.greet <= 0 {
		t.Errorf("hop height %v, greeting %v s left; want the critter to hop and greet", h, s.greet)
	}
}

func TestScene_PawPicksTheNearestOfAVillagerAndAWildCritter_TheVillagerOnATie(t *testing.T) {
	// The critter stands at (24,40) facing right.
	tests := []struct {
		name     string
		villager string   // a point npc object
		wildAt   geom.Vec // where the snail is put
		wantNPC  bool     // whether the villager, not the snail, is pawed
	}{
		// Grandma at Tiled (288,248), world (36,31), and the snail at
		// (36,49): both 15 px away, 12 ahead and 9 to the side.
		{"same distance", pointNPC(2, "grandma_hedgehog", 288, 248), geom.Vec{X: 36, Y: 49}, true},
		// Grandma at Tiled (320,320), world (40,40), 16 px ahead; the snail
		// 10 px ahead at (34,40).
		{"wild critter nearer", pointNPC(2, "grandma_hedgehog", 320, 320), geom.Vec{X: 34, Y: 40}, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var met []WildEncounter
			s := newGladeScene(t, `,`+tt.villager, WithWildEncounter(func(e WildEncounter) {
				met = append(met, e)
			}))
			s.player.Place(geom.Vec{X: 24, Y: 40})
			s.player.Facing = entity.FacingRight
			s.wild[0].Pos = tt.wildAt

			if err := s.Update(pawFrame); err != nil {
				t.Fatalf("Update: %v", err)
			}

			in, talked := s.TakeInteraction()
			if tt.wantNPC {
				if !talked || in.NPC != "grandma_hedgehog" || len(met) != 0 {
					t.Errorf("interaction %+v, %v and wild encounters %+v; want grandma pawed and no wild encounter", in, talked, met)
				}
				return
			}
			if talked || len(met) != 1 {
				t.Errorf("interaction %+v, %v and wild encounters %+v; want the snail pawed and no interaction", in, talked, met)
			}
		})
	}
}

func TestScene_ARemovedWildCritterIsGoneUntilItsZonesRespawnTimeHasPassed(t *testing.T) {
	s := newGladeScene(t, ``)
	removed := s.wild[0].id

	s.RemoveWildCritter(removed)
	standStill(t, s, 1)
	if len(s.wild) != 0 {
		t.Fatalf("%d wild critters on the update after the removal; want none", len(s.wild))
	}

	standStill(t, s, 113) // 1.9 s after the removal, short of the patch's 2 s
	if len(s.wild) != 0 {
		t.Fatalf("%d wild critters 1.9 s after the removal; want none before the 2 s respawn time", len(s.wild))
	}

	standStill(t, s, 12) // 2.1 s after the removal
	if len(s.wild) != 1 {
		t.Fatalf("%d wild critters 2.1 s after the removal; want the patch refilled with 1", len(s.wild))
	}
	if s.wild[0].id == removed {
		t.Errorf("the refilled critter has the removed critter's id %d; want a new critter", removed)
	}
}

func TestScene_RemovingAnUnknownWildCritterChangesNothing(t *testing.T) {
	s := newGladeScene(t, ``)
	present := s.wild[0].id

	s.RemoveWildCritter(present + 100)
	standStill(t, s, 1)

	if len(s.wild) != 1 || s.wild[0].id != present {
		t.Errorf("wild critters after removing an unknown id: %d; want the critter %d still there", len(s.wild), present)
	}

	noWild, err := NewScene(nil, sceneLoader("house", "from_village"), "village")
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	noWild.RemoveWildCritter(present) // a scene without wild critters ignores it
	standStill(t, noWild, 1)
}
