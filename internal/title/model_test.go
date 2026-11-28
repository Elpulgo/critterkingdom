package title

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/save"
)

var (
	pip  = save.Critter{Name: "Pip", Species: "fox", Colour: "orange"}
	nova = save.Critter{Name: "Nova", Species: "hedgehog", Colour: "grey"}
)

// fill writes c to slot n of store.
func fill(t *testing.T, store save.Store, n int, c save.Critter) {
	t.Helper()
	key, err := save.SlotKey(n)
	if err != nil {
		t.Fatalf("SlotKey(%d): %v", n, err)
	}
	if err := save.Write(store, key, save.SaveGame{Critter: c}); err != nil {
		t.Fatalf("write slot %d: %v", n, err)
	}
}

// newModel opens the title on store, failing the test on a settings error.
func newModel(t *testing.T, store save.Store) *Model {
	t.Helper()
	m, err := New(store)
	if err != nil {
		t.Fatalf("New: unexpected error: %v", err)
	}
	return m
}

func lastSlot(t *testing.T, store save.Store) int {
	t.Helper()
	st, err := save.ReadSettings(store)
	if err != nil {
		t.Fatalf("ReadSettings: %v", err)
	}
	return st.LastSlot
}

func readFile(t *testing.T, path string) []byte {
	t.Helper()
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read %s: %v", path, err)
	}
	return data
}

func TestContinue_StartsTheLastPlayedSlotOrElseTheFirstFilledOneAndRemembersIt(t *testing.T) {
	tests := []struct {
		name     string
		lastSlot int
		want     Result
	}{
		{"last played slot 3 is filled", 3, Result{Slot: 3, Critter: nova}},
		{"last played slot 2 is empty", 2, Result{Slot: 1, Critter: pip}},
		{"no slot played yet", 0, Result{Slot: 1, Critter: pip}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			store := save.FileStore{Dir: t.TempDir()}
			fill(t, store, 1, pip)
			fill(t, store, 3, nova)
			if err := save.WriteSettings(store, save.Settings{LastSlot: tc.lastSlot}); err != nil {
				t.Fatalf("WriteSettings: %v", err)
			}
			m := newModel(t, store)

			if err := m.Continue(); err != nil {
				t.Fatalf("Continue: unexpected error: %v", err)
			}

			got, ok := m.Result()
			if !ok || got != tc.want {
				t.Errorf("Result after one Continue = %+v, %v, want %+v, true", got, ok, tc.want)
			}
			if n := lastSlot(t, store); n != tc.want.Slot {
				t.Errorf("settings LastSlot = %d, want %d", n, tc.want.Slot)
			}
		})
	}
}

func TestPickSlot_AFilledSlotStartsItsSavedCritterAndIsRemembered(t *testing.T) {
	store := save.FileStore{Dir: t.TempDir()}
	fill(t, store, 1, pip)
	fill(t, store, 3, nova)
	if err := save.WriteSettings(store, save.Settings{LastSlot: 1}); err != nil {
		t.Fatalf("WriteSettings: %v", err)
	}
	m := newModel(t, store)

	if err := m.PickSlot(3); err != nil {
		t.Fatalf("PickSlot(3): unexpected error: %v", err)
	}

	want := Result{Slot: 3, Critter: nova}
	if got, ok := m.Result(); !ok || got != want {
		t.Errorf("Result = %+v, %v, want %+v, true", got, ok, want)
	}
	if n := lastSlot(t, store); n != 3 {
		t.Errorf("settings LastSlot = %d, want 3", n)
	}
}

func TestNewGame_ANewBunnyInSlot2IsSavedAndLeavesSlot1Untouched(t *testing.T) {
	dir := t.TempDir()
	store := save.FileStore{Dir: dir}
	fill(t, store, 1, pip)
	slot1 := readFile(t, filepath.Join(dir, "slot1.json"))
	m := newModel(t, store)

	steps := []struct {
		name string
		do   func() error
	}{
		{"PickSlot(2)", func() error { return m.PickSlot(2) }},
		{"PickSpecies(bunny)", func() error { return m.PickSpecies("bunny") }},
		{"PickColour(pink)", func() error { return m.PickColour("pink") }},
		{"PickName(Tuva)", func() error { return m.PickName("Tuva") }},
	}
	for _, s := range steps {
		if err := s.do(); err != nil {
			t.Fatalf("%s: unexpected error: %v", s.name, err)
		}
	}

	bunny := save.Critter{Name: "Tuva", Species: "bunny", Colour: "pink"}
	if got, ok := m.Result(); !ok || got != (Result{Slot: 2, Critter: bunny}) {
		t.Errorf("Result = %+v, %v, want slot 2 with %+v", got, ok, bunny)
	}
	fresh := newModel(t, store)
	if s := fresh.Slots()[1]; s.State != save.SlotFilled || s.Critter != bunny {
		t.Errorf("slot 2 in a fresh model = state %v critter %+v, want filled with %+v", s.State, s.Critter, bunny)
	}
	if n := lastSlot(t, store); n != 2 {
		t.Errorf("settings LastSlot = %d, want 2", n)
	}
	if after := readFile(t, filepath.Join(dir, "slot1.json")); !bytes.Equal(after, slot1) {
		t.Errorf("slot1.json = %q, want it unchanged as %q", after, slot1)
	}
}

func TestHome_AnEmptyStoreOffersNoContinue(t *testing.T) {
	store := save.FileStore{Dir: t.TempDir()}
	m := newModel(t, store)

	if s, ok := m.ContinueSlot(); ok {
		t.Errorf("ContinueSlot = %+v, true, want no Continue", s)
	}
	if err := m.Continue(); err != nil {
		t.Fatalf("Continue: unexpected error: %v", err)
	}
	if got, ok := m.Result(); ok {
		t.Errorf("Result after Continue on an empty store = %+v, want none", got)
	}
}

func TestPickSlot_AnUnreadableSlotIsRefusedAndItsBytesStay(t *testing.T) {
	dir := t.TempDir()
	corrupt := []byte("{\"version\":2,\"crit\x00ter")
	path := filepath.Join(dir, "slot2.json")
	if err := os.WriteFile(path, corrupt, 0o644); err != nil {
		t.Fatalf("write slot2: %v", err)
	}
	m := newModel(t, save.FileStore{Dir: dir})

	if err := m.PickSlot(2); err != nil {
		t.Fatalf("PickSlot(2): unexpected error: %v", err)
	}

	if got, ok := m.Result(); ok {
		t.Errorf("Result after picking an unreadable slot = %+v, want none", got)
	}
	if m.Screen() != Slots {
		t.Errorf("Screen after picking an unreadable slot = %v, want Slots", m.Screen())
	}
	if after := readFile(t, path); !bytes.Equal(after, corrupt) {
		t.Errorf("slot2.json = %q, want it unchanged as %q", after, corrupt)
	}
}

func TestBack_FromColourKeepsTheSpecies(t *testing.T) {
	m := newModel(t, save.FileStore{Dir: t.TempDir()})
	_ = m.PickSlot(1)
	_ = m.PickSpecies("hedgehog")

	_ = m.Back()

	if m.Screen() != Species || m.ChosenSpecies() != "hedgehog" {
		t.Errorf("after Back from Colour: screen %v species %q, want Species with hedgehog", m.Screen(), m.ChosenSpecies())
	}
}

func TestBack_LeavingBeforeTheNameWritesNothing(t *testing.T) {
	dir := t.TempDir()
	m := newModel(t, save.FileStore{Dir: dir})
	_ = m.PickSlot(1)
	_ = m.PickSpecies("bunny")
	_ = m.PickColour("cream")

	for range 3 {
		_ = m.Back()
	}

	if m.Screen() != Slots {
		t.Errorf("Screen after three Backs from Name = %v, want Slots", m.Screen())
	}
	if _, ok := m.Result(); ok {
		t.Error("Result after leaving before the name, want none")
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatalf("ReadDir: %v", err)
	}
	if len(entries) != 0 {
		t.Errorf("store directory holds %d files after leaving before the name, want none", len(entries))
	}
}

func TestSetLanguage_IsStoredInTheSettings(t *testing.T) {
	store := save.FileStore{Dir: t.TempDir()}
	m := newModel(t, store)

	if err := m.SetLanguage(i18n.English); err != nil {
		t.Fatalf("SetLanguage: unexpected error: %v", err)
	}

	st, err := save.ReadSettings(store)
	if err != nil || st.Lang != "en" {
		t.Errorf("settings = %+v, %v, want lang en", st, err)
	}
}

// fullStore stands in for a browser storage that is full or blocked: it
// loads like a file store but refuses every save.
type fullStore struct{ save.FileStore }

var errFull = errors.New("storage full")

func (fullStore) Save(string, []byte) error { return errFull }

func TestNewGame_AStoreThatFailsToSaveStillStartsTheGameAndReportsTheError(t *testing.T) {
	m := newModel(t, fullStore{save.FileStore{Dir: t.TempDir()}})
	_ = m.PickSlot(1)
	_ = m.PickSpecies("fox")
	_ = m.PickColour("yellow")

	err := m.TypeName("  Sixten  ")

	want := Result{Slot: 1, Critter: save.Critter{Name: "Sixten", Species: "fox", Colour: "yellow"}}
	if got, ok := m.Result(); !ok || got != want {
		t.Errorf("Result = %+v, %v, want %+v, true", got, ok, want)
	}
	if !errors.Is(err, errFull) {
		t.Errorf("TypeName error = %v, want it to wrap %v", err, errFull)
	}
}
