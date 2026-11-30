package main

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
)

// shippedContent returns the shipped quest definitions and item catalog.
func shippedContent(t *testing.T) ([]quest.Definition, *inventory.Catalog) {
	t.Helper()
	quests, err := assets.LoadQuests()
	if err != nil {
		t.Fatalf("LoadQuests: %v", err)
	}
	items, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	return quests, items
}

// hatAndBerries is a playthrough on the meadow with the hat picked up and
// Missing Hat on its talk step, and Berry Pie at 2 of 5 berries.
var hatAndBerries = session.State{
	Quests: quest.State{Quests: map[string]quest.QuestState{
		"missing_hat": {Status: "active", Step: 2},
		"berry_pie":   {Status: "active", Step: 0, Count: 2},
	}},
	Inventory: inventory.State{Items: map[string]int{"berry": 2, "grandmas_hat": 1}},
	Picked: []session.ItemKey{
		{Map: "meadow", ObjectID: 3},
		{Map: "meadow", ObjectID: 7},
		{Map: "meadow", ObjectID: 12},
	},
}

// isNewGame reports whether st is a playthrough nothing has happened in yet.
func isNewGame(st session.State) bool {
	return len(st.Quests.Quests) == 0 && len(st.Inventory.Items) == 0 && len(st.Picked) == 0
}

func TestLoadPlaythrough_AGameInProgressResumesWhereItWasSaved_AndAnEmptySlotStartsANewGame(t *testing.T) {
	quests, items := shippedContent(t)
	pip := save.Critter{Name: "Pip", Species: "fox", Colour: "red"}
	inProgress := save.SaveGame{Critter: pip, Progress: &save.Progress{Map: "meadow", X: 312.5, Y: 148, Session: hatAndBerries}}

	tests := []struct {
		name    string
		saved   *save.SaveGame // nil leaves the slot empty
		mapFlag string
		want    playthrough // its session is not compared
		// wantState is the session's snapshot; nil means a new game.
		wantState *session.State
	}{
		{
			name:      "a game in progress resumes its quests, inventory, map and position",
			saved:     &inProgress,
			want:      playthrough{critter: pip, startMap: "meadow", startAt: geom.Vec{X: 312.5, Y: 148}, resume: true, autosave: true},
			wantState: &hatAndBerries,
		},
		{
			name: "an empty slot starts a new game in the village",
			want: playthrough{startMap: "village", autosave: true},
		},
		{
			name:  "a save with no playthrough yet starts a new game and keeps its critter",
			saved: &save.SaveGame{Critter: pip},
			want:  playthrough{critter: pip, startMap: "village", autosave: true},
		},
		{
			name:      "-map starts on that map's spawn but keeps the saved quests",
			saved:     &inProgress,
			mapFlag:   "testroom",
			want:      playthrough{critter: pip, startMap: "testroom", autosave: true},
			wantState: &hatAndBerries,
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			store := save.FileStore{Dir: t.TempDir()}
			if tc.saved != nil {
				if err := save.Write(store, "slot1", *tc.saved); err != nil {
					t.Fatalf("Write(slot1): %v", err)
				}
			}

			got := loadPlaythrough(store, "slot1", tc.mapFlag, quests, items)

			state := got.session.Snapshot()
			got.session = nil
			if got != tc.want {
				t.Errorf("loadPlaythrough = %+v, want %+v", got, tc.want)
			}
			switch {
			case tc.wantState == nil && !isNewGame(state):
				t.Errorf("session = %+v, want a new game", state)
			case tc.wantState != nil && !reflect.DeepEqual(state, *tc.wantState):
				t.Errorf("session = %+v, want %+v", state, *tc.wantState)
			}
		})
	}
}

func TestLoadPlaythrough_AnUnusableSaveIsNeverOverwrittenWithoutACopy(t *testing.T) {
	quests, items := shippedContent(t)
	corrupt := []byte(`{"version": 2, "critter": `)
	unknownItem := []byte(`{"version": 2, "critter": {"name": "Pip"}, "progress": {"map": "meadow", "x": 1, "y": 2,` +
		` "session": {"quests": {"quests": {}}, "inventory": {"items": {"golden_acorn": 1}}, "picked": []}}}`)
	newer := []byte(`{"version": 99, "critter": {"name": "Pip"}}`)

	tests := []struct {
		name string
		data []byte
		// setup prepares the save directory before the slot is written.
		setup        func(t *testing.T, dir string)
		wantAutosave bool
		wantBroken   bool // the slot's bytes are kept under slot1-broken
	}{
		{name: "a corrupt save is kept under slot1-broken and the slot is free", data: corrupt, wantAutosave: true, wantBroken: true},
		{name: "a save the quests and items refuse is kept under slot1-broken and the slot is free", data: unknownItem, wantAutosave: true, wantBroken: true},
		{name: "a save from a newer game is left alone with autosave off", data: newer},
		{
			name: "a corrupt save that cannot be copied turns autosave off",
			data: corrupt,
			setup: func(t *testing.T, dir string) {
				// A directory where the copy's file goes makes the copy fail.
				if err := os.Mkdir(filepath.Join(dir, "slot1-broken.json"), 0o755); err != nil {
					t.Fatal(err)
				}
			},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			store := save.FileStore{Dir: dir}
			if tc.setup != nil {
				tc.setup(t, dir)
			}
			if err := store.Save("slot1", tc.data); err != nil {
				t.Fatalf("Save(slot1): %v", err)
			}

			got := loadPlaythrough(store, "slot1", "", quests, items)

			if got.autosave != tc.wantAutosave {
				t.Errorf("autosave = %v, want %v", got.autosave, tc.wantAutosave)
			}
			if got.resume || got.startMap != "village" || got.critter != (save.Critter{}) || !isNewGame(got.session.Snapshot()) {
				t.Errorf("loadPlaythrough = %+v with session %+v, want a new game in the village", got, got.session.Snapshot())
			}
			if slot, err := store.Load("slot1"); err != nil || !bytes.Equal(slot, tc.data) {
				t.Errorf("slot1 = %q, %v; want it unchanged as %q", slot, err, tc.data)
			}
			broken, err := store.Load("slot1-broken")
			switch {
			case tc.wantBroken && (err != nil || !bytes.Equal(broken, tc.data)):
				t.Errorf("slot1-broken = %q, %v; want %q", broken, err, tc.data)
			case !tc.wantBroken && tc.setup == nil && !errors.Is(err, save.ErrNotFound):
				t.Errorf("slot1-broken = %q, %v; want no copy", broken, err)
			}
		})
	}
}

func TestStartScene_ASavedGameStartsWithThreePetalsPlusOnePerBigPetalHeldUpToFive(t *testing.T) {
	quests, items := shippedContent(t)
	tests := []struct {
		name       string
		bigPetals  int
		wantPetals int
	}{
		{name: "one Big Petal gives four", bigPetals: 1, wantPetals: 4},
		{name: "two Big Petals give five", bigPetals: 2, wantPetals: 5},
		{name: "four Big Petals still give five", bigPetals: 4, wantPetals: 5},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			store := save.FileStore{Dir: t.TempDir()}
			held := session.State{Inventory: inventory.State{Items: map[string]int{"big_petal": tc.bigPetals}}}
			// At the village's start spawn: the village has no enemies, so
			// the scene needs no enemy definitions.
			sg := save.SaveGame{Progress: &save.Progress{Map: "village", X: 328, Y: 312, Session: held}}
			if err := save.Write(store, "slot1", sg); err != nil {
				t.Fatalf("Write(slot1): %v", err)
			}

			scene, err := startScene(nil, loadPlaythrough(store, "slot1", "", quests, items), nil)
			if err != nil {
				t.Fatalf("startScene: %v", err)
			}

			if petals, maxPetals := scene.Petals(); petals != tc.wantPetals || maxPetals != tc.wantPetals {
				t.Errorf("scene starts with %d of %d petals; want %d of %d", petals, maxPetals, tc.wantPetals, tc.wantPetals)
			}
		})
	}
}

func TestLoadPlaythrough_TheSlotsPickedPresetComesBackOnLoad_AndSurvivesTheNextAutosave(t *testing.T) {
	quests, items := shippedContent(t)
	pip := save.Critter{Name: "Pip", Species: "fox", Colour: "red"}

	tests := []struct {
		name  string
		saved save.SaveGame
	}{
		{
			name:  "a game in progress",
			saved: save.SaveGame{Critter: pip, Progress: &save.Progress{Map: "meadow", X: 312.5, Y: 148, Session: hatAndBerries}, Preset: "little-explorer"},
		},
		{
			name:  "a save with only a critter",
			saved: save.SaveGame{Critter: pip, Preset: "little-explorer"},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			store := save.FileStore{Dir: t.TempDir()}
			if err := save.Write(store, "slot1", tc.saved); err != nil {
				t.Fatalf("Write(slot1): %v", err)
			}

			first := loadPlaythrough(store, "slot1", "", quests, items)
			if first.preset != "little-explorer" {
				t.Fatalf("preset after loading = %q, want %q", first.preset, "little-explorer")
			}
			autosaver := newSlotAutosaver(store, "slot1", first.critter, first.session,
				func() (string, geom.Vec) { return "meadow", geom.Vec{X: 312.5, Y: 148} },
				func() string { return first.preset })
			autosaver.MarkDirty()
			if err := autosaver.Flush(); err != nil {
				t.Fatalf("Flush: %v", err)
			}
			again := loadPlaythrough(store, "slot1", "", quests, items)

			if again.preset != "little-explorer" {
				t.Errorf("preset after an autosave = %q, want %q", again.preset, "little-explorer")
			}
			if again.startMap != "meadow" || again.startAt != (geom.Vec{X: 312.5, Y: 148}) || !again.resume {
				t.Errorf("start after an autosave = %q at %+v (resume %v), want meadow at (312.5, 148) resumed", again.startMap, again.startAt, again.resume)
			}
			if got := again.session.Snapshot(); !reflect.DeepEqual(got, first.session.Snapshot()) {
				t.Errorf("session after an autosave = %+v, want %+v", got, first.session.Snapshot())
			}
		})
	}
}

func TestLoadPlaythrough_ASlotWithNoPickedPresetLoadsWithNone(t *testing.T) {
	quests, items := shippedContent(t)
	tests := []struct {
		name string
		data []byte // nil leaves the slot empty
	}{
		{name: "an empty slot"},
		{name: "a version 1 save from before presets", data: []byte(`{"version":1,"name":"Pip","species":"fox","colour":"red"}`)},
		{
			name: "a version 2 save from before presets",
			data: []byte(`{"version":2,"critter":{"name":"Pip","species":"fox","colour":"red"},` +
				`"progress":{"map":"meadow","x":1,"y":2,"session":{"quests":{"quests":{}},"inventory":{"items":{}},"picked":[]}}}`),
		},
		{
			// The save is moved aside and a new game starts, so its preset
			// must not carry over to the new game.
			name: "a save the items refuse, even with a preset in it",
			data: []byte(`{"version":2,"critter":{"name":"Pip"},"preset":"little-explorer",` +
				`"progress":{"map":"meadow","x":1,"y":2,"session":{"quests":{"quests":{}},"inventory":{"items":{"golden_acorn":1}},"picked":[]}}}`),
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			store := save.FileStore{Dir: t.TempDir()}
			if tc.data != nil {
				if err := store.Save("slot1", tc.data); err != nil {
					t.Fatalf("Save(slot1): %v", err)
				}
			}

			got := loadPlaythrough(store, "slot1", "", quests, items)

			if got.preset != "" {
				t.Errorf("preset = %q, want none picked", got.preset)
			}
		})
	}
}

func TestStartSlot_TheSlotOptionChoosesTheSlotOnlyWhenTheTitleIsSkipped(t *testing.T) {
	tests := []struct {
		name string
		opts options
		// want is the slot the run starts in, 0 when the title picks it.
		want int
		// ignored is true when a log line should name the slot option as
		// ignored.
		ignored bool
	}{
		{name: "title skipped without -slot starts slot 1", opts: options{title: false, slot: "1"}, want: 1},
		{name: "title skipped with -slot 3 starts slot 3", opts: options{title: false, slot: "3", slotGiven: true}, want: 3},
		{name: "title shown without -slot leaves the slot to the title and logs nothing", opts: options{title: true, slot: "1"}, want: 0},
		{name: "title shown with -slot 3 leaves the slot to the title and logs it as ignored", opts: options{title: true, slot: "3", slotGiven: true}, want: 0, ignored: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := startSlot(tc.opts)
			if got != tc.want {
				t.Errorf("startSlot(%+v) = %d; want slot %d", tc.opts, got, tc.want)
			}
			if tc.ignored {
				if err == nil || !strings.Contains(err.Error(), `"3"`) || !strings.Contains(err.Error(), "ignored") {
					t.Errorf("startSlot(%+v) error = %v; want one line naming slot \"3\" as ignored", tc.opts, err)
				}
			} else if err != nil {
				t.Errorf("startSlot(%+v) error = %v; want nothing to log", tc.opts, err)
			}
		})
	}
}
