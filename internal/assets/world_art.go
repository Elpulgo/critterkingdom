package assets

import (
	"fmt"
	"image"
	"image/png"
	"io/fs"
	"path"
	"strings"

	embedded "github.com/Elpulgo/critterkingdom/assets"
	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

var villagerIDs = []string{"grandma_hedgehog", "baker_badger", "mayor_owl", "pip_mouse", "beaver_woodcutter"}

func readPNG(filename string) (image.Image, error) {
	f, err := embedded.FS.Open(filename)
	if err != nil {
		return nil, fmt.Errorf("open %s: %w", filename, err)
	}
	img, decodeErr := png.Decode(f)
	closeErr := f.Close()
	if decodeErr != nil {
		return nil, fmt.Errorf("decode %s: %w", filename, decodeErr)
	}
	if closeErr != nil {
		return nil, fmt.Errorf("close %s: %w", filename, closeErr)
	}
	return img, nil
}

// LoadWorldArt loads scenery and character sheets used by the current game.
// Villagers share gentle idle and walking motions.
func LoadWorldArt() (world.WorldArt, error) {
	art := world.WorldArt{
		Images: make(map[string]image.Image), Villagers: make(map[string]anim.Character),
		Parts: make(map[string]map[string]image.Image), Creatures: make(map[string]anim.Character),
		CreatureParts: make(map[string]map[string]image.Image),
	}
	for _, name := range []string{
		"tiles/outdoor", "tiles/indoor", "tiles/cave",
		"decor/tuft_1", "decor/flower_white", "decor/flower_pink",
		"props/tree", "props/tree_small", "props/bush", "props/berry_bush_full",
		"props/berry_bush_empty", "props/rock", "props/rock_small", "props/fence_h",
		"props/fence_v", "props/fence_post", "props/fence_gate", "props/sign",
		"props/house", "props/chest_closed", "props/chest_open", "props/pot",
		"props/push_block", "props/flower_switch_off", "props/flower_switch_on",
		"props/mushroom_off", "props/mushroom_on", "props/bramble", "props/plank_bridge",
		"props/bed", "props/table",
		"props/shelf", "props/rug", "props/room_door_open", "props/room_door_locked", "props/sunflower_checkpoint",
		"emotes/exclamation", "emotes/zzz", "effects/spore_cloud",
	} {
		filename := "sprites/" + name + ".png"
		if sheet, ok := strings.CutPrefix(name, "tiles/"); ok {
			filename = "tiles/tileset_" + sheet + ".png"
		}
		img, err := readPNG(filename)
		if err != nil {
			return world.WorldArt{}, err
		}
		art.Images[name] = img
	}
	for _, id := range villagerIDs {
		sprite := "npcs/" + id
		character, parts, err := loadPartCharacter(sprite)
		if err != nil {
			return world.WorldArt{}, fmt.Errorf("villager %q: %w", id, err)
		}
		character.Idle = anim.Animation{Motions: []anim.Motion{
			{Kind: anim.Blink, Parts: []string{"eyes"}, Period: 4, Duration: 0.15},
		}}
		character.Walk = anim.Animation{Motions: []anim.Motion{
			{Kind: anim.Bob, Size: 0.7, Period: 0.5},
			{Kind: anim.Patter, Parts: []string{"foot_left"}, Size: 1, Period: 0.5},
			{Kind: anim.Patter, Parts: []string{"foot_right"}, Size: 1, Period: 0.5, Phase: 0.5},
		}}
		art.Villagers[id], art.Parts[id] = character, parts
	}
	species, err := LoadCritters()
	if err != nil {
		return world.WorldArt{}, err
	}
	enemies, err := LoadEnemies()
	if err != nil {
		return world.WorldArt{}, err
	}
	sprites := []string{"enemies/grumbling_grub"}
	for _, sp := range species {
		sprites = append(sprites, sp.Sprite)
	}
	for _, enemy := range enemies {
		sprites = append(sprites, enemy.Sprite)
	}
	for _, sprite := range sprites {
		if _, ok := art.Creatures[sprite]; ok {
			continue
		}
		character, parts, err := loadPartCharacter(sprite)
		if err != nil {
			return world.WorldArt{}, fmt.Errorf("creature %q: %w", sprite, err)
		}
		character.Idle = anim.Animation{Motions: []anim.Motion{
			{Kind: anim.Wiggle, Parts: []string{"wing"}, Size: 8, Period: 0.4},
		}}
		art.Creatures[sprite], art.CreatureParts[sprite] = character, parts
	}
	return art, nil
}

func loadPartCharacter(sprite string) (anim.Character, map[string]image.Image, error) {
	if !fs.ValidPath(sprite) {
		return anim.Character{}, nil, fmt.Errorf("invalid sprite path %q", sprite)
	}
	filename := path.Join("sprites", sprite, path.Base(sprite)+".json")
	data, err := fs.ReadFile(embedded.FS, filename)
	if err != nil {
		return anim.Character{}, nil, fmt.Errorf("read %s: %w", filename, err)
	}
	layout, err := anim.ParseLayout(data)
	if err != nil {
		return anim.Character{}, nil, fmt.Errorf("load %s: %w", filename, err)
	}
	character := anim.Character{Sprite: sprite, Layout: layout}
	parts, err := LoadCharacterImages(character)
	return character, parts, err
}

// LoadUIImages loads the artwork used by the current interface.
func LoadUIImages() (map[string]image.Image, error) {
	images := make(map[string]image.Image)
	for _, name := range []string{
		"paw_button", "joystick_ring", "joystick_knob", "arrow_next", "checkmark", "panel", "button", "button_pressed",
		"star_full", "star_empty", "icons/berry_64", "icons/hat_64",
	} {
		img, err := readPNG("sprites/ui/" + name + ".png")
		if err != nil {
			return nil, err
		}
		images[name] = img
	}
	return images, nil
}

// LoadVillagerPortraits loads the three expressions for each exported villager.
func LoadVillagerPortraits() (map[string]map[string]image.Image, error) {
	portraits := make(map[string]map[string]image.Image, len(villagerIDs))
	for _, id := range villagerIDs {
		portraits[id] = make(map[string]image.Image)
		for _, face := range []string{"neutral", "happy", "sad"} {
			filename := "sprites/portraits/" + id + "_" + face + ".png"
			img, err := readPNG(filename)
			if err != nil {
				return nil, err
			}
			portraits[id][face] = img
		}
	}
	return portraits, nil
}
