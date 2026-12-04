package main

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/audio"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/ui"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

func TestBoss_TheBefriendedGrubsStickerIsUnlockedInThePlaythroughButIsNoStickerBookEntry(t *testing.T) {
	defs, items := shippedContent(t)
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	play := session.New(defs, items)
	play.SetSpecies(speciesIDs(species))
	saves := 0
	play.OnSavePoint(func() { saves++ })
	device := &soundDevice{}

	// In Peaceful mode the shipped Grub, at (128,48) in the Grub room, is
	// hungry from the start; the critter starts 16 px below its feet.
	opts := append(bossOptions(play, shippedBossRewards(t), audio.NewManager(device), nil),
		world.WithPeaceful(), world.WithStartAt(geom.Vec{X: 128, Y: 64}))
	scene, err := world.NewScene(nil, assets.LoadMap, "grubroom", opts...)
	if err != nil {
		t.Fatalf("NewScene(grubroom): %v", err)
	}
	f := engine.Frame{Input: engine.Input{Paw: true}, View: engine.View{Scale: 4, W: 320, H: 180}, DT: 1.0 / 60}
	if err := scene.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}

	if !scene.Boss().Friend() {
		t.Fatal("the Grub is not a friend after the paw")
	}
	if !play.Inventory().HasSticker("grumbling_grub") {
		t.Error(`HasSticker("grumbling_grub") = false after befriending the Grub; want true`)
	}
	if saves != 1 {
		t.Errorf("save points after befriending the Grub = %d; want 1", saves)
	}
	// The rewards follow the befriending, with their own sound.
	if want := []string{befriendSound, rewardSound}; !slices.Equal(device.sounds, want) {
		t.Errorf("sounds played = %q; want %q", device.sounds, want)
	}
	book := ui.NewStickerBook(species, play.Inventory().HasSticker, "", items, i18n.English)
	if got := len(book.Entries()); got != 15 {
		t.Errorf("sticker book entries = %d; want the 15 critter species", got)
	}
	if got := book.Progress(); got != "0/15" {
		t.Errorf("sticker book progress = %q; want %q, the Grub is no entry", got, "0/15")
	}
}

// befriendGrub befriends the shipped Grub in the Grub room for play, with the
// options the game uses, on a fresh visit to the room, and returns the
// sounds played. In Peaceful mode the Grub, at (128,48), is hungry from the
// start; the critter starts 16 px below its feet and paws it once.
func befriendGrub(t *testing.T, play *session.Session) []string {
	t.Helper()
	device := &soundDevice{}
	opts := append(bossOptions(play, shippedBossRewards(t), audio.NewManager(device), nil),
		world.WithPeaceful(), world.WithStartAt(geom.Vec{X: 128, Y: 64}))
	scene, err := world.NewScene(nil, assets.LoadMap, "grubroom", opts...)
	if err != nil {
		t.Fatalf("NewScene(grubroom): %v", err)
	}
	f := engine.Frame{Input: engine.Input{Paw: true}, View: engine.View{Scale: 4, W: 320, H: 180}, DT: 1.0 / 60}
	if err := scene.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
	if !scene.Boss().Friend() {
		t.Fatal("the Grub is not a friend after the paw")
	}
	return device.sounds
}

func TestBoss_BefriendingTheGrubGivesAGlowSeedTheGlowHatAndATwoDamageSwing(t *testing.T) {
	play := session.New(shippedContent(t))

	befriendGrub(t, play)

	if got := play.Inventory().Count("glow_seed"); got != 1 {
		t.Errorf("Glow Seeds held = %d; want 1", got)
	}
	if got := play.Inventory().Count("glow_hat"); got != 1 {
		t.Errorf("Glow Hats held = %d; want 1", got)
	}
	if got := swingDamage(play)(); got != 2 {
		t.Errorf("swing damage = %d; want 2, the Sturdy Stick's", got)
	}
}

func TestBoss_BefriendingTheGrubAgainInTheSamePlaythroughGivesNoSecondReward(t *testing.T) {
	play := session.New(shippedContent(t))
	befriendGrub(t, play)
	saves := 0
	play.OnSavePoint(func() { saves++ })

	sounds := befriendGrub(t, play)

	if got := play.Inventory().Count("glow_seed"); got != 1 {
		t.Errorf("Glow Seeds held = %d; want still 1", got)
	}
	if got := play.Inventory().Count("glow_hat"); got != 1 {
		t.Errorf("Glow Hats held = %d; want still 1", got)
	}
	if want := []string{befriendSound}; !slices.Equal(sounds, want) {
		t.Errorf("sounds played = %q; want %q, no reward sound", sounds, want)
	}
	if saves != 0 {
		t.Errorf("save points on the second befriending = %d; want 0", saves)
	}
}
