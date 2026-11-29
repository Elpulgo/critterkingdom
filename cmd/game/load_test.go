package main

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"reflect"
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

func TestStart_ASavedCompanionIsFollowingAgainAfterAReload_AndOneThatIsNoSpeciesIsLeftHome(t *testing.T) {
	quests, items := shippedContent(t)
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	tests := []struct {
		name      string
		companion string
		want      bool
	}{
		{name: "the frog follows again", companion: "frog", want: true},
		{name: "a companion no longer in critters.json is left home", companion: "dragon", want: false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			store := save.FileStore{Dir: t.TempDir()}
			progress := session.State{Inventory: inventory.State{
				Stickers:  []string{tc.companion},
				Companion: tc.companion,
			}}
			sg := save.SaveGame{Progress: &save.Progress{Map: "village", Session: progress}}
			if err := save.Write(store, "slot1", sg); err != nil {
				t.Fatalf("Write(slot1): %v", err)
			}

			// What main does at start, in its order.
			loaded := loadPlaythrough(store, "slot1", "", quests, items)
			loaded.session.SetSpecies(speciesIDs(species))
			scene, err := startScene(nil, loaded, nil)
			if err != nil {
				t.Fatalf("startScene: %v", err)
			}
			showCompanion(scene, loaded.session, species)

			pos, ok := scene.CompanionPos()
			switch {
			case ok != tc.want:
				t.Errorf("companion in the world = %v at %v; want %v", ok, pos, tc.want)
			case ok && pos != scene.PlayerPos():
				t.Errorf("companion at %v; want at the critter's feet %v", pos, scene.PlayerPos())
			}
		})
	}
}
