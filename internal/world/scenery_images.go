package world

import (
	"fmt"
	"image"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/anim"
)

type characterArt struct {
	character anim.Character
	images    map[string]*ebiten.Image
}

func (s *Scene) prepareWorldArt() error {
	s.scenery = make(map[string]*ebiten.Image, len(s.worldArt.Images))
	for name, img := range s.worldArt.Images {
		if img == nil || img.Bounds().Empty() {
			return fmt.Errorf("missing image %q", name)
		}
		s.scenery[name] = ebiten.NewImageFromImage(img)
	}
	var err error
	s.villagerArt, err = prepareCharacters(s.worldArt.Villagers, s.worldArt.Parts)
	if err != nil {
		return err
	}
	s.creatureArt, err = prepareCharacters(s.worldArt.Creatures, s.worldArt.CreatureParts)
	if err != nil {
		return err
	}
	// Slice sheets once, not once per visible tile.
	for _, sheet := range []string{"outdoor", "indoor", "cave"} {
		img := s.scenery["tiles/"+sheet]
		if img == nil {
			return fmt.Errorf("missing tiles/%s", sheet)
		}
		b := img.Bounds()
		if b.Dx()%128 != 0 || b.Dy()%128 != 0 {
			return fmt.Errorf("tiles/%s has invalid dimensions %v", sheet, b)
		}
		cols := b.Dx() / 128
		for i := 0; i < cols*(b.Dy()/128); i++ {
			x, y := (i%cols)*128, (i/cols)*128
			s.scenery[fmt.Sprintf("tile/%s/%d", sheet, i)] = img.SubImage(image.Rect(x, y, x+128, y+128)).(*ebiten.Image)
		}
	}
	if tree := s.scenery["props/tree"]; tree != nil {
		b := tree.Bounds()
		if b.Dx() != 256 || b.Dy() != 384 {
			return fmt.Errorf("props/tree has invalid dimensions %v", b)
		}
		s.scenery["tree_bottom"] = tree.SubImage(image.Rect(0, 192, 256, 384)).(*ebiten.Image)
		s.scenery["tree_top"] = tree.SubImage(image.Rect(0, 0, 256, 192)).(*ebiten.Image)
	}
	return nil
}

func prepareCharacters(characters map[string]anim.Character, allParts map[string]map[string]image.Image) (map[string]characterArt, error) {
	out := make(map[string]characterArt, len(characters))
	for id, character := range characters {
		parts := make(map[string]*ebiten.Image)
		for _, view := range []string{anim.ViewDown, anim.ViewUp, anim.ViewSide} {
			for _, part := range character.Layout.View(view).Parts {
				img := allParts[id][part.Image]
				if img == nil || img.Bounds().Empty() {
					return nil, fmt.Errorf("character %q: missing image %q", id, part.Image)
				}
				if parts[part.Image] == nil {
					parts[part.Image] = ebiten.NewImageFromImage(img)
				}
			}
		}
		out[id] = characterArt{character: character, images: parts}
	}
	return out, nil
}

func sceneryKey(biome, kind string, col, row int) string {
	switch kind {
	case "grass":
		return fmt.Sprintf("tile/outdoor/%d", (col+row*3)%4)
	case "path":
		if biome == "cave" {
			return fmt.Sprintf("tile/cave/%d", (col+row*3)%3)
		}
		return "tile/outdoor/4"
	case "water_1", "water_2", "water_3":
		return fmt.Sprintf("tile/outdoor/%d", 6+int(kind[len(kind)-1]-'1'))
	case "floor":
		return fmt.Sprintf("tile/indoor/%d", (col+row)%2)
	case "wall":
		if biome == "cave" || biome == "test" {
			return "tile/cave/3"
		}
		if biome == "house" {
			return "tile/indoor/2"
		}
		return ""
	case "tree":
		return "tree_bottom"
	case "tree_top":
		return "tree_top"
	case "tuft":
		return "decor/tuft_1"
	case "flower":
		if (col+row)%2 == 0 {
			return "decor/flower_white"
		}
		return "decor/flower_pink"
	case "bush", "rock", "tree_small", "berry_bush_full", "berry_bush_empty",
		"rock_small", "fence_h", "fence_v", "fence_post", "fence_gate", "sign",
		"house", "chest_closed", "chest_open", "pot", "push_block",
		"flower_switch_off", "flower_switch_on", "mushroom_off", "mushroom_on",
		"bramble", "plank_bridge", "bed", "table", "shelf", "rug",
		"room_door_open", "room_door_locked", "sunflower_checkpoint":
		return "props/" + kind
	}
	return ""
}

func drawScenery(p *pen, art map[string]*ebiten.Image, biome, kind string, x, y, w, h float64, col, row int) {
	img := art[sceneryKey(biome, kind, col, row)]
	if img == nil {
		drawTileArt(p, kind, x, y, w, h, col, row)
		return
	}
	drawWorldImage(p, img, x, y, w, h)
}
