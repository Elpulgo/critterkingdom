package save

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestAutosaver_WritesNothingUntilASavePointIsMarkedThenTheGameAtTheFlush(t *testing.T) {
	store := FileStore{Dir: t.TempDir()}
	game := SaveGame{Critter: Critter{Name: "Pip"}}
	captured := false
	a := NewAutosaver(store, "slot1", func() SaveGame {
		captured = true
		return game
	})

	if err := a.Flush(); err != nil {
		t.Fatalf("Flush before any save point unexpected error: %v", err)
	}
	if captured {
		t.Errorf("Flush before any save point captured the game, want no capture")
	}
	if _, err := Read(store, "slot1"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("Read(slot1) after Flush with no save point: err = %v, want ErrNotFound", err)
	}

	a.MarkDirty()
	game.Critter.Name = "Bramble"
	a.MarkDirty()
	game.Critter.Name = "Clover"
	if err := a.Flush(); err != nil {
		t.Fatalf("Flush after save points unexpected error: %v", err)
	}
	game.Critter.Name = "Dandelion"
	if err := a.Flush(); err != nil {
		t.Fatalf("second Flush unexpected error: %v", err)
	}

	got, err := Read(store, "slot1")
	if err != nil {
		t.Fatalf("Read(slot1) unexpected error: %v", err)
	}
	if got.Critter.Name != "Clover" {
		t.Errorf("slot1 holds critter %q, want %q (the game at the flush after the save points)",
			got.Critter.Name, "Clover")
	}
}

func TestAutosaver_AFailedWriteIsRetriedOnTheNextFlush(t *testing.T) {
	// A regular file where the save directory should be makes every write fail.
	dir := filepath.Join(t.TempDir(), "saves")
	if err := os.WriteFile(dir, []byte("not a directory"), 0o644); err != nil {
		t.Fatalf("block save directory: %v", err)
	}
	store := FileStore{Dir: dir}
	a := NewAutosaver(store, "slot1", func() SaveGame {
		return SaveGame{Critter: Critter{Name: "Pip"}}
	})

	a.MarkDirty()
	if err := a.Flush(); err == nil {
		t.Fatalf("Flush into a blocked directory: err = nil, want an error")
	}

	if err := os.Remove(dir); err != nil {
		t.Fatalf("unblock save directory: %v", err)
	}
	if err := a.Flush(); err != nil {
		t.Fatalf("Flush after unblocking unexpected error: %v", err)
	}

	got, err := Read(store, "slot1")
	if err != nil {
		t.Fatalf("Read(slot1) after retry unexpected error: %v", err)
	}
	if got.Critter.Name != "Pip" {
		t.Errorf("slot1 holds critter %q after retry, want %q", got.Critter.Name, "Pip")
	}
}
