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

func TestLoadStickerImages_EveryShippedSpeciesHasASticker(t *testing.T) {
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatal(err)
	}

	images, err := assets.LoadStickerImages(species)
	if err != nil {
		t.Fatalf("LoadStickerImages: %v", err)
	}
	var ids []string
	for id, img := range images {
		if img == nil || img.Bounds().Empty() {
			t.Errorf("sticker %s is empty", id)
		}
		ids = append(ids, id)
	}
	slices.Sort(ids)
	want := []string{"bird", "firefly", "frog", "snail", "squirrel"}
	if !slices.Equal(ids, want) {
		t.Errorf("sticker ids = %q; want %q", ids, want)
	}
}

func TestLoadStickerImages_ASpeciesWithoutAStickerIsNamed(t *testing.T) {
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatal(err)
	}
	species = append(species, critter.Species{ID: "mole"})

	_, err = assets.LoadStickerImages(species)
	if !errors.Is(err, fs.ErrNotExist) || !strings.Contains(err.Error(), `species "mole"`) {
		t.Fatalf("LoadStickerImages error = %v; want a missing-file error naming species \"mole\"", err)
	}
}
