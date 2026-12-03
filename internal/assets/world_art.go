package assets

import (
	"fmt"
	"image"
	"image/png"
	"io/fs"
	"path"
	"slices"
	"strings"

	embedded "github.com/Elpulgo/critterkingdom/assets"
	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// VillagerIDs lists the id of every villager, sorted: the names of the
// folders in sprites/npcs/. Exporting a villager's part sheet into
// sprites/npcs/<id>/ is what adds it; LoadWorldArt and LoadVillagerPortraits
// load the villagers it lists.
func VillagerIDs() ([]string, error) {
	entries, err := fs.ReadDir(embedded.FS, "sprites/npcs")
	if err != nil {
		return nil, fmt.Errorf("list villagers: %w", err)
	}
	var ids []string
	for _, e := range entries {
		if e.IsDir() {
			ids = append(ids, e.Name())
		}
	}
	slices.Sort(ids)
	return ids, nil
}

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
	for _, name := range world.WorldImageNames() {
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
	villagers, err := VillagerIDs()
	if err != nil {
		return world.WorldArt{}, err
	}
	for _, id := range villagers {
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
	sprites := world.BossSpriteIDs()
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

// LoadUIImages loads the artwork used by the current interface, by name: the
// fixed interface images, and the pickup image every item of items names
// (see inventory.Catalog.Pickups), which the world draws the item with while
// it lies on the ground. A missing pickup image is an error naming the item.
func LoadUIImages(items *inventory.Catalog) (map[string]image.Image, error) {
	images := make(map[string]image.Image)
	for _, name := range []string{
		"paw_button", "joystick_ring", "joystick_knob", "arrow_next", "checkmark", "panel", "button", "button_pressed",
		"star_full", "star_empty",
		"icons/star_64", "icons/stick_64", "icons/wand_64", "icons/speech_32", "icons/heart_64",
		"petal_full", "petal_empty", "icons/gear_64",
		"logo", "icons/flag_sv_64", "icons/flag_en_64",
	} {
		img, err := readPNG("sprites/ui/" + name + ".png")
		if err != nil {
			return nil, err
		}
		images[name] = img
	}
	pickups := items.Pickups()
	for _, it := range items.Items() {
		name, ok := pickups[it.ID]
		if !ok || images[name] != nil {
			continue
		}
		img, err := readPNG("sprites/ui/" + name + ".png")
		if err != nil {
			return nil, fmt.Errorf("item %q pickup: %w", it.ID, err)
		}
		images[name] = img
	}
	return images, nil
}

// LoadVillagerPortraits loads the three expressions for each villager
// VillagerIDs lists, from sprites/portraits/<id>_<face>.png.
func LoadVillagerPortraits() (map[string]map[string]image.Image, error) {
	villagers, err := VillagerIDs()
	if err != nil {
		return nil, err
	}
	portraits := make(map[string]map[string]image.Image, len(villagers))
	for _, id := range villagers {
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
