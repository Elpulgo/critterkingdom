package world

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/entity"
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

func TestScene_TheCompanionFollowsAStepBehindTheWalkingCritter(t *testing.T) {
	// A 12x8-tile meadow, 192x128 world pixels, with the start spawn at
	// (24,40) and no walls. How the trail goes round corners is the
	// follower's rule, tested in internal/entity.
	load := mapsLoader(map[string][]byte{"meadow": roomMap(12, 8, "meadow", villageStart, ``)})
	s, err := NewScene(nil, load, "meadow")
	if err != nil {
		t.Fatalf("NewScene(meadow): %v", err)
	}
	if err := s.SetCompanion(&frog); err != nil {
		t.Fatalf("SetCompanion(frog): %v", err)
	}

	walkUntil(t, s, geom.Vec{X: 1}, func(p geom.Vec) bool { return p.X >= 64 })

	got, ok := s.CompanionPos()
	want := s.player.Pos.Add(geom.Vec{X: -14})
	if !ok || !nearVec(got, want) {
		t.Errorf("companion at %v, %v with the critter at %v; want at %v", got, ok, s.player.Pos, want)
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
	// The companion joins once the last petal is lost: before that it would
	// nip away the slime that has to take the petals.
	standUntilLastPetal(t, s)
	if err := s.SetCompanion(&frog); err != nil {
		t.Fatalf("SetCompanion(frog): %v", err)
	}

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

// standBeforeTheCompanion sets frog as s's companion, puts it at at and the
// critter at (24,40) facing right.
func standBeforeTheCompanion(t *testing.T, s *Scene, at geom.Vec) {
	t.Helper()
	if err := s.SetCompanion(&frog); err != nil {
		t.Fatalf("SetCompanion(frog): %v", err)
	}
	s.player.Place(geom.Vec{X: 24, Y: 40})
	s.player.Facing = entity.FacingRight
	s.companion.follower.Place(at)
}

func TestScene_PettingTheCompanionGivesHeartsAboveItInsteadOfASwing(t *testing.T) {
	a := &recordingAudio{}
	s := newAudioScene(t, map[string][]byte{"meadow": roomMap(6, 4, "meadow", villageStart, ``)}, "meadow", a)
	// The companion stands 12 px in front of the critter.
	standBeforeTheCompanion(t, s, geom.Vec{X: 36, Y: 40})

	if err := s.Update(pawFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}

	if want := []burst{{kind: burstHearts, pos: geom.Vec{X: 36, Y: 24}}}; !slices.Equal(burstsUnderWay(s), want) {
		t.Errorf("bursts after the paw = %+v; want one hearts burst 16 px above the companion's feet: %+v", burstsUnderWay(s), want)
	}
	for _, pt := range s.fx.particles() {
		if pt.kind != particleHeart {
			t.Errorf("particle %+v in the burst; want only hearts", pt)
		}
	}
	if want := []string{"hearts"}; !slices.Equal(a.sounds, want) {
		t.Errorf("sounds played = %q; want %q", a.sounds, want)
	}
	if s.player.Swinging() {
		t.Errorf("the critter swung its stick; want petting instead of a swing")
	}
}

func TestScene_AVillagerItemOrWildCritterInFrontWinsOverPettingTheCompanion(t *testing.T) {
	// The critter stands at (24,40) facing right; the companion is at
	// (36,49) and the other target at (36,31): both 15 px away, 12 ahead and
	// 9 to the side.
	other := geom.Vec{X: 36, Y: 31}
	tests := []struct {
		name string
		// start starts the glade with the other target in it and returns a
		// check that the paw acted on that target.
		start func(t *testing.T) (*Scene, func() bool)
	}{
		{
			name: "villager",
			start: func(t *testing.T) (*Scene, func() bool) {
				// Grandma at Tiled (288,248) is at world (36,31).
				s := newGladeScene(t, `,`+pointNPC(2, "grandma_hedgehog", 288, 248))
				return s, func() bool {
					in, ok := s.TakeInteraction()
					return ok && in.NPC == "grandma_hedgehog"
				}
			},
		},
		{
			name: "shown item",
			start: func(t *testing.T) (*Scene, func() bool) {
				rec := &pickupRecorder{}
				s := newGladeScene(t, `,`+itemObject(2, other.X, other.Y, "berry"), WithItems(rec.shown, rec.picked))
				return s, func() bool { return len(rec.got) == 1 }
			},
		},
		{
			name: "wild critter",
			start: func(t *testing.T) (*Scene, func() bool) {
				var met []WildEncounter
				s := newGladeScene(t, ``, WithWildEncounter(func(e WildEncounter) { met = append(met, e) }))
				s.wild[0].Pos = other
				return s, func() bool { return len(met) == 1 }
			},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s, actedOn := tc.start(t)
			standBeforeTheCompanion(t, s, geom.Vec{X: 36, Y: 49})

			if err := s.Update(pawFrame); err != nil {
				t.Fatalf("Update: %v", err)
			}

			if !actedOn() {
				t.Errorf("the paw did not act on the %s", tc.name)
			}
			for _, b := range s.fx.bursts {
				if b.kind == burstHearts {
					t.Errorf("a hearts burst at %v; want no petting when a %s is in front", b.pos, tc.name)
				}
			}
		})
	}
}

func TestScene_AnEnemyOrFightingBossInFrontIsSwungAtEvenWithTheCompanionBetween(t *testing.T) {
	// The critter has turned back the way it came, so the companion, a step
	// behind on its trail, stands 12 px in front of it, inside the paw's
	// reach, between it and what it fights.
	tests := []struct {
		name string
		// start returns the scene with the critter facing its foe.
		start func(t *testing.T) *Scene
	}{
		{
			name: "a sleeping slime",
			start: func(t *testing.T) *Scene {
				// The critter faces down from (24,40); the slime's hurt-box
				// centre (24,48) is 16 px below the swing's origin (24,32).
				s := newDummyScene(t, `,`+enemyObject(2, 24, 56, "sulky_slime"))
				s.player.Facing = entity.FacingDown
				return s
			},
		},
		{
			name: "the Grub with all its stars",
			start: func(t *testing.T) *Scene {
				// The critter faces up 16 px below the Grub's feet; the
				// Grub's hurt-box centre is 24 px above the swing's origin.
				s, _ := newGrubRoomScene(t)
				s.player.Place(s.Boss().Pos.Add(geom.Vec{Y: 16}))
				s.player.Facing = entity.FacingUp
				return s
			},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := tc.start(t)
			if err := s.SetCompanion(&frog); err != nil {
				t.Fatalf("SetCompanion(frog): %v", err)
			}
			s.companion.follower.Place(s.player.Pos.Add(s.player.Facing.Dir().Scale(12)))

			got := burstsStartedWhile(t, s, pawFrame, forTicks(1))

			if !s.player.Swinging() {
				t.Errorf("the critter did not swing at %s with the companion between", tc.name)
			}
			for _, b := range got {
				if b.kind == burstHearts {
					t.Errorf("a hearts burst at %v; want a swing, not petting the companion", b.pos)
				}
			}
		})
	}
}

func TestScene_OnADarkMapAFireflyCompanionLightsTheDarkAroundItAndOtherCompanionsDoNot(t *testing.T) {
	firefly := critter.Species{ID: "firefly", Sprite: "critters/firefly", Ability: critter.AbilityLight}
	snail := critter.Species{ID: "snail", Sprite: "critters/snail"}
	// After a second walking west from the cave's spawn at 24,40 the
	// critter's feet stop at the west edge, 6,40, with the companion 14 px
	// behind at 20,40. Both lights sit 8 above the feet.
	lantern := Light{Pos: geom.Vec{X: 6, Y: 32}, Radius: 56}
	fireflyLight := Light{Pos: geom.Vec{X: 20, Y: 32}, Radius: 40}
	tests := []struct {
		name      string
		startMap  string
		companion *critter.Species
		want      []Light
	}{
		{"firefly on a dark map", "dark_cave", &firefly, []Light{lantern, fireflyLight}},
		{"snail on a dark map", "dark_cave", &snail, []Light{lantern}},
		{"no companion on a dark map", "dark_cave", nil, []Light{lantern}},
		{"firefly on a lit map", "lit_meadow", &firefly, nil},
		{"snail on a lit map", "lit_meadow", &snail, nil},
		{"no companion on a lit map", "lit_meadow", nil, nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s, err := NewScene(nil, sceneLoader("house", "from_village"), tt.startMap)
			if err != nil {
				t.Fatalf("NewScene(%s): %v", tt.startMap, err)
			}
			if err := s.SetCompanion(tt.companion); err != nil {
				t.Fatalf("SetCompanion: %v", err)
			}
			for range 60 {
				if err := s.Update(walkFrame(geom.Vec{X: -1})); err != nil {
					t.Fatalf("Update: %v", err)
				}
			}

			if got := s.Lights(); !slices.Equal(got, tt.want) {
				t.Errorf("Lights() = %v; want %v", got, tt.want)
			}
		})
	}
}
