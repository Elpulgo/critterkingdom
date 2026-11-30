package assets

import (
	"fmt"
	"image"

	"github.com/Elpulgo/critterkingdom/internal/critter"
)

// LoadStickerImages loads the sticker art of each species from the embedded
// sprites/stickers/<id>.png, keyed by species id. The error names the first
// species whose image is missing or is not a valid PNG.
func LoadStickerImages(species []critter.Species) (map[string]image.Image, error) {
	images := make(map[string]image.Image, len(species))
	for _, sp := range species {
		img, err := readPNG("sprites/stickers/" + sp.ID + ".png")
		if err != nil {
			return nil, fmt.Errorf("sticker for species %q: %w", sp.ID, err)
		}
		images[sp.ID] = img
	}
	return images, nil
}
