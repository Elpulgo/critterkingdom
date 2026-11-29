package save

import (
	"errors"
	"fmt"
)

// SlotCount is the number of save slots, numbered 1 to SlotCount.
const SlotCount = 3

// ErrInvalidSlot reports a slot number outside 1..SlotCount.
var ErrInvalidSlot = errors.New("save: invalid save slot")

// SlotKey returns the store key of save slot n: "slot1" for slot 1 up to
// "slot3" for slot SlotCount. A slot outside 1..SlotCount returns an error
// wrapping ErrInvalidSlot.
func SlotKey(n int) (string, error) {
	if n < 1 || n > SlotCount {
		return "", fmt.Errorf("slot %d not in 1..%d: %w", n, SlotCount, ErrInvalidSlot)
	}
	return fmt.Sprintf("slot%d", n), nil
}
