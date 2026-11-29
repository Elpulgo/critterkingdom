package combat

import "math/rand/v2"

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
