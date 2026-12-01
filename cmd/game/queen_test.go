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

// befriendQueen befriends the shipped Queen Grumblebee in the queenroom for
// play, with the options the game uses, on a fresh visit to the room, and
// returns the sounds played and the scene it played out on, so a caller can
// read the petal count the reward left behind. In Peaceful mode the Queen,
// at (128,48), is hungry from the start; the critter starts 16 px below its
// feet and paws it once.
func befriendQueen(t *testing.T, play *session.Session) ([]string, *world.Scene) {
	t.Helper()
	device := &soundDevice{}
	var scene *world.Scene
	opts := append(bossOptions(play, audio.NewManager(device), func() { scene.GrowMaxPetals() }),
		world.WithPeaceful(), world.WithStartAt(geom.Vec{X: 128, Y: 64}),
		world.WithMaxPetals(startPetals(play)))
	scene, err := world.NewScene(nil, assets.LoadMap, "queenroom", opts...)
	if err != nil {
		t.Fatalf("NewScene(queenroom): %v", err)
	}
	f := engine.Frame{Input: engine.Input{Paw: true}, View: engine.View{Scale: 4, W: 320, H: 180}, DT: 1.0 / 60}
	if err := scene.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
	return device.sounds, scene
}

func TestBoss_BefriendingTheQueenGivesAGlowSeedAndABigPetalThatRaisesTheMaxByOne(t *testing.T) {
	play := session.New(shippedContent(t))

	sounds, scene := befriendQueen(t, play)

	if want := []string{befriendSound, rewardSound}; !slices.Equal(sounds, want) {
		t.Errorf("sounds played = %q; want %q", sounds, want)
	}
	if got := play.Inventory().Count("glow_seed"); got != 1 {
		t.Errorf("Glow Seeds held = %d; want 1", got)
	}
	if got := play.Inventory().Count(bigPetal); got != 1 {
		t.Errorf("Big Petals held = %d; want 1", got)
	}
	if _, max := scene.Petals(); max != combat.StartPetals+1 {
		t.Errorf("max petals = %d; want %d, one more than the start", max, combat.StartPetals+1)
	}
}

func TestBoss_BefriendingTheQueenAgainInTheSamePlaythroughGivesNoSecondRewardOrPetal(t *testing.T) {
	play := session.New(shippedContent(t))
	_, firstScene := befriendQueen(t, play)
	_, firstMax := firstScene.Petals()
	saves := 0
	play.OnSavePoint(func() { saves++ })

	sounds, scene := befriendQueen(t, play)

	if got := play.Inventory().Count("glow_seed"); got != 1 {
		t.Errorf("Glow Seeds held = %d; want still 1", got)
	}
	if got := play.Inventory().Count(bigPetal); got != 1 {
		t.Errorf("Big Petals held = %d; want still 1", got)
	}
	if _, max := scene.Petals(); max != firstMax {
		t.Errorf("max petals = %d; want still %d, no second rise", max, firstMax)
	}
	if want := []string{befriendSound}; !slices.Equal(sounds, want) {
		t.Errorf("sounds played = %q; want %q, no reward sound", sounds, want)
	}
	if saves != 0 {
		t.Errorf("save points on the second befriending = %d; want 0", saves)
	}
}
