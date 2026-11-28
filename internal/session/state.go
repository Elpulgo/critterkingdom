package session

import (
	"fmt"

	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
)

// State is the saveable state of a playthrough: where the quests stand, what
// the player carries and which map items were picked up. It is a plain JSON
// value meant to be embedded in a save game:
//
//	{"quests": {"quests": {"berry_pie": {"status": "active", "count": 2}}},
//	 "inventory": {"items": {"berry": 2}, "stickers": null, "companion": "", "weapons": null},
//	 "picked": [{"map": "meadow", "object": 3}, {"map": "meadow", "object": 12}]}
type State struct {
	Quests    quest.State     `json:"quests"`
	Inventory inventory.State `json:"inventory"`
	// Picked lists the picked map items, sorted by map name and object id.
	Picked []ItemKey `json:"picked"`
}

// Snapshot returns the session's saveable state as a copy: later changes to
// the session do not show in it.
func (s *Session) Snapshot() State {
	return State{
		Quests:    s.log.Snapshot(),
		Inventory: s.inv.Snapshot(),
		Picked:    s.Picked(),
	}
}

// Restore returns a playthrough over the quest definitions defs and the item
// catalog standing where state says, with the quest log listening on a new
// bus. It refuses a state the game data cannot hold — an unknown quest
// status, a quest step or counter out of range, an item id not in the catalog
// or a negative item count — and then returns no session. A picked key listed
// more than once is kept once. The session copies state, so later changes to
// state do not show in it.
func Restore(defs []quest.Definition, catalog *inventory.Catalog, state State) (*Session, error) {
	log, err := quest.Restore(defs, state.Quests)
	if err != nil {
		return nil, fmt.Errorf("restore session: %w", err)
	}
	inv, err := inventory.Restore(catalog, state.Inventory)
	if err != nil {
		return nil, fmt.Errorf("restore session: %w", err)
	}
	return newSession(defs, log, inv, state.Picked), nil
}
