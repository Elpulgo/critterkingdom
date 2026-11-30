package combat

import (
	"encoding/json"
	"fmt"
	"math/rand/v2"
)

// RollDrops rolls a drop table and returns the item id of each entry that
// drops, in table order. Entries are rolled independently: each takes exactly
// one rng.Float64() draw, in table order, and drops when the draw is below its
// Chance. An empty or nil table returns nil and draws nothing.
func RollDrops(drops []Drop, rng *rand.Rand) []string {
	var items []string
	for _, d := range drops {
		if rng.Float64() < d.Chance {
			items = append(items, d.Item)
		}
	}
	return items
}

// potTable is the shape of pots.json: the one drop table every pot rolls.
type potTable struct {
	Drops []Drop `json:"drops"`
}

// ParsePotDrops parses a pots.json file, {"drops": [...]}, and returns the
// drop table a pot without holds rolls. A drop with an empty item or a chance
// outside (0, 1] is an error naming the drop, as for an enemy's drops. An
// empty table is allowed: such pots drop nothing.
func ParsePotDrops(data []byte) ([]Drop, error) {
	var t potTable
	if err := json.Unmarshal(data, &t); err != nil {
		return nil, fmt.Errorf("parse pots: %w", err)
	}
	if err := validateDrops(t.Drops); err != nil {
		return nil, fmt.Errorf("pots: %w", err)
	}
	return t.Drops, nil
}

// validateDrops checks a drop table: every entry needs an item and a chance
// in (0, 1]. The error names the first bad drop by index and item.
func validateDrops(drops []Drop) error {
	for i, dr := range drops {
		if dr.Item == "" {
			return fmt.Errorf("drop %d: empty item", i)
		}
		if dr.Chance <= 0 || dr.Chance > 1 {
			return fmt.Errorf("drop %d %q: chance %v is outside (0, 1]", i, dr.Item, dr.Chance)
		}
	}
	return nil
}
