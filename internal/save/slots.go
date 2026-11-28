package save

import (
	"errors"
	"fmt"
)

// SlotCount is the number of save slots, numbered 1 to SlotCount.
const SlotCount = 3

// ErrInvalidSlot reports a slot number outside 1 to SlotCount.
var ErrInvalidSlot = errors.New("save: slot number out of range")

// SlotKey returns the store key for slot n ("slot1" to "slot3"). It returns
// an error wrapping ErrInvalidSlot when n is not between 1 and SlotCount.
func SlotKey(n int) (string, error) {
	if n < 1 || n > SlotCount {
		return "", fmt.Errorf("slot %d not in 1..%d: %w", n, SlotCount, ErrInvalidSlot)
	}
	return fmt.Sprintf("slot%d", n), nil
}

// SlotState says what a save slot holds.
type SlotState int

const (
	// SlotEmpty means nothing is saved in the slot; a new game may use it.
	SlotEmpty SlotState = iota
	// SlotFilled means the slot holds a save that reads back.
	SlotFilled
	// SlotUnreadable means something is saved in the slot but it cannot be
	// read: it is corrupt, from a newer game, or the store failed to load it.
	// The slot must not be overwritten.
	SlotUnreadable
)

// Slot is a summary of one save slot.
type Slot struct {
	// Number is the slot's number, 1 to SlotCount.
	Number int
	// State says whether the slot is empty, filled or unreadable.
	State SlotState
	// Critter is the saved critter when State is SlotFilled.
	Critter Critter
	// Err is why the slot could not be read when State is SlotUnreadable.
	Err error
}

// ReadSlots reads every save slot in s and reports, in slot order, whether
// each is empty, filled (with its critter) or unreadable. A load error other
// than ErrNotFound counts as unreadable, so a slot is only reported empty when
// the store is sure nothing is saved there. ReadSlots never writes to s.
func ReadSlots(s Store) [SlotCount]Slot {
	var slots [SlotCount]Slot
	for i := range slots {
		n := i + 1
		slots[i] = readSlot(s, n)
	}
	return slots
}

func readSlot(s Store, n int) Slot {
	slot := Slot{Number: n}
	key, err := SlotKey(n)
	if err != nil {
		slot.State = SlotUnreadable
		slot.Err = err
		return slot
	}
	sg, err := Read(s, key)
	switch {
	case err == nil:
		slot.State = SlotFilled
		slot.Critter = sg.Critter
	case errors.Is(err, ErrNotFound):
		slot.State = SlotEmpty
	default:
		slot.State = SlotUnreadable
		slot.Err = err
	}
	return slot
}
