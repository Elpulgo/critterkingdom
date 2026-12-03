package assets_test

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
)

func TestLoadItems_ShippedHatsAreGrandmasHatTheGlowHatAndTheLeafCrown(t *testing.T) {
	c, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}

	var ids []string
	for _, it := range c.Hats() {
		ids = append(ids, it.ID)
	}

	if want := []string{"grandmas_hat", "glow_hat", "leaf_crown"}; !slices.Equal(ids, want) {
		t.Fatalf("Hats() = %v; want %v", ids, want)
	}
}
