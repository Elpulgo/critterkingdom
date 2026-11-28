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

func TestFileStore_EachSlotHoldsItsOwnGame(t *testing.T) {
	store := FileStore{Dir: t.TempDir()}
	inProgress := gameInProgress()
	fresh := SaveGame{Version: 2, Critter: Critter{Name: "Moss", Species: "frog", Colour: "green"}}
	key1, _ := SlotKey(1)
	key2, _ := SlotKey(2)

	if err := Write(store, key1, inProgress); err != nil {
		t.Fatalf("Write(%s) unexpected error: %v", key1, err)
	}
	if err := Write(store, key2, fresh); err != nil {
		t.Fatalf("Write(%s) unexpected error: %v", key2, err)
	}

	got1, err := Read(store, key1)
	if err != nil {
		t.Fatalf("Read(%s) unexpected error: %v", key1, err)
	}
	got2, err := Read(store, key2)
	if err != nil {
		t.Fatalf("Read(%s) unexpected error: %v", key2, err)
	}
	if got1.Critter.Name != "Pip" || got1.Progress == nil || got1.Progress.Map != "meadow" {
		t.Errorf("Read(%s) = %+v with progress %+v, want Pip in the meadow", key1, got1, got1.Progress)
	}
	if got2 != fresh {
		t.Errorf("Read(%s) = %+v, want %+v", key2, got2, fresh)
	}
}
