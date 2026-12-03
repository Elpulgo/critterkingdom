package assets_test

import (
	"errors"
	"image"
	"io/fs"
	"slices"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
)

func TestLoadItems_ShippedHatsAreGrandmasHatTheGlowHatAndTheLeafCrown(t *testing.T) {
	c, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}

	var ids []string
	for _, it := range c.Hats() {
		ids = append(ids, it.ID)
	}

	if want := []string{"grandmas_hat", "glow_hat", "leaf_crown"}; !slices.Equal(ids, want) {
		t.Fatalf("Hats() = %v; want %v", ids, want)
	}
}

// Each shipped hat is drawn on a 16 by 16 world px page (128 by 128 PNG px)
// with a transparent background, so only the hat shows over the critter.
func TestLoadHatImages_EveryShippedHatHasATransparent128PxDrawing(t *testing.T) {
	c, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}

	images, err := assets.LoadHatImages(c)
	if err != nil {
		t.Fatalf("LoadHatImages: %v", err)
	}

	for _, id := range []string{"grandmas_hat", "glow_hat", "leaf_crown"} {
		img, ok := images[id]
		if !ok {
			t.Errorf("no image for hat %q", id)
			continue
		}
		if got := img.Bounds(); got != image.Rect(0, 0, 128, 128) {
			t.Errorf("%s bounds = %v; want 128 by 128", id, got)
		}
		if _, _, _, a := img.At(0, 0).RGBA(); a != 0 {
			t.Errorf("%s top-left pixel alpha = %d; want a transparent background", id, a)
		}
	}
	if len(images) != 3 {
		t.Errorf("LoadHatImages returned %d images; want one per hat, 3", len(images))
	}
}

func TestLoadHatImages_AHatWithoutItsDrawingIsNamed(t *testing.T) {
	c, err := inventory.ParseCatalog([]byte(`[
		{"id": "glow_hat", "name": {"en": "Glow Hat", "sv": "Lyshatt"}, "icon": "hat", "hat": true},
		{"id": "top_hat", "name": {"en": "Top Hat", "sv": "Cylinderhatt"}, "icon": "hat", "hat": true}
	]`))
	if err != nil {
		t.Fatalf("ParseCatalog: %v", err)
	}

	_, err = assets.LoadHatImages(c)

	if !errors.Is(err, fs.ErrNotExist) || !strings.Contains(err.Error(), `hat "top_hat"`) {
		t.Fatalf("LoadHatImages error = %v; want a missing-file error naming hat \"top_hat\"", err)
	}
}
