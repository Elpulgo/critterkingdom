package assets

import (
	"fmt"
	"image"
	"io/fs"
	"path"
	"strings"

	embedded "github.com/Elpulgo/critterkingdom/assets"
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

// LoadWallStickerImages loads every sticker drawing in the embedded
// sprites/stickers/, keyed by file name without .png, such as "frog" or
// "tree_waker": the stickers that can go up on a wall slot. The error names
// the first file that is not a valid PNG.
func LoadWallStickerImages() (map[string]image.Image, error) {
	files, err := fs.Glob(embedded.FS, "sprites/stickers/*.png")
	if err != nil {
		return nil, fmt.Errorf("list stickers: %w", err)
	}
	images := make(map[string]image.Image, len(files))
	for _, f := range files {
		img, err := readPNG(f)
		if err != nil {
			return nil, fmt.Errorf("wall sticker: %w", err)
		}
		images[strings.TrimSuffix(path.Base(f), ".png")] = img
	}
	return images, nil
}
