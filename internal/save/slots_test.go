package save

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestReadSlots_ASaveInSlot2OnlyLeavesSlots1And3Empty(t *testing.T) {
	store := FileStore{Dir: t.TempDir()}
	bunny := Critter{Name: "Tuva", Species: "bunny", Colour: "cream"}
	if err := Write(store, "slot2", SaveGame{Critter: bunny}); err != nil {
		t.Fatalf("Write(slot2) unexpected error: %v", err)
	}

	slots := ReadSlots(store)

	want := [SlotCount]Slot{
		{Number: 1, State: SlotEmpty},
		{Number: 2, State: SlotFilled, Critter: bunny},
		{Number: 3, State: SlotEmpty},
	}
	if slots != want {
		t.Errorf("ReadSlots = %+v, want %+v", slots, want)
	}
}

func TestReadSlots_AnUnreadableSlotIsReportedAsSuchAndItsBytesStay(t *testing.T) {
	tests := []struct {
		name    string
		data    []byte
		wantErr error
	}{
		{"corrupt bytes", []byte("{\"version\":2,\"crit\x00ter"), ErrCorrupt},
		{"newer version", []byte(`{"version":99,"critter":{"name":"Pip","species":"fox","colour":"orange"}}`), ErrNewerVersion},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			path := filepath.Join(dir, "slot3.json")
			if err := os.WriteFile(path, tc.data, 0o644); err != nil {
				t.Fatalf("write slot3: %v", err)
			}

			slots := ReadSlots(FileStore{Dir: dir})

			got := slots[2]
			if got.Number != 3 || got.State != SlotUnreadable {
				t.Errorf("slot 3 = number %d state %v, want number 3 state SlotUnreadable", got.Number, got.State)
			}
			if !errors.Is(got.Err, tc.wantErr) {
				t.Errorf("slot 3 Err = %v, want errors.Is(_, %v)", got.Err, tc.wantErr)
			}
			if slots[0].State != SlotEmpty || slots[1].State != SlotEmpty {
				t.Errorf("slots 1 and 2 states = %v, %v, want both SlotEmpty", slots[0].State, slots[1].State)
			}
			after, err := os.ReadFile(path)
			if err != nil {
				t.Fatalf("slot3 file after ReadSlots: %v, want it still there", err)
			}
			if !bytes.Equal(after, tc.data) {
				t.Errorf("slot3 file after ReadSlots = %q, want it unchanged as %q", after, tc.data)
			}
		})
	}
}

func TestSlotKey_OnlySlots1To3HaveAKey(t *testing.T) {
	tests := []struct {
		slot    int
		wantKey string
		wantErr bool
	}{
		{0, "", true},
		{1, "slot1", false},
		{3, "slot3", false},
		{4, "", true},
	}
	for _, tc := range tests {
		key, err := SlotKey(tc.slot)
		if tc.wantErr {
			if !errors.Is(err, ErrInvalidSlot) {
				t.Errorf("SlotKey(%d) error = %v, want errors.Is(_, ErrInvalidSlot)", tc.slot, err)
			}
			continue
		}
		if err != nil || key != tc.wantKey {
			t.Errorf("SlotKey(%d) = %q, %v, want %q, nil", tc.slot, key, err, tc.wantKey)
		}
	}
}
