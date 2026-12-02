package assets_test

import (
	"image"
	"math/rand/v2"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/world"
	"github.com/hajimehoshi/ebiten/v2"
)

func renderOptions(t *testing.T, art world.WorldArt) []world.Option {
	t.Helper()
	return []world.Option{
		world.WithCharacters(assets.LoadCharacter),
		world.WithCharacterImages(assets.LoadCharacterImages),
		world.WithWorldArt(art),
		world.WithUIImages(shippedUIImages(t)),
	}
}

// shippedUIImages loads the shipped UI images as Ebitengine images.
func shippedUIImages(t *testing.T) map[string]*ebiten.Image {
	t.Helper()
	items, err := assets.LoadItems()
	if err != nil {
		t.Fatal(err)
	}
	images, err := assets.LoadUIImages(items)
	if err != nil {
		t.Fatal(err)
	}
	ui := make(map[string]*ebiten.Image, len(images))
	for name, img := range images {
		ui[name] = ebiten.NewImageFromImage(img)
	}
	return ui
}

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
		opts := append(renderOptions(t, art), world.WithEnemies(enemies))
		if _, err := world.NewScene(nil, assets.LoadMap, name, opts...); err != nil {
			t.Errorf("start %s with world art: %v", name, err)
		}
	}
}

func TestMissingRequiredArtworkIsReported(t *testing.T) {
	enemies, err := assets.LoadEnemies()
	if err != nil {
		t.Fatal(err)
	}
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatal(err)
	}
	village, err := assets.LoadMap("village")
	if err != nil {
		t.Fatal(err)
	}
	npc := village.NPCs()[0].ID

	for _, tc := range []struct {
		name, mapName, want string
		remove              func(*world.WorldArt)
	}{
		{"scenery", "village", "props/tree", func(a *world.WorldArt) { delete(a.Images, "props/tree") }},
		{"effect", "village", "effects/swoosh_arc", func(a *world.WorldArt) { delete(a.Images, "effects/swoosh_arc") }},
		{"flower dimensions", "village", "effects/flower_burst", func(a *world.WorldArt) {
			a.Images["effects/flower_burst"] = image.NewNRGBA(image.Rect(0, 0, 32, 32))
		}},
		{"villager", "village", npc, func(a *world.WorldArt) { delete(a.Villagers, npc) }},
		{"enemy", "testroom", enemies[0].Sprite, func(a *world.WorldArt) { delete(a.Creatures, enemies[0].Sprite) }},
		{"boss", "grubroom", "enemies/grumbling_grub", func(a *world.WorldArt) { delete(a.Creatures, "enemies/grumbling_grub") }},
	} {
		t.Run(tc.name, func(t *testing.T) {
			art, err := assets.LoadWorldArt()
			if err != nil {
				t.Fatal(err)
			}
			tc.remove(&art)
			opts := append(renderOptions(t, art), world.WithEnemies(enemies))
			_, err = world.NewScene(nil, assets.LoadMap, tc.mapName, opts...)
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("got %v, want missing %q", err, tc.want)
			}
		})
	}

	art, err := assets.LoadWorldArt()
	if err != nil {
		t.Fatal(err)
	}
	if _, err := world.NewScene(nil, assets.LoadMap, "village", world.WithWorldArt(art)); err == nil || !strings.Contains(err.Error(), "images are required") {
		t.Fatalf("got %v, want missing player image error", err)
	}
	delete(art.Creatures, species[0].Sprite)
	opts := append(renderOptions(t, art), world.WithEnemies(enemies))
	scene, err := world.NewScene(nil, assets.LoadMap, "village", opts...)
	if err != nil {
		t.Fatal(err)
	}
	if err := scene.AddWildCritters(species, rand.New(rand.NewPCG(1, 2))); err == nil || !strings.Contains(err.Error(), species[0].Sprite) {
		t.Fatalf("got %v, want missing species artwork", err)
	}
	if _, err := world.NewScene(nil, assets.LoadMap, "village", world.WithUIImages(map[string]*ebiten.Image{})); err == nil || !strings.Contains(err.Error(), "star_full") {
		t.Fatalf("got %v, want missing UI artwork", err)
	}
	// The HUD's petal row needs both petal images.
	for _, missing := range []string{"petal_full", "petal_empty"} {
		ui := shippedUIImages(t)
		delete(ui, missing)
		if _, err := world.NewScene(nil, assets.LoadMap, "village", world.WithUIImages(ui)); err == nil || !strings.Contains(err.Error(), missing) {
			t.Errorf("without %s: got %v, want a missing UI artwork error naming it", missing, err)
		}
	}
}

func TestLoadUIImages_LoadsTheImageEachItemLiesInTheWorldWith(t *testing.T) {
	catalog, err := inventory.ParseCatalog([]byte(`[
		{"id": "acorn", "name": {"en": "Acorn", "sv": "Ekollon"}, "icon": "acorn", "pickup": "icons/lantern_64"}
	]`))
	if err != nil {
		t.Fatalf("ParseCatalog: %v", err)
	}

	images, err := assets.LoadUIImages(catalog)
	if err != nil {
		t.Fatalf("LoadUIImages: %v", err)
	}
	if img := images["icons/lantern_64"]; img == nil || img.Bounds().Empty() {
		t.Errorf("LoadUIImages()[icons/lantern_64] = %v; want the acorn's pickup image", img)
	}
}

func TestLoadUIImages_AnItemWhosePickupImageIsMissingIsAnErrorNamingTheItem(t *testing.T) {
	catalog, err := inventory.ParseCatalog([]byte(`[
		{"id": "acorn", "name": {"en": "Acorn", "sv": "Ekollon"}, "icon": "acorn", "pickup": "icons/acorn_64"}
	]`))
	if err != nil {
		t.Fatalf("ParseCatalog: %v", err)
	}

	_, err = assets.LoadUIImages(catalog)
	if err == nil || !strings.Contains(err.Error(), `"acorn"`) {
		t.Errorf("LoadUIImages() error = %v; want an error naming item \"acorn\"", err)
	}
}
