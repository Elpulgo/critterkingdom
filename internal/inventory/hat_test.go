package inventory_test

import (
	"encoding/json"
	"errors"
	"maps"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/inventory"
)

const hatCatalog = `[
	{"id": "berry", "name": {"en": "Berry", "sv": "Bär"}, "icon": "berry"},
	{"id": "grandmas_hat", "name": {"en": "Grandma's Hat", "sv": "Mormors hatt"}, "icon": "hat", "key": true, "hat": true},
	{"id": "leaf_crown", "name": {"en": "Leaf Crown", "sv": "Lövkrona"}, "icon": "leaf_crown", "hat": true}
]`

func newHatCatalog(t *testing.T) *inventory.Catalog {
	t.Helper()
	c, err := inventory.ParseCatalog([]byte(hatCatalog))
	if err != nil {
		t.Fatalf("ParseCatalog: %v", err)
	}
	return c
}

// newCrownedInventory holds a berry and a Leaf Crown, and wears the crown.
func newCrownedInventory(t *testing.T) *inventory.Inventory {
	t.Helper()
	inv := inventory.New(newHatCatalog(t))
	mustAdd(t, inv, "berry", 1)
	mustAdd(t, inv, "leaf_crown", 1)
	mustWear(t, inv, "leaf_crown")
	return inv
}

func mustWear(t *testing.T, inv *inventory.Inventory, id string) {
	t.Helper()
	if err := inv.Wear(id); err != nil {
		t.Fatalf("Wear(%q): %v", id, err)
	}
}

func TestInventory_OnlyAHeldHatCanBeWorn(t *testing.T) {
	tests := []struct {
		name    string
		hold    bool
		wear    string
		want    error
		wantHat string
	}{
		{"a held hat replaces the worn one", true, "grandmas_hat", nil, "grandmas_hat"},
		{"a held item that is not a hat", false, "berry", inventory.ErrNotAHat, "leaf_crown"},
		{"an item not in the catalog", false, "top_hat", inventory.ErrNotAHat, "leaf_crown"},
		{"a hat not held", false, "grandmas_hat", inventory.ErrNotEnough, "leaf_crown"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			inv := newCrownedInventory(t)
			if tc.hold {
				mustAdd(t, inv, tc.wear, 1)
			}

			err := inv.Wear(tc.wear)

			if !errors.Is(err, tc.want) {
				t.Fatalf("Wear(%q) = %v; want %v", tc.wear, err, tc.want)
			}
			if got := inv.Hat(); got != tc.wantHat {
				t.Fatalf("Hat() after Wear(%q) = %q; want %q", tc.wear, got, tc.wantHat)
			}
		})
	}
}

func TestInventory_TakingTheHatOffLeavesNoneWornButKeepsItHeld(t *testing.T) {
	inv := newCrownedInventory(t)
	mustAdd(t, inv, "grandmas_hat", 1)
	mustWear(t, inv, "grandmas_hat")

	inv.TakeOffHat()

	if got := inv.Hat(); got != "" {
		t.Fatalf("Hat() after TakeOffHat = %q; want none", got)
	}
	if got := inv.Count("grandmas_hat"); got != 1 {
		t.Fatalf("Count(grandmas_hat) after TakeOffHat = %d; want 1", got)
	}
}

func TestInventory_GivingAwayTheLastOfTheWornHatTakesItOff(t *testing.T) {
	inv := newCrownedInventory(t)
	mustAdd(t, inv, "leaf_crown", 1)

	if err := inv.Remove("leaf_crown", 1); err != nil {
		t.Fatalf("Remove(leaf_crown, 1) holding 2: %v", err)
	}
	if got := inv.Hat(); got != "leaf_crown" {
		t.Fatalf("Hat() with one Leaf Crown left = %q; want \"leaf_crown\"", got)
	}
	if err := inv.Remove("leaf_crown", 1); err != nil {
		t.Fatalf("Remove(leaf_crown, 1) holding 1: %v", err)
	}
	if got := inv.Hat(); got != "" {
		t.Fatalf("Hat() after giving away the last Leaf Crown = %q; want none", got)
	}
}

func TestInventory_WornHatSurvivesSaveAndRestore(t *testing.T) {
	inv := newCrownedInventory(t)

	data, err := json.Marshal(inv.Snapshot())
	if err != nil {
		t.Fatalf("json.Marshal: %v", err)
	}
	var state inventory.State
	if err := json.Unmarshal(data, &state); err != nil {
		t.Fatalf("json.Unmarshal: %v", err)
	}
	restored, err := inventory.Restore(newHatCatalog(t), state)
	if err != nil {
		t.Fatalf("Restore: %v", err)
	}

	if got := restored.Hat(); got != "leaf_crown" {
		t.Fatalf("restored Hat() = %q; want \"leaf_crown\"", got)
	}
}

func TestInventory_BareHeadedSaveHasNoHatKey(t *testing.T) {
	inv := inventory.New(newHatCatalog(t))
	mustAdd(t, inv, "leaf_crown", 1)

	data, err := json.Marshal(inv.Snapshot())
	if err != nil {
		t.Fatalf("json.Marshal: %v", err)
	}
	var keys map[string]json.RawMessage
	if err := json.Unmarshal(data, &keys); err != nil {
		t.Fatalf("json.Unmarshal into keys: %v", err)
	}
	if got, want := slices.Sorted(maps.Keys(keys)), []string{"companion", "items", "stickers", "weapons"}; !slices.Equal(got, want) {
		t.Fatalf("saved JSON keys = %v; want %v", got, want)
	}
}

func TestRestore_SaveWearingAHatItDoesNotHoldOrAnItemThatIsNotAHatIsRefused(t *testing.T) {
	tests := []struct {
		name string
		hat  string
		want error
	}{
		{"a hat not held", "grandmas_hat", inventory.ErrNotEnough},
		{"a held item that is not a hat", "berry", inventory.ErrNotAHat},
		{"an item not in the catalog", "top_hat", inventory.ErrNotAHat},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			state := inventory.State{Items: map[string]int{"berry": 1, "leaf_crown": 1}, Hat: tc.hat}

			inv, err := inventory.Restore(newHatCatalog(t), state)

			if !errors.Is(err, tc.want) {
				t.Fatalf("Restore wearing %q = %v; want %v", tc.hat, err, tc.want)
			}
			if inv != nil {
				t.Fatal("Restore returned an inventory along with the error; want nil")
			}
		})
	}
}
