// Package content_test is the content lint: it loads every real data file
// through the internal/assets loaders and checks that the files only name
// things that exist, so a typo in a data file fails CI instead of the game.
// The map rules (spawns, warps, map enemies, music) live in
// internal/assets/maps_lint_test.go and are not repeated here.
package content_test

import (
	"io/fs"
	"path"
	"strings"
	"testing"

	embedded "github.com/Elpulgo/critterkingdom/assets"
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
	items    map[string]inventory.Item
	critters []critter.Species
	enemies  []combat.EnemyDef
	// maps holds the villagers placed on each embedded map, keyed by map
	// name.
	maps map[string][]world.NPCSpawn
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
	if c.critters, err = assets.LoadCritters(); err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	if c.enemies, err = assets.LoadEnemies(); err != nil {
		t.Fatalf("LoadEnemies: %v", err)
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
	return c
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
