// Package inventory keeps what the player carries: items, stickers, the
// chosen companion and weapons. It is pure Go and only parses bytes; reading
// the embedded data files lives in internal/assets.
package inventory

import (
	"encoding/json"
	"errors"
	"fmt"
	"maps"
)

// Name is an item's display name in each supported language.
type Name struct {
	EN string `json:"en"`
	SV string `json:"sv"`
}

// Item is one entry of the item catalog.
type Item struct {
	ID   string `json:"id"`
	Name Name   `json:"name"`
	// Icon names the image the UI draws for the item, such as "berry".
	Icon string `json:"icon"`
	// Key marks a key item, such as a quest item.
	Key bool `json:"key"`
	// Snack marks an item a critter may be offered in Snack Time.
	Snack bool `json:"snack"`
}

// entry is one element of items.json: the item, its ability, its pickup
// image and whether it is a hat, which the catalog keeps apart from Item and
// answers through Catalog.Ability, Catalog.Pickups and Catalog.IsHat.
type entry struct {
	Item
	// Ability is what holding the item lets the critter do: one of the
	// Ability constants, or empty for none.
	Ability string `json:"ability"`
	// Pickup names the image the item is drawn with while it lies in the
	// world, under sprites/ui/ without ".png", such as "icons/berry_64";
	// empty for the pulsing star.
	Pickup string `json:"pickup"`
	// Hat marks an item the critter can wear on its head. Wearing it is
	// cosmetic: it changes no ability.
	Hat bool `json:"hat"`
}

// The item abilities an items.json entry may name. The behaviour behind each
// ability is code; which item has it is data.
const (
	// AbilityLight opens a light gate, as a companion that lights the dark
	// does.
	AbilityLight = "light"
	// AbilityCutBramble cuts a bramble in front of the critter.
	AbilityCutBramble = "cut_bramble"
	// AbilityWade lets the critter wade through shallow water.
	AbilityWade = "wade"
	// AbilityExtraPetal raises the critter's petal maximum by one for each
	// held.
	AbilityExtraPetal = "extra_petal"
)

// Catalog is the list of every item the game knows, in data file order.
type Catalog struct {
	items []Item
	index map[string]int
	// abilities holds each item's ability by item id, without the items
	// that have none.
	abilities map[string]string
	// pickups holds each item's pickup image by item id, without the items
	// that have none.
	pickups map[string]string
	// hats holds the ids of the items that are hats.
	hats map[string]bool
}

// ParseCatalog parses an items.json file: a JSON array of items. It rejects
// an item with an empty or duplicate id, a missing English or Swedish name,
// a missing icon, or an ability that is not one of the Ability constants.
func ParseCatalog(data []byte) (*Catalog, error) {
	var entries []entry
	if err := json.Unmarshal(data, &entries); err != nil {
		return nil, fmt.Errorf("parse item catalog: %w", err)
	}
	c := &Catalog{
		items:     make([]Item, len(entries)),
		index:     make(map[string]int, len(entries)),
		abilities: make(map[string]string),
		pickups:   make(map[string]string),
		hats:      make(map[string]bool),
	}
	for i, e := range entries {
		it := e.Item
		if err := validate(it); err != nil {
			return nil, fmt.Errorf("item %d %q: %w", i, it.ID, err)
		}
		if !knownAbility(e.Ability) {
			return nil, fmt.Errorf("item %d %q: unknown ability %q", i, it.ID, e.Ability)
		}
		if _, dup := c.index[it.ID]; dup {
			return nil, fmt.Errorf("item %d %q: duplicate id", i, it.ID)
		}
		c.items[i] = it
		c.index[it.ID] = i
		if e.Ability != "" {
			c.abilities[it.ID] = e.Ability
		}
		if e.Pickup != "" {
			c.pickups[it.ID] = e.Pickup
		}
		if e.Hat {
			c.hats[it.ID] = true
		}
	}
	return c, nil
}

func validate(it Item) error {
	switch {
	case it.ID == "":
		return errors.New("empty id")
	case it.Name.EN == "":
		return errors.New("missing en name")
	case it.Name.SV == "":
		return errors.New("missing sv name")
	case it.Icon == "":
		return errors.New("missing icon")
	}
	return nil
}

// knownAbility reports whether a is empty or one of the Ability constants.
func knownAbility(a string) bool {
	switch a {
	case "", AbilityLight, AbilityCutBramble, AbilityWade, AbilityExtraPetal:
		return true
	}
	return false
}

// Item returns the catalog entry with the given id, and false when the
// catalog has no such item.
func (c *Catalog) Item(id string) (Item, bool) {
	i, ok := c.index[id]
	if !ok {
		return Item{}, false
	}
	return c.items[i], true
}

// Ability returns the ability of the item id, one of the Ability constants;
// "" for an item without one or not in the catalog.
func (c *Catalog) Ability(id string) string {
	return c.abilities[id]
}

// Pickups returns the pickup image of every item that has one, by item id:
// the name of an image under sprites/ui/ without ".png", which the item is
// drawn with while it lies in the world. The map is a copy.
func (c *Catalog) Pickups() map[string]string {
	return maps.Clone(c.pickups)
}

// IsHat reports whether the item id is a hat the critter can wear; false for
// an item that is not one or not in the catalog.
func (c *Catalog) IsHat(id string) bool {
	return c.hats[id]
}

// Hats returns every item that is a hat, in catalog order. The slice is a
// copy.
func (c *Catalog) Hats() []Item {
	var out []Item
	for _, it := range c.items {
		if c.hats[it.ID] {
			out = append(out, it)
		}
	}
	return out
}

// Items returns every item in catalog order. The slice is a copy.
func (c *Catalog) Items() []Item {
	return append([]Item(nil), c.items...)
}
