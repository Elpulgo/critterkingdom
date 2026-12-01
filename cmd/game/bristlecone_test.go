package main

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/audio"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// befriendBristlecone befriends the shipped Bristlecone in the bristleconeroom
// for play, with the options the game uses, on a fresh visit to the room, and
// returns the sounds played. In Peaceful mode the Bristlecone, at (128,48),
// is hungry from the start; the critter starts 16 px below its feet and paws
// it once.
func befriendBristlecone(t *testing.T, play *session.Session) []string {
	t.Helper()
	device := &soundDevice{}
	opts := append(bossOptions(play, audio.NewManager(device), nil),
		world.WithPeaceful(), world.WithStartAt(geom.Vec{X: 128, Y: 64}))
	scene, err := world.NewScene(nil, assets.LoadMap, "bristleconeroom", opts...)
	if err != nil {
		t.Fatalf("NewScene(bristleconeroom): %v", err)
	}
	f := engine.Frame{Input: engine.Input{Paw: true}, View: engine.View{Scale: 4, W: 320, H: 180}, DT: 1.0 / 60}
	if err := scene.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
	return device.sounds
}

func TestBoss_BefriendingTheBristleconeGivesAGlowSeedAndTheSplashBoots(t *testing.T) {
	play := session.New(shippedContent(t))

	sounds := befriendBristlecone(t, play)

	if want := []string{befriendSound, rewardSound}; !slices.Equal(sounds, want) {
		t.Errorf("sounds played = %q; want %q", sounds, want)
	}
	if got := play.Inventory().Count("glow_seed"); got != 1 {
		t.Errorf("Glow Seeds held = %d; want 1", got)
	}
	if got := play.Inventory().Count("splash_boots"); got != 1 {
		t.Errorf("Splash Boots held = %d; want 1", got)
	}
}

func TestBoss_BefriendingTheBristleconeAgainInTheSamePlaythroughGivesNoSecondReward(t *testing.T) {
	play := session.New(shippedContent(t))
	befriendBristlecone(t, play)
	saves := 0
	play.OnSavePoint(func() { saves++ })

	sounds := befriendBristlecone(t, play)

	if got := play.Inventory().Count("glow_seed"); got != 1 {
		t.Errorf("Glow Seeds held = %d; want still 1", got)
	}
	if got := play.Inventory().Count("splash_boots"); got != 1 {
		t.Errorf("Splash Boots held = %d; want still 1", got)
	}
	if want := []string{befriendSound}; !slices.Equal(sounds, want) {
		t.Errorf("sounds played = %q; want %q, no reward sound", sounds, want)
	}
	if saves != 0 {
		t.Errorf("save points on the second befriending = %d; want 0", saves)
	}
}
