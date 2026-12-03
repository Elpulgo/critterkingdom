package session

import (
	"fmt"

	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
)

// State is the saveable state of a playthrough: where the quests stand, what
// the player carries, which map items were picked up, and which puzzles were
// solved, key doors unlocked and brambles cut, and which stickers hang on wall
// slots. It is a plain JSON value meant to be embedded in a save game (solved,
// opened, cut and decor are left out while empty, so a save from before they
// existed reads as none of them, with a bare wall). The worn
// hat travels in the inventory's "hat" key, likewise left out while no hat is
// worn, so a save from before hats loads bare-headed:
//
//	{"quests": {"quests": {"berry_pie": {"status": "active", "count": 2}}},
//	 "inventory": {"items": {"berry": 2}, "stickers": null, "companion": "", "weapons": null},
//	 "picked": [{"map": "meadow", "object": 3}, {"map": "meadow", "object": 12}]}
type State struct {
	Quests    quest.State     `json:"quests"`
	Inventory inventory.State `json:"inventory"`
	// Picked lists the picked map items, sorted by map name and object id.
	Picked []ItemKey `json:"picked"`
	// Solved lists the solved puzzles, sorted by map name and puzzle id.
	Solved []PuzzleKey `json:"solved,omitempty"`
	// Opened lists the unlocked key doors, sorted by map name and door
	// object id.
	Opened []ItemKey `json:"opened,omitempty"`
	// Cut lists the cut brambles, sorted by map name and bramble object id.
	Cut []ItemKey `json:"cut,omitempty"`
	// Decor lists the stickers on wall slots, sorted by map name and slot
	// object id.
	Decor []Decoration `json:"decor,omitempty"`
}

// Snapshot returns the session's saveable state as a copy: later changes to
// the session do not show in it.
func (s *Session) Snapshot() State {
	return State{
		Quests:    s.log.Snapshot(),
		Inventory: s.inv.Snapshot(),
		Picked:    s.Picked(),
		Solved:    s.solvedKeys(),
		Opened:    s.openedKeys(),
		Cut:       s.cutKeys(),
		Decor:     s.decorations(),
	}
}

// Restore returns a playthrough over the quest definitions defs and the item
// catalog standing where state says, with the quest log listening on a new
// bus. It refuses a state the game data cannot hold — an unknown quest
// status, a quest step or counter out of range, an item id not in the catalog,
// a negative item count or a worn hat that is not a held hat — and then
// returns no session. A picked item,
// solved puzzle, opened door or cut bramble listed more than once is kept
// once; a wall slot listed more than once holds the sticker listed last, and
// one listed with no sticker is empty. A decoration's sticker is not checked
// against the unlocked stickers. The session copies state, so later changes to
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
	return newSession(defs, log, inv, state), nil
}
