package world_test

import (
	"testing"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// hatScene starts the shipped house with its art and the fox with its part
// images, and with extra options such as the hat images.
func hatScene(t *testing.T, opts ...world.Option) *world.Scene {
	t.Helper()
	art, err := assets.LoadWorldArt()
	if err != nil {
		t.Fatal(err)
	}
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
	opts = append([]world.Option{
		world.WithWorldArt(art),
		world.WithUIImages(uiImages),
		world.WithCharacters(assets.LoadCharacter),
		world.WithCharacterImages(assets.LoadCharacterImages),
	}, opts...)
	s, err := world.NewScene(nil, assets.LoadMap, "house", opts...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s
}

// shippedHatImages returns the shipped hat drawings, ready for drawing.
func shippedHatImages(t *testing.T) map[string]*ebiten.Image {
	t.Helper()
	items, err := assets.LoadItems()
	if err != nil {
		t.Fatal(err)
	}
	loaded, err := assets.LoadHatImages(items)
	if err != nil {
		t.Fatal(err)
	}
	images := make(map[string]*ebiten.Image, len(loaded))
	for id, img := range loaded {
		images[id] = ebiten.NewImageFromImage(img)
	}
	return images
}

// drawFrame draws the scene's world on a tablet-sized canvas.
func drawFrame(s *world.Scene) {
	s.DrawWorld(engine.Canvas{Image: ebiten.NewImage(tabletView.W, tabletView.H), Scale: 1})
}

func TestSceneHat_AWornHatIsDrawnOnTheCritterFacingEveryWay(t *testing.T) {
	facings := []struct {
		name string
		move geom.Vec
	}{
		{"down", geom.Vec{Y: 1}},
		{"up", geom.Vec{Y: -1}},
		{"side facing right", geom.Vec{X: 1}},
		{"side facing left, mirrored", geom.Vec{X: -1}},
	}
	for _, f := range facings {
		t.Run(f.name, func(t *testing.T) {
			s := hatScene(t, world.WithHatImages(shippedHatImages(t)))
			s.SetHat("glow_hat")
			tick(t, s, f.move)

			drawFrame(s)

			if got := s.Hat(); got != "glow_hat" {
				t.Errorf("Hat() = %q; want glow_hat", got)
			}
		})
	}
}

func TestSceneHat_AHatTheSceneHasNoImageForLeavesTheCritterBareHeadedInsteadOfFailingTheDraw(t *testing.T) {
	tests := []struct {
		name string
		opts []world.Option
		hat  string
	}{
		{"a hat from a newer game", []world.Option{world.WithHatImages(shippedHatImages(t))}, "top_hat"},
		{"a scene given no hat images", nil, "glow_hat"},
		{"the hat taken off", []world.Option{world.WithHatImages(shippedHatImages(t))}, ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := hatScene(t, tt.opts...)
			s.SetHat("leaf_crown")
			s.SetHat(tt.hat)

			drawFrame(s)

			if got := s.Hat(); got != tt.hat {
				t.Errorf("Hat() = %q; want %q", got, tt.hat)
			}
		})
	}
}
