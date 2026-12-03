package assets

import (
	"fmt"
	"image"

	"github.com/Elpulgo/critterkingdom/internal/inventory"
)

// LoadHatImages loads the drawing of every hat in the catalog from the
// embedded sprites/hats/<item id>.png, exported whole from
// assets-src/sprites/hats/<item id>.svg, keyed by item id. One drawing serves
// every view. The error names the first hat, in catalog order, whose image is
// missing or is not a valid PNG.
func LoadHatImages(catalog *inventory.Catalog) (map[string]image.Image, error) {
	hats := catalog.Hats()
	images := make(map[string]image.Image, len(hats))
	for _, it := range hats {
		img, err := readPNG("sprites/hats/" + it.ID + ".png")
		if err != nil {
			return nil, fmt.Errorf("image for hat %q: %w", it.ID, err)
		}
		images[it.ID] = img
	}
	return images, nil
}
