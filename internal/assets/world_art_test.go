package assets_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

func TestWorldArtCoversShippedVillagersAndMaps(t *testing.T) {
	art, err := assets.LoadWorldArt()
	if err != nil {
		t.Fatal(err)
	}
	portraits, err := assets.LoadVillagerPortraits()
	if err != nil {
		t.Fatal(err)
	}
	enemies, err := assets.LoadEnemies()
	if err != nil {
		t.Fatal(err)
	}
	names, err := assets.MapNames()
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range names {
		m, err := assets.LoadMap(name)
		if err != nil {
			t.Fatal(err)
		}
		for _, npc := range m.NPCs() {
			c, ok := art.Villagers[npc.ID]
			if !ok {
				t.Errorf("%s: no art for %s", name, npc.ID)
				continue
			}
			for _, view := range []string{anim.ViewDown, anim.ViewSide, anim.ViewUp} {
				for _, part := range c.Layout.View(view).Parts {
					if art.Parts[npc.ID][part.Image] == nil {
						t.Errorf("%s: missing %s", npc.ID, part.Image)
					}
				}
			}
			for _, face := range []string{"neutral", "happy", "sad"} {
				if portraits[npc.ID][face] == nil {
					t.Errorf("%s: missing %s portrait", npc.ID, face)
				}
			}
		}
		if _, err := world.NewScene(nil, assets.LoadMap, name, world.WithEnemies(enemies), world.WithWorldArt(art)); err != nil {
			t.Errorf("start %s with world art: %v", name, err)
		}
	}
}
