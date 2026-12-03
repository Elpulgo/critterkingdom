package main

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/audio"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// glowSeedBosses are the three mini-dungeon bosses, by the test room each
// stands in, with the item each gives besides its Glow Seed, whether that
// item is a Big Petal that raises the max petals by one, and the weapon it
// gives, "" for none.
var glowSeedBosses = []struct {
	name      string
	room      string
	extraItem string
	petalRise int
	weapon    string
}{
	{"the Bristlecone", "bristleconeroom", "splash_boots", 0, ""},
	{"the Crab", "crabroom", "big_petal", 1, "sparkle_wand"},
	{"the Queen", "queenroom", "big_petal", 1, ""},
}

// wantWeapons is the weapons a fresh playthrough owns after befriending a
// boss that gives weapon, "" for none.
func wantWeapons(weapon string) []string {
	if weapon == "" {
		return nil
	}
	return []string{weapon}
}

// befriendBossIn befriends the shipped boss in room for play, with the
// options the game uses, on a fresh visit to the room, and returns the sounds
// played and the scene it played out on, so a caller can read the petal count
// the reward left behind. In Peaceful mode the boss, at (128,48), is hungry
// from the start; the critter starts 16 px below its feet and paws it once.
func befriendBossIn(t *testing.T, play *session.Session, room string) ([]string, *world.Scene) {
	t.Helper()
	device := &soundDevice{}
	var scene *world.Scene
	opts := append(bossOptions(play, shippedBossRewards(t), audio.NewManager(device), func() { scene.GrowMaxPetals() }),
		world.WithPeaceful(), world.WithStartAt(geom.Vec{X: 128, Y: 64}),
		world.WithMaxPetals(startPetals(play)))
	scene, err := world.NewScene(nil, assets.LoadMap, room, opts...)
	if err != nil {
		t.Fatalf("NewScene(%s): %v", room, err)
	}
	f := engine.Frame{Input: engine.Input{Paw: true}, View: engine.View{Scale: 4, W: 320, H: 180}, DT: 1.0 / 60}
	if err := scene.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
	return device.sounds, scene
}

func TestBoss_BefriendingAGlowSeedBossGivesAGlowSeedAndItsOwnReward(t *testing.T) {
	for _, tc := range glowSeedBosses {
		t.Run(tc.name, func(t *testing.T) {
			play := session.New(shippedContent(t))

			sounds, scene := befriendBossIn(t, play, tc.room)

			if want := []string{befriendSound, rewardSound}; !slices.Equal(sounds, want) {
				t.Errorf("sounds played = %q; want %q", sounds, want)
			}
			if got := play.Inventory().Count("glow_seed"); got != 1 {
				t.Errorf("Glow Seeds held = %d; want 1", got)
			}
			if got := play.Inventory().Count(tc.extraItem); got != 1 {
				t.Errorf("%s held = %d; want 1", tc.extraItem, got)
			}
			if _, max := scene.Petals(); max != combat.StartPetals+tc.petalRise {
				t.Errorf("max petals = %d; want %d", max, combat.StartPetals+tc.petalRise)
			}
			if got := weaponInUse(play); got != tc.weapon {
				t.Errorf("weapon in use = %q; want %q", got, tc.weapon)
			}
		})
	}
}

func TestBoss_BefriendingAGlowSeedBossAgainInTheSamePlaythroughGivesNoSecondRewardOrPetal(t *testing.T) {
	for _, tc := range glowSeedBosses {
		t.Run(tc.name, func(t *testing.T) {
			play := session.New(shippedContent(t))
			_, firstScene := befriendBossIn(t, play, tc.room)
			_, firstMax := firstScene.Petals()
			saves := 0
			play.OnSavePoint(func() { saves++ })

			sounds, scene := befriendBossIn(t, play, tc.room)

			if got := play.Inventory().Count("glow_seed"); got != 1 {
				t.Errorf("Glow Seeds held = %d; want still 1", got)
			}
			if got := play.Inventory().Count(tc.extraItem); got != 1 {
				t.Errorf("%s held = %d; want still 1", tc.extraItem, got)
			}
			if _, max := scene.Petals(); max != firstMax {
				t.Errorf("max petals = %d; want still %d, no second rise", max, firstMax)
			}
			if got, want := play.Inventory().Weapons(), wantWeapons(tc.weapon); !slices.Equal(got, want) {
				t.Errorf("weapons owned = %q; want still %q", got, want)
			}
			if want := []string{befriendSound}; !slices.Equal(sounds, want) {
				t.Errorf("sounds played = %q; want %q, no reward sound", sounds, want)
			}
			if saves != 0 {
				t.Errorf("save points on the second befriending = %d; want 0", saves)
			}
		})
	}
}

func TestBoss_BefriendingTheGrubAfterTheCrabKeepsTheSparkleWandInUse(t *testing.T) {
	// The Crab's Grotto does not need the Glow Cave's light, so a player can
	// earn the Sparkle Wand before the Grub's Sturdy Stick.
	play := session.New(shippedContent(t))
	befriendBossIn(t, play, "crabroom")

	befriendGrub(t, play)

	if got := weaponInUse(play); got != "sparkle_wand" {
		t.Errorf("weapon in use = %q; want %q, never back to an older weapon", got, "sparkle_wand")
	}
	if !shootsSparkle(play)() {
		t.Error("a swing shoots no sparkle; want the Sparkle Wand's sparkle")
	}
}
