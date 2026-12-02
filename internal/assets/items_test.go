package assets_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
)

func TestLoadItems_ShippedCatalogNamesEveryItemInBothLanguagesWithAnIcon(t *testing.T) {
	c, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}

	var ids []string
	for _, it := range c.Items() {
		ids = append(ids, it.ID)
		if it.Name.EN == "" || it.Name.SV == "" || it.Icon == "" {
			t.Errorf("item %q = %+v; want en and sv names and an icon", it.ID, it)
		}
	}
	want := []string{"berry", "cookie", "nut", "grandmas_hat", "key", "lantern", "glow_seed", "glow_hat", "plank", "big_petal", "snippers", "splash_boots", "leaf_crown"}
	if len(ids) != len(want) {
		t.Fatalf("item ids = %v; want %v", ids, want)
	}
	for i := range want {
		if ids[i] != want[i] {
			t.Fatalf("item ids = %v; want %v", ids, want)
		}
	}

	berry, ok := c.Item("berry")
	wantBerry := inventory.Item{ID: "berry", Name: inventory.Name{EN: "Berry", SV: "Bär"}, Icon: "berry", Snack: true}
	if !ok || berry != wantBerry {
		t.Errorf("Item(berry) = %+v, %v; want %+v, true", berry, ok, wantBerry)
	}

	hat, ok := c.Item("grandmas_hat")
	wantHat := inventory.Item{ID: "grandmas_hat", Name: inventory.Name{EN: "Grandma's Hat", SV: "Mormors hatt"}, Icon: "hat", Key: true}
	if !ok || hat != wantHat {
		t.Errorf("Item(grandmas_hat) = %+v, %v; want %+v, true", hat, ok, wantHat)
	}

	key, ok := c.Item("key")
	wantKey := inventory.Item{ID: "key", Name: inventory.Name{EN: "Key", SV: "Nyckel"}, Icon: "key", Key: true}
	if !ok || key != wantKey {
		t.Errorf("Item(key) = %+v, %v; want %+v, true", key, ok, wantKey)
	}

	lantern, ok := c.Item("lantern")
	wantLantern := inventory.Item{ID: "lantern", Name: inventory.Name{EN: "Lantern", SV: "Lykta"}, Icon: "lantern", Key: true}
	if !ok || lantern != wantLantern {
		t.Errorf("Item(lantern) = %+v, %v; want %+v, true", lantern, ok, wantLantern)
	}

	seed, ok := c.Item("glow_seed")
	wantSeed := inventory.Item{ID: "glow_seed", Name: inventory.Name{EN: "Glow Seed", SV: "Lysfrö"}, Icon: "glow_seed", Key: true}
	if !ok || seed != wantSeed {
		t.Errorf("Item(glow_seed) = %+v, %v; want %+v, true", seed, ok, wantSeed)
	}

	glowHat, ok := c.Item("glow_hat")
	wantGlowHat := inventory.Item{ID: "glow_hat", Name: inventory.Name{EN: "Glow Hat", SV: "Lyshatt"}, Icon: "hat"}
	if !ok || glowHat != wantGlowHat {
		t.Errorf("Item(glow_hat) = %+v, %v; want %+v, true", glowHat, ok, wantGlowHat)
	}

	petal, ok := c.Item("big_petal")
	wantPetal := inventory.Item{ID: "big_petal", Name: inventory.Name{EN: "Big Petal", SV: "Stort kronblad"}, Icon: "petal_full", Key: true}
	if !ok || petal != wantPetal {
		t.Errorf("Item(big_petal) = %+v, %v; want %+v, true", petal, ok, wantPetal)
	}

	leafCrown, ok := c.Item("leaf_crown")
	wantLeafCrown := inventory.Item{ID: "leaf_crown", Name: inventory.Name{EN: "Leaf Crown", SV: "Lövkrona"}, Icon: "leaf_crown"}
	if !ok || leafCrown != wantLeafCrown {
		t.Errorf("Item(leaf_crown) = %+v, %v; want %+v, true", leafCrown, ok, wantLeafCrown)
	}

	if it, ok := c.Item("nope"); ok {
		t.Errorf("Item(nope) = %+v, true; want not found", it)
	}
}
