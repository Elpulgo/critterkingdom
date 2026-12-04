package world_test

import (
	"testing"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// A new playthrough starts a new scene from the art the game prepared at
// start, after the decoded art is gone: it draws its tiles and villagers from
// the same images as the scene before it, and the scene before it still
// draws.
func TestPreparedWorldArt_ANewPlaythroughDrawsFromTheArtPreparedAtStart(t *testing.T) {
	art, err := assets.LoadWorldArt()
	if err != nil {
		t.Fatal(err)
	}
	prepared, err := world.PrepareWorldArt(art)
	if err != nil {
		t.Fatalf("PrepareWorldArt: %v", err)
	}
	// The game keeps no decoded art; empty it so nothing can prepare it
	// again.
	clear(art.Images)
	clear(art.Parts)
	clear(art.CreatureParts)

	items, err := assets.LoadItems()
	if err != nil {
		t.Fatal(err)
	}
	ui, err := assets.LoadUIImages(items)
	if err != nil {
		t.Fatal(err)
	}
	uiImages := make(map[string]*ebiten.Image, len(ui))
	for k, img := range ui {
		uiImages[k] = ebiten.NewImageFromImage(img)
	}
	playthrough := func() *world.Scene {
		t.Helper()
		// The village has tiles, props and villagers to draw.
		s, err := world.NewScene(nil, assets.LoadMap, "village",
			world.WithPreparedWorldArt(prepared),
			world.WithUIImages(uiImages),
			world.WithCharacters(assets.LoadCharacter),
			world.WithCharacterImages(assets.LoadCharacterImages),
		)
		if err != nil {
			t.Fatalf("NewScene: %v", err)
		}
		tick(t, s, geom.Vec{X: 1})
		return s
	}

	first := playthrough()
	drawFrame(first)
	second := playthrough()
	drawFrame(second)
	drawFrame(first)
}
