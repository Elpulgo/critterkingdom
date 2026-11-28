package save

// Autosaver writes a playthrough to one save slot at most once per flush.
// The game marks it dirty at each save point and flushes it once at the end
// of a tick, so a burst of save points becomes one write holding the game as
// it is at the flush. It is not safe for concurrent use.
type Autosaver struct {
	store   Store
	key     string
	capture func() SaveGame
	dirty   bool
}

// NewAutosaver returns an Autosaver that writes what capture returns to key
// in store. capture is called only by a Flush that writes.
func NewAutosaver(store Store, key string, capture func() SaveGame) *Autosaver {
	return &Autosaver{store: store, key: key, capture: capture}
}

// MarkDirty records that the game reached a save point, so the next Flush
// writes it.
func (a *Autosaver) MarkDirty() {
	a.dirty = true
}

// Flush writes the game captured now when a save point was marked since the
// last successful Flush, and does nothing otherwise. When the write fails it
// returns the error and stays dirty, so a later Flush tries again.
func (a *Autosaver) Flush() error {
	if !a.dirty {
		return nil
	}
	if err := Write(a.store, a.key, a.capture()); err != nil {
		return err
	}
	a.dirty = false
	return nil
}
