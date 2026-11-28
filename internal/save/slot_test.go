package save

import (
	"errors"
	"testing"
)

func TestSlotKey_NamesTheThreeSlots(t *testing.T) {
	want := map[int]string{1: "slot1", 2: "slot2", 3: "slot3"}
	for n := 1; n <= SlotCount; n++ {
		got, err := SlotKey(n)
		if err != nil || got != want[n] {
			t.Errorf("SlotKey(%d) = %q, %v; want %q, nil", n, got, err, want[n])
		}
	}
	if SlotCount != 3 {
		t.Errorf("SlotCount = %d, want 3", SlotCount)
	}
}

func TestSlotKey_RejectsSlotsOutsideOneToThree(t *testing.T) {
	for _, n := range []int{-1, 0, 4, 10} {
		key, err := SlotKey(n)
		if !errors.Is(err, ErrInvalidSlot) {
			t.Errorf("SlotKey(%d) error = %v, want errors.Is(_, ErrInvalidSlot)", n, err)
		}
		if key != "" {
			t.Errorf("SlotKey(%d) key = %q, want \"\"", n, key)
		}
	}
}
