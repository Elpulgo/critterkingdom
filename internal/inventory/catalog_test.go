package inventory_test

import (
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/inventory"
)

func TestParseCatalog_RejectsItemDataMistakes(t *testing.T) {
	tests := []struct {
		name string
		data string
	}{
		{"duplicate id", `[
			{"id": "berry", "name": {"en": "Berry", "sv": "Bär"}, "icon": "berry"},
			{"id": "berry", "name": {"en": "Berry", "sv": "Bär"}, "icon": "berry"}]`},
		{"empty id", `[{"id": "", "name": {"en": "Berry", "sv": "Bär"}, "icon": "berry"}]`},
		{"missing en name", `[{"id": "berry", "name": {"sv": "Bär"}, "icon": "berry"}]`},
		{"missing sv name", `[{"id": "berry", "name": {"en": "Berry"}, "icon": "berry"}]`},
		{"missing icon", `[{"id": "berry", "name": {"en": "Berry", "sv": "Bär"}}]`},
		{"malformed json", `[{"id": "berry",`},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if c, err := inventory.ParseCatalog([]byte(tc.data)); err == nil {
				t.Fatalf("ParseCatalog = %+v, nil; want error", c.Items())
			}
		})
	}
}

func TestParseCatalog_AnItemWithAnUnknownAbilityIsRejectedNamingTheItem(t *testing.T) {
	data := `[
		{"id": "berry", "name": {"en": "Berry", "sv": "Bär"}, "icon": "berry", "ability": ""},
		{"id": "torch", "name": {"en": "Torch", "sv": "Fackla"}, "icon": "torch", "ability": "glow"}]`

	c, err := inventory.ParseCatalog([]byte(data))
	if err == nil {
		t.Fatalf("ParseCatalog = %+v, nil; want an error for the unknown ability", c.Items())
	}
	if !strings.Contains(err.Error(), `"torch"`) || !strings.Contains(err.Error(), `"glow"`) {
		t.Errorf("ParseCatalog error = %q; want it to name the item \"torch\" and the ability \"glow\"", err)
	}
}
