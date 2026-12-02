package main

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// TestItemAbility_AnyItemWithTheAbilityActsAsTheShippedItemDoes holds that
// what an item does comes from its ability in the catalog, not its id: a
// torch with ability light opens a light gate as the lantern does, and a
// rose petal with ability extra_petal raises the petal maximum as the Big
// Petal does.
func TestItemAbility_AnyItemWithTheAbilityActsAsTheShippedItemDoes(t *testing.T) {
	catalog, err := inventory.ParseCatalog([]byte(`[
		{"id": "torch", "name": {"en": "Torch", "sv": "Fackla"}, "icon": "torch", "ability": "light"},
		{"id": "rose_petal", "name": {"en": "Rose Petal", "sv": "Rosenblad"}, "icon": "petal_full", "ability": "extra_petal"},
		{"id": "pebble", "name": {"en": "Pebble", "sv": "Sten"}, "icon": "pebble"}]`))
	if err != nil {
		t.Fatalf("ParseCatalog: %v", err)
	}
	gate := world.Gate{ObjectID: 7, Needs: world.GateNeedsLight}

	tests := []struct {
		name       string
		held       string
		n          int
		wantOpen   bool
		wantPetals int
	}{
		{name: "a torch with ability light opens a light gate", held: "torch", n: 1, wantOpen: true, wantPetals: 3},
		{name: "two rose petals with ability extra_petal give two more petals", held: "rose_petal", n: 2, wantOpen: false, wantPetals: 5},
		{name: "a pebble without an ability does neither", held: "pebble", n: 1, wantOpen: false, wantPetals: 3},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			play := session.New(nil, catalog)
			if err := play.Inventory().Add(tc.held, tc.n); err != nil {
				t.Fatalf("Add(%q, %d): %v", tc.held, tc.n, err)
			}

			if got := gateOpen(play, nil)("meadow", gate); got != tc.wantOpen {
				t.Errorf("light gate open = %v; want %v", got, tc.wantOpen)
			}
			if got := startPetals(play); got != tc.wantPetals {
				t.Errorf("startPetals = %d; want %d", got, tc.wantPetals)
			}
		})
	}
}
