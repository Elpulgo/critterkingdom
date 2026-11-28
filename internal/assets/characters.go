package assets

import (
	"encoding/json"
	"fmt"
	"image"
	"image/png"
	"io/fs"
	"path"

	embedded "github.com/Elpulgo/critterkingdom/assets"
	"github.com/Elpulgo/critterkingdom/internal/anim"
)

// LoadCharacter loads the character with the given id, such as "fox": its
// motion data from the embedded data/rigs/<id>.json, joined with the part
// sheet that data's sprite names, sprites/<sprite>/<name>.json (for
// "critters/fox" that is sprites/critters/fox/fox.json). The error names the
// file that is missing or invalid.
func LoadCharacter(id string) (anim.Character, error) {
	rigFile := "data/rigs/" + id + ".json"
	rig, err := fs.ReadFile(embedded.FS, rigFile)
	if err != nil {
		return anim.Character{}, fmt.Errorf("read %s: %w", rigFile, err)
	}

	var head struct {
		Sprite string `json:"sprite"`
	}
	if err := json.Unmarshal(rig, &head); err != nil {
		return anim.Character{}, fmt.Errorf("load %s: %w", rigFile, err)
	}
	if head.Sprite == "" {
		return anim.Character{}, fmt.Errorf("load %s: no sprite named", rigFile)
	}

	sheetFile := "sprites/" + head.Sprite + "/" + path.Base(head.Sprite) + ".json"
	sheet, err := fs.ReadFile(embedded.FS, sheetFile)
	if err != nil {
		return anim.Character{}, fmt.Errorf("read %s: %w", sheetFile, err)
	}
	layout, err := anim.ParseLayout(sheet)
	if err != nil {
		return anim.Character{}, fmt.Errorf("load %s: %w", sheetFile, err)
	}

	c, err := anim.ParseCharacter(layout, rig)
	if err != nil {
		return anim.Character{}, fmt.Errorf("load %s: %w", rigFile, err)
	}
	return c, nil
}

// LoadCharacterImages loads the PNGs referenced by a character's part sheet.
func LoadCharacterImages(c anim.Character) (map[string]image.Image, error) {
	return loadCharacterImages(embedded.FS, c)
}

func loadCharacterImages(files fs.FS, c anim.Character) (map[string]image.Image, error) {
	if !fs.ValidPath(c.Sprite) {
		return nil, fmt.Errorf("invalid character sprite path %q", c.Sprite)
	}
	images := make(map[string]image.Image)
	for _, name := range []string{anim.ViewDown, anim.ViewUp, anim.ViewSide} {
		for _, part := range c.Layout.View(name).Parts {
			if part.Image == "" || path.Base(part.Image) != part.Image || !fs.ValidPath(part.Image) {
				return nil, fmt.Errorf("invalid image name %q for part %q", part.Image, part.Name)
			}
			if _, ok := images[part.Image]; ok {
				continue
			}
			filename := path.Join("sprites", c.Sprite, part.Image)
			f, err := files.Open(filename)
			if err != nil {
				return nil, fmt.Errorf("open %s: %w", filename, err)
			}
			img, err := png.Decode(f)
			closeErr := f.Close()
			if err != nil {
				return nil, fmt.Errorf("decode %s: %w", filename, err)
			}
			if closeErr != nil {
				return nil, fmt.Errorf("close %s: %w", filename, closeErr)
			}
			images[part.Image] = img
		}
	}
	return images, nil
}
