package world

import (
	"fmt"
	"image"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/engine"
)

type characterArt struct {
	character anim.Character
	images    map[string]*ebiten.Image
}

// WorldImageNames lists the exported world images required for rendering.
func WorldImageNames() []string {
	return []string{
		"tiles/outdoor", "tiles/indoor", "tiles/cave", "tiles/roots",
		"decor/tuft_1", "decor/flower_white", "decor/flower_pink",
		"props/tree", "props/tree_small", "props/bush", "props/berry_bush_full",
		"props/berry_bush_empty", "props/rock", "props/rock_small", "props/fence_h",
		"props/fence_v", "props/fence_post", "props/fence_gate", "props/sign",
		"props/house", "props/chest_closed", "props/chest_open", "props/pot",
		"props/push_block", "props/flower_switch_off", "props/flower_switch_on",
		"props/mushroom_off", "props/mushroom_on", "props/bramble", "props/plank_bridge",
		"props/bed", "props/table", "props/shelf", "props/rug",
		"props/room_door_open", "props/room_door_locked", "props/sunflower_checkpoint",
		"props/big_tree_sleepy", "props/big_tree_awake",
		"emotes/exclamation", "emotes/zzz", "emotes/sweat",
		"effects/spore_cloud", "effects/swoosh_arc", "effects/flower_burst", "effects/hit_spark",
	}
}

// PreparedArt is world art turned into images ready for drawing: the
// scenery with its tile sheets and trees sliced, and the villagers' and wild
// critters' and enemies' part images. It keeps no decoded image, and any
// number of scenes can draw from the same PreparedArt, one after the other or
// side by side; none of them changes it.
type PreparedArt struct {
	scenery   map[string]*ebiten.Image
	villagers map[string]characterArt
	creatures map[string]characterArt
}

// PrepareWorldArt turns art into images ready for drawing, once, so that the
// decoded art can be dropped and every scene started afterwards (see
// WithPreparedWorldArt) draws from the same images. It returns an error for
// art NewScene cannot draw with: a nil or empty image, a missing required
// image (see WorldImageNames), a character part image that is missing, a tile
// sheet whose size is not a whole number of 128-pixel tiles or holds too few
// of them, or a tree or flower burst of the wrong size.
func PrepareWorldArt(art WorldArt) (*PreparedArt, error) {
	p, err := prepareWorldArt(art)
	if err != nil {
		return nil, fmt.Errorf("world art: %w", err)
	}
	return p, nil
}

func prepareWorldArt(art WorldArt) (*PreparedArt, error) {
	p := &PreparedArt{scenery: make(map[string]*ebiten.Image, len(art.Images))}
	for name, img := range art.Images {
		if img == nil || img.Bounds().Empty() {
			return nil, fmt.Errorf("missing image %q", name)
		}
		p.scenery[name] = ebiten.NewImageFromImage(img)
	}
	var err error
	p.villagers, err = prepareCharacters(art.Villagers, art.Parts)
	if err != nil {
		return nil, err
	}
	if err := engine.ValidateImages(p.scenery, WorldImageNames()...); err != nil {
		return nil, err
	}
	p.creatures, err = prepareCharacters(art.Creatures, art.CreatureParts)
	if err != nil {
		return nil, err
	}
	// Slice sheets once, not once per visible tile.
	for _, sheet := range []struct {
		name string
		min  int
	}{{"outdoor", 60}, {"indoor", 3}, {"cave", 4}, {"roots", 4}} {
		img := p.scenery["tiles/"+sheet.name]
		if img == nil {
			return nil, fmt.Errorf("missing tiles/%s", sheet.name)
		}
		b := img.Bounds()
		if b.Dx()%128 != 0 || b.Dy()%128 != 0 || (b.Dx()/128)*(b.Dy()/128) < sheet.min {
			return nil, fmt.Errorf("tiles/%s has invalid dimensions %v", sheet.name, b)
		}
		cols := b.Dx() / 128
		for i := 0; i < cols*(b.Dy()/128); i++ {
			x, y := (i%cols)*128, (i/cols)*128
			p.scenery[tileKey(sheet.name, i)] = img.SubImage(image.Rect(x, y, x+128, y+128)).(*ebiten.Image)
		}
	}
	if tree := p.scenery["props/tree"]; tree != nil {
		b := tree.Bounds()
		if b.Dx() != 256 || b.Dy() != 384 {
			return nil, fmt.Errorf("props/tree has invalid dimensions %v", b)
		}
		p.scenery["tree_bottom"] = tree.SubImage(image.Rect(0, 192, 256, 384)).(*ebiten.Image)
		p.scenery["tree_top"] = tree.SubImage(image.Rect(0, 0, 256, 192)).(*ebiten.Image)
	}
	flower := p.scenery["effects/flower_burst"]
	if b := flower.Bounds(); b.Dx() != 192 || b.Dy() != 192 {
		return nil, fmt.Errorf("effects/flower_burst has invalid dimensions %v", b)
	}
	p.scenery["effects/flower"] = flower.SubImage(image.Rect(52, 52, 140, 140)).(*ebiten.Image)
	return p, nil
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

// Tile and prop keys are built once here, so looking up a tile's image each
// frame allocates nothing. The tables hold the tiles sceneryKey can name;
// PrepareWorldArt registers every tile of a sheet under the same strings
// through tileKey.
var (
	outdoorTileKeys = tileKeys("outdoor", 60)
	indoorTileKeys  = tileKeys("indoor", 3)
	caveTileKeys    = tileKeys("cave", 4)
	rootsTileKeys   = tileKeys("roots", 4)
	propKeys        = func() map[string]string {
		kinds := []string{
			"bush", "rock", "tree_small", "berry_bush_full", "berry_bush_empty",
			"rock_small", "fence_h", "fence_v", "fence_post", "fence_gate", "sign",
			"house", "chest_closed", "chest_open", "pot", "push_block",
			"flower_switch_off", "flower_switch_on", "mushroom_off", "mushroom_on",
			"bramble", "plank_bridge", "bed", "table", "shelf", "rug",
			"room_door_open", "room_door_locked", "sunflower_checkpoint",
			"big_tree_sleepy", "big_tree_awake",
		}
		keys := make(map[string]string, len(kinds))
		for _, kind := range kinds {
			keys[kind] = "props/" + kind
		}
		return keys
	}()
)

func tileKeys(sheet string, n int) []string {
	keys := make([]string, n)
	for i := range keys {
		keys[i] = fmt.Sprintf("tile/%s/%d", sheet, i)
	}
	return keys
}

// tileKey returns the scenery key of tile i of sheet, from the tables when
// they hold it.
func tileKey(sheet string, i int) string {
	var keys []string
	switch sheet {
	case "outdoor":
		keys = outdoorTileKeys
	case "indoor":
		keys = indoorTileKeys
	case "cave":
		keys = caveTileKeys
	case "roots":
		keys = rootsTileKeys
	}
	if i >= 0 && i < len(keys) {
		return keys[i]
	}
	return fmt.Sprintf("tile/%s/%d", sheet, i)
}

func sceneryKey(biome, kind string, col, row int) string {
	switch kind {
	case "grass":
		return outdoorTileKeys[(col+row*3)%4]
	case "path":
		if biome == "cave" || biome == "grotto" {
			return caveTileKeys[(col+row*3)%3]
		}
		if biome == "roots" {
			return rootsTileKeys[(col+row*3)%3]
		}
		return outdoorTileKeys[4]
	case "sand":
		return outdoorTileKeys[5]
	case "water_1", "water_2", "water_3":
		return outdoorTileKeys[6+int(kind[len(kind)-1]-'1')]
	case "floor":
		return indoorTileKeys[(col+row)%2]
	case "wall":
		if biome == "cave" || biome == "test" {
			return caveTileKeys[3]
		}
		if biome == "house" {
			return indoorTileKeys[2]
		}
		if biome == "roots" {
			return rootsTileKeys[3]
		}
		return outdoorTileKeys[59]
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
	}
	return propKeys[kind]
}

func drawScenery(p *pen, art map[string]*ebiten.Image, biome, kind string, x, y, w, h float64, col, row int) {
	key := sceneryKey(biome, kind, col, row)
	if key == "" {
		drawTileArt(p, kind, x, y, w, h)
		return
	}
	drawWorldImage(p, engine.RequireImage(art, key), x, y, w, h)
}
