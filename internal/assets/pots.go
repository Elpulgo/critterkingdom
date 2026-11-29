package assets

import (
	"fmt"
	"io/fs"

	embedded "github.com/Elpulgo/critterkingdom/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
)

// LoadPotDrops loads the drop table every breakable pot rolls from the
// embedded data/pots.json.
func LoadPotDrops() ([]combat.Drop, error) {
	b, err := fs.ReadFile(embedded.FS, "data/pots.json")
	if err != nil {
		return nil, fmt.Errorf("read pots: %w", err)
	}
	drops, err := combat.ParsePotDrops(b)
	if err != nil {
		return nil, fmt.Errorf("load pots: %w", err)
	}
	return drops, nil
}
