package assets_test

import (
	"errors"
	"io/fs"
	"slices"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/critter"
)

func TestLoadStickerImages_ASpeciesWithoutAStickerIsNamed(t *testing.T) {
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatal(err)
	}
	species = append(species, critter.Species{ID: "test_mole"})

	_, err = assets.LoadStickerImages(species)
	if !errors.Is(err, fs.ErrNotExist) || !strings.Contains(err.Error(), `species "test_mole"`) {
		t.Fatalf("LoadStickerImages error = %v; want a missing-file error naming species \"test_mole\"", err)
	}
}

func TestLoadWallStickerImages_EveryShippedStickerDrawingCanGoOnTheWall(t *testing.T) {
	images, err := assets.LoadWallStickerImages()
	if err != nil {
		t.Fatalf("LoadWallStickerImages: %v", err)
	}

	var got []string
	for id, img := range images {
		if img == nil {
			t.Errorf("sticker %q has a nil image", id)
		}
		got = append(got, id)
	}
	slices.Sort(got)
	want := []string{"bat", "bird", "butterfly", "caterpillar", "dragonfly", "fawn", "firefly", "frog", "ladybug", "mole", "raccoon", "seal", "snail", "squirrel", "tree_waker", "turtle"}
	if !slices.Equal(got, want) {
		t.Errorf("wall stickers = %v; want %v", got, want)
	}
}
