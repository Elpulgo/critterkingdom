package assets_test

import (
	"errors"
	"io/fs"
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
	species = append(species, critter.Species{ID: "mole"})

	_, err = assets.LoadStickerImages(species)
	if !errors.Is(err, fs.ErrNotExist) || !strings.Contains(err.Error(), `species "mole"`) {
		t.Fatalf("LoadStickerImages error = %v; want a missing-file error naming species \"mole\"", err)
	}
}
