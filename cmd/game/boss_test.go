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
	opts := append(bossOptions(play, audio.NewManager(device)),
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
	if want := []string{befriendSound}; !slices.Equal(device.sounds, want) {
		t.Errorf("sounds played = %q; want %q", device.sounds, want)
	}
	book := ui.NewStickerBook(species, play.Inventory().HasSticker, "", items, i18n.English)
	if got := len(book.Entries()); got != 5 {
		t.Errorf("sticker book entries = %d; want the 5 critter species", got)
	}
	if got := book.Progress(); got != "0/5" {
		t.Errorf("sticker book progress = %q; want %q, the Grub is no entry", got, "0/5")
	}
}
