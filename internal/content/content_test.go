// Package content_test is the content lint: it loads every real data file
// through the internal/assets loaders and checks that the files only name
// things that exist, so a typo in a data file fails CI instead of the game.
// The map rules (spawns, warps, map enemies, music) live in
// internal/assets/maps_lint_test.go and are not repeated here.
package content_test

import (
	"encoding/json"
	"image"
	"io/fs"
	"path"
	"strings"
	"testing"

	embedded "github.com/Elpulgo/critterkingdom/assets"
	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/dialogue"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// content is every embedded data file, loaded. Its fields are plain values
// so a test can break one reference in a freshly loaded copy.
type content struct {
	quests []quest.Definition
	// dialogues is keyed by the npc id each dialogue file names.
	dialogues map[string]*dialogue.Dialogue
	strings   map[i18n.Lang]map[string]string
	// items is the item catalog keyed by item id.
	items map[string]inventory.Item
	// pickups is the image each item lying in the world is drawn with, by
	// item id, as the catalog's Pickups gives it.
	pickups map[string]string
	// hats is the id of every item the critter can wear, in catalog order,
	// as the catalog's Hats gives them.
	hats     []string
	critters []critter.Species
	// stickers holds the sticker image of each species that has one, keyed
	// by species id.
	stickers map[string]image.Image
	enemies  []combat.EnemyDef
	// potDrops is the drop table a pot without holds rolls.
	potDrops []combat.Drop
	// bosses is what each boss hands over when first befriended,
	// keyed by boss id.
	bosses map[string]combat.BossReward
	// maps holds the villagers placed on each embedded map, keyed by map
	// name.
	maps map[string][]world.NPCSpawn
	// villagers is the id of every villager with an art folder in
	// sprites/npcs/, as assets.VillagerIDs lists them.
	villagers []string
}

// loadContent loads the real embedded data. Each call returns a new copy.
func loadContent(t *testing.T) content {
	t.Helper()
	var c content
	var err error
	if c.quests, err = assets.LoadQuests(); err != nil {
		t.Fatalf("LoadQuests: %v", err)
	}
	if c.dialogues, err = assets.LoadDialogues(); err != nil {
		t.Fatalf("LoadDialogues: %v", err)
	}
	if c.strings, err = assets.LoadStringTables(); err != nil {
		t.Fatalf("LoadStringTables: %v", err)
	}
	catalog, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	c.items = make(map[string]inventory.Item)
	for _, it := range catalog.Items() {
		c.items[it.ID] = it
	}
	c.pickups = catalog.Pickups()
	for _, it := range catalog.Hats() {
		c.hats = append(c.hats, it.ID)
	}
	if c.critters, err = assets.LoadCritters(); err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	c.stickers = loadStickers(c.critters)
	if c.enemies, err = assets.LoadEnemies(); err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	if c.potDrops, err = assets.LoadPotDrops(); err != nil {
		t.Fatalf("LoadPotDrops: %v", err)
	}
	if c.bosses, err = assets.LoadBossRewards(); err != nil {
		t.Fatalf("LoadBossRewards: %v", err)
	}
	names, err := assets.MapNames()
	if err != nil {
		t.Fatalf("MapNames: %v", err)
	}
	c.maps = make(map[string][]world.NPCSpawn, len(names))
	for _, name := range names {
		m, err := assets.LoadMap(name)
		if err != nil {
			t.Fatalf("LoadMap(%s): %v", name, err)
		}
		c.maps[name] = m.NPCs()
	}
	if c.villagers, err = assets.VillagerIDs(); err != nil {
		t.Fatalf("VillagerIDs: %v", err)
	}
	return c
}

// loadStickers loads the sticker image of each species with
// assets.LoadStickerImages, leaving out a species whose image is missing or
// broken so the lint can report it.
func loadStickers(species []critter.Species) map[string]image.Image {
	stickers := make(map[string]image.Image, len(species))
	for _, sp := range species {
		images, err := assets.LoadStickerImages([]critter.Species{sp})
		if err != nil {
			continue
		}
		stickers[sp.ID] = images[sp.ID]
	}
	return stickers
}

func TestShippedData_HasNoBrokenReferences(t *testing.T) {
	for _, p := range lint(loadContent(t)) {
		t.Error(p)
	}
}

// A rig names the sprite sheet its parts come from, and LoadCharacter fails
// when that sheet is missing or does not have the parts the rig uses.
func TestShippedRigs_EachLoadsWithTheSpriteSheetItNames(t *testing.T) {
	rigs, err := fs.Glob(embedded.FS, "data/rigs/*.json")
	if err != nil {
		t.Fatalf("list rigs: %v", err)
	}
	if len(rigs) == 0 {
		t.Fatal("no data/rigs/*.json is embedded")
	}
	for _, rig := range rigs {
		id := strings.TrimSuffix(path.Base(rig), ".json")
		if _, err := assets.LoadCharacter(id); err != nil {
			t.Errorf("%s: %v", rig, err)
		}
	}
}

// Exported part sheets without rigs are still checked, including their PNGs.
func TestShippedPartSheets_EachLoadsWithItsImages(t *testing.T) {
	sheets, err := fs.Glob(embedded.FS, "sprites/*/*/*.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, sheet := range sheets {
		data, err := fs.ReadFile(embedded.FS, sheet)
		if err != nil {
			t.Errorf("%s: %v", sheet, err)
			continue
		}
		layout, err := anim.ParseLayout(data)
		if err != nil {
			t.Errorf("%s: %v", sheet, err)
			continue
		}
		sprite := strings.TrimPrefix(path.Dir(sheet), "sprites/")
		if _, err := assets.LoadCharacterImages(anim.Character{Sprite: sprite, Layout: layout}); err != nil {
			t.Errorf("%s: %v", sheet, err)
		}
	}
}

// A data format the lint does not read is a format whose typos reach the
// game unchecked, so every embedded *.json and *.tmj must be one of the files
// loadContent or the rig test reads. When a new format lands, add its loader
// to loadContent with lint rules, then add its files here.
func TestEmbeddedDataFiles_AreEachReadByTheLint(t *testing.T) {
	read := lintedFiles(t)
	err := fs.WalkDir(embedded.FS, ".", func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			return nil
		}
		if ext := path.Ext(p); ext != ".json" && ext != ".tmj" {
			return nil
		}
		if !read[p] {
			t.Errorf("%s is embedded but the content lint does not read it", p)
		}
		return nil
	})
	if err != nil {
		t.Fatalf("walk embedded files: %v", err)
	}
}

// lintedFiles is the set of embedded paths read by the loaders loadContent
// calls and by assets.LoadCharacter in the rig test.
func lintedFiles(t *testing.T) map[string]bool {
	t.Helper()
	read := map[string]bool{
		"critters.json":        true, // assets.LoadCritters
		"data/items.json":      true, // assets.LoadItems
		"data/enemies.json":    true, // assets.LoadEnemies
		"data/pots.json":       true, // assets.LoadPotDrops
		"data/bosses.json":     true, // assets.LoadBossRewards
		"data/strings/sv.json": true, // assets.LoadStringTables
		"data/strings/en.json": true,
	}
	// assets.LoadQuests and assets.LoadDialogues read every *.json directly
	// in their folder.
	for _, pattern := range []string{"data/quests/*.json", "data/dialogue/*.json"} {
		files, err := fs.Glob(embedded.FS, pattern)
		if err != nil {
			t.Fatalf("list %s: %v", pattern, err)
		}
		for _, f := range files {
			read[f] = true
		}
	}
	names, err := assets.MapNames()
	if err != nil {
		t.Fatalf("MapNames: %v", err)
	}
	for _, name := range names {
		read["maps/"+name+".tmj"] = true
	}
	// The rig test loads every data/rigs/*.json, and assets.LoadCharacter
	// also reads the part sheet each rig's sprite names,
	// sprites/<sprite>/<base of sprite>.json. A sheet no rig names is not
	// read.
	rigs, err := fs.Glob(embedded.FS, "data/rigs/*.json")
	if err != nil {
		t.Fatalf("list rigs: %v", err)
	}
	for _, rig := range rigs {
		read[rig] = true
		b, err := fs.ReadFile(embedded.FS, rig)
		if err != nil {
			t.Fatalf("read %s: %v", rig, err)
		}
		var head struct {
			Sprite string `json:"sprite"`
		}
		if err := json.Unmarshal(b, &head); err != nil {
			t.Fatalf("parse %s: %v", rig, err)
		}
		if head.Sprite != "" {
			read["sprites/"+head.Sprite+"/"+path.Base(head.Sprite)+".json"] = true
		}
	}
	sheets, err := fs.Glob(embedded.FS, "sprites/*/*/*.json")
	if err != nil {
		t.Fatalf("list part sheets: %v", err)
	}
	for _, sheet := range sheets {
		read[sheet] = true
	}
	return read
}
