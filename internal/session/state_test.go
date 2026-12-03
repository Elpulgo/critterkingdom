package session_test

import (
	"encoding/json"
	"errors"
	"reflect"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/session"
)

// stateCatalog and stateDefs are the item catalog and the quests the state
// tests save and restore: Berry Pie and The Missing Hat.
func stateCatalog(t *testing.T) (*inventory.Catalog, []quest.Definition) {
	t.Helper()
	catalog, err := inventory.ParseCatalog([]byte(catalogJSON))
	if err != nil {
		t.Fatalf("ParseCatalog: %v", err)
	}
	var defs []quest.Definition
	for _, f := range []string{berryPieJSON, missingHatJSON} {
		d, err := quest.Parse([]byte(f))
		if err != nil {
			t.Fatalf("quest.Parse: %v", err)
		}
		defs = append(defs, d)
	}
	return catalog, defs
}

// gameInProgress returns a session with The Missing Hat done (hat picked at
// meadow object 9) and Berry Pie on its collect step at 2 of 5 berries
// (meadow objects 3 and 12 picked).
func gameInProgress(t *testing.T, defs []quest.Definition, catalog *inventory.Catalog) *session.Session {
	t.Helper()
	s := session.New(defs, catalog)
	for _, id := range []string{"missing_hat", "berry_pie"} {
		if err := s.Log().Start(id); err != nil {
			t.Fatalf("Start(%s): %v", id, err)
		}
	}
	s.EnterArea("meadow")
	mustCollect(t, s, session.ItemKey{Map: "meadow", ObjectID: 9}, "grandmas_hat")
	s.TalkTo("grandma_hedgehog")
	mustCollect(t, s, session.ItemKey{Map: "meadow", ObjectID: 12}, "berry")
	mustCollect(t, s, session.ItemKey{Map: "meadow", ObjectID: 3}, "berry")
	return s
}

func mustCollect(t *testing.T, s *session.Session, key session.ItemKey, item string) {
	t.Helper()
	if err := s.Collect(key, item); err != nil {
		t.Fatalf("Collect(%v, %s): %v", key, item, err)
	}
}

func TestRestore_GameInProgressPlaysOnFromWhereItWasSaved(t *testing.T) {
	catalog, defs := stateCatalog(t)
	r, err := session.Restore(defs, catalog, gameInProgress(t, defs, catalog).Snapshot())
	if err != nil {
		t.Fatalf("Restore: %v", err)
	}

	if got := r.Log().Status("missing_hat"); got != quest.Done {
		t.Errorf("missing_hat status = %v, want Done", got)
	}
	if step, count, of, ok := r.Log().Progress("berry_pie"); !ok || step != 0 || count != 2 || of != 5 {
		t.Errorf("berry_pie progress = step %d, %d/%d (active %v); want step 0, 2/5", step, count, of, ok)
	}
	if berries, hats := r.Inventory().Count("berry"), r.Inventory().Count("grandmas_hat"); berries != 2 || hats != 1 {
		t.Errorf("holding %d berries and %d hats, want 2 and 1", berries, hats)
	}
	wantPicked := []session.ItemKey{{Map: "meadow", ObjectID: 3}, {Map: "meadow", ObjectID: 9}, {Map: "meadow", ObjectID: 12}}
	if got := r.Picked(); !slices.Equal(got, wantPicked) {
		t.Errorf("Picked() = %v, want %v", got, wantPicked)
	}

	// The restored log listens on the restored session's bus.
	var changes []quest.Change
	r.OnChange(func(c quest.Change) { changes = append(changes, c) })
	mustCollect(t, r, session.ItemKey{Map: "meadow", ObjectID: 5}, "berry")
	want := []quest.Change{{Quest: "berry_pie", Kind: quest.Progressed, Step: 0, Count: 3, Of: 5}}
	if !reflect.DeepEqual(changes, want) {
		t.Errorf("third berry: changes = %+v, want %+v", changes, want)
	}

	picked := session.ItemKey{Map: "meadow", ObjectID: 3}
	if r.ItemShown(picked, "berry_pie") {
		t.Errorf("a berry picked before the save is shown again")
	}
	if err := r.Collect(picked, "berry"); !errors.Is(err, session.ErrAlreadyPicked) {
		t.Errorf("collecting a berry picked before the save = %v, want ErrAlreadyPicked", err)
	}
}

func TestSnapshot_IsNotChangedByLaterPlay(t *testing.T) {
	catalog, defs := stateCatalog(t)
	s := gameInProgress(t, defs, catalog)
	snap := s.Snapshot()

	mustCollect(t, s, session.ItemKey{Map: "meadow", ObjectID: 5}, "berry")
	s.Inventory().UnlockSticker("pie_helper")

	want := session.State{
		Quests: quest.State{Quests: map[string]quest.QuestState{
			"berry_pie":   {Status: "active", Step: 0, Count: 2},
			"missing_hat": {Status: "done"},
		}},
		Inventory: inventory.State{Items: map[string]int{"berry": 2, "cookie": 1, "grandmas_hat": 1}, Stickers: []string{"hat_hero"}},
		Picked:    []session.ItemKey{{Map: "meadow", ObjectID: 3}, {Map: "meadow", ObjectID: 9}, {Map: "meadow", ObjectID: 12}},
	}
	if !reflect.DeepEqual(snap, want) {
		t.Errorf("snapshot after more play = %+v, want %+v", snap, want)
	}
}

func TestState_SurvivesAJSONRoundTrip(t *testing.T) {
	catalog, defs := stateCatalog(t)
	snap := gameInProgress(t, defs, catalog).Snapshot()

	data, err := json.Marshal(snap)
	if err != nil {
		t.Fatalf("Marshal: %v", err)
	}
	const wantJSON = `{"quests":{"quests":{"berry_pie":{"status":"active","count":2},"missing_hat":{"status":"done"}}},` +
		`"inventory":{"items":{"berry":2,"cookie":1,"grandmas_hat":1},"stickers":["hat_hero"],"companion":"","weapons":null},` +
		`"picked":[{"map":"meadow","object":3},{"map":"meadow","object":9},{"map":"meadow","object":12}]}`
	if string(data) != wantJSON {
		t.Errorf("JSON = %s\nwant   %s", data, wantJSON)
	}
	var back session.State
	if err := json.Unmarshal(data, &back); err != nil {
		t.Fatalf("Unmarshal: %v", err)
	}
	if !reflect.DeepEqual(back, snap) {
		t.Errorf("state after JSON round trip = %+v, want %+v", back, snap)
	}
}

func TestRestore_RefusesAStateTheGameDataCannotHold(t *testing.T) {
	catalog, defs := stateCatalog(t)
	tests := []struct {
		name    string
		quests  map[string]quest.QuestState
		items   map[string]int
		wantErr error // checked with errors.Is when set
	}{
		{name: "unknown item id", items: map[string]int{"acorn": 1}, wantErr: inventory.ErrUnknownItem},
		{name: "negative item count", items: map[string]int{"berry": -1}, wantErr: inventory.ErrInvalidCount},
		{name: "step past the quest's last step", quests: map[string]quest.QuestState{"berry_pie": {Status: "active", Step: 2}}},
		{name: "negative step", quests: map[string]quest.QuestState{"berry_pie": {Status: "active", Step: -1}}},
		{name: "count reaching what the step needs", quests: map[string]quest.QuestState{"berry_pie": {Status: "active", Count: 5}}},
		{name: "unknown quest status", quests: map[string]quest.QuestState{"berry_pie": {Status: "paused"}}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			state := session.State{
				Quests:    quest.State{Quests: tc.quests},
				Inventory: inventory.State{Items: tc.items},
			}
			s, err := session.Restore(defs, catalog, state)
			if err == nil || (tc.wantErr != nil && !errors.Is(err, tc.wantErr)) {
				t.Errorf("Restore error = %v, want an error (wrapping %v)", err, tc.wantErr)
			}
			if s != nil {
				t.Errorf("Restore returned a session along with its error")
			}
		})
	}
}

func TestRestore_APickedKeyListedTwiceIsKeptOnce(t *testing.T) {
	catalog, defs := stateCatalog(t)
	berry := session.ItemKey{Map: "meadow", ObjectID: 3}
	r, err := session.Restore(defs, catalog, session.State{Picked: []session.ItemKey{berry, berry}})
	if err != nil {
		t.Fatalf("Restore: %v", err)
	}
	if got, want := r.Picked(), []session.ItemKey{berry}; !slices.Equal(got, want) {
		t.Errorf("Picked() = %v, want %v", got, want)
	}
}

func TestRestore_SolvedPuzzlesAndUnlockedKeyDoorsStaySolvedAndOpenWithTheKeySpent(t *testing.T) {
	// A key door unlocked before the save stays open after the load, or the
	// key it took, gone from the saved inventory, would leave it locked for
	// good.
	catalog, defs := stateCatalog(t)
	s := session.New(defs, catalog)
	if err := s.Inventory().Add(session.KeyItem, 1); err != nil {
		t.Fatalf("Add key: %v", err)
	}
	door := session.ItemKey{Map: "puzzle_test", ObjectID: 41}
	if !s.UnlockDoor(door) {
		t.Fatal("UnlockDoor with a key = false, want true")
	}
	s.SolvePuzzle(session.PuzzleKey{Map: "puzzle_test", ID: "step_room"})
	s.SolvePuzzle(session.PuzzleKey{Map: "meadow", ID: "gate"})

	data, err := json.Marshal(s.Snapshot())
	if err != nil {
		t.Fatalf("Marshal: %v", err)
	}
	const wantJSON = `{"quests":{"quests":{}},` +
		`"inventory":{"items":{},"stickers":null,"companion":"","weapons":null},` +
		`"picked":[],` +
		`"solved":[{"map":"meadow","id":"gate"},{"map":"puzzle_test","id":"step_room"}],` +
		`"opened":[{"map":"puzzle_test","object":41}]}`
	if string(data) != wantJSON {
		t.Errorf("JSON = %s\nwant   %s", data, wantJSON)
	}
	var state session.State
	if err := json.Unmarshal(data, &state); err != nil {
		t.Fatalf("Unmarshal: %v", err)
	}
	r, err := session.Restore(defs, catalog, state)
	if err != nil {
		t.Fatalf("Restore: %v", err)
	}

	for _, p := range []session.PuzzleKey{{Map: "puzzle_test", ID: "step_room"}, {Map: "meadow", ID: "gate"}} {
		if !r.PuzzleSolved(p) {
			t.Errorf("PuzzleSolved(%v) after the load = false, want true", p)
		}
	}
	if !r.DoorOpened(door) || !r.UnlockDoor(door) {
		t.Errorf("door unlocked before the save: open %v; want open, and passable without a key", r.DoorOpened(door))
	}
	if got := r.Inventory().Count(session.KeyItem); got != 0 {
		t.Errorf("holding %d keys after the load, want 0: the key was spent", got)
	}
}

func TestRestore_CutBramblesStayCutAndASaveFromBeforeCuttingReadsAsNoneCut(t *testing.T) {
	catalog, defs := stateCatalog(t)
	woods := session.ItemKey{Map: "woods", ObjectID: 4}
	gate7 := session.ItemKey{Map: "gate_test", ObjectID: 7}
	gate2 := session.ItemKey{Map: "gate_test", ObjectID: 2}

	t.Run("cut before the save, still cut after the load", func(t *testing.T) {
		s := session.New(defs, catalog)
		var saves []session.State
		s.OnSavePoint(func() { saves = append(saves, s.Snapshot()) })
		s.CutBramble(woods)
		s.CutBramble(gate7)
		s.CutBramble(gate2)
		s.CutBramble(gate7) // already cut: kept once, no new save point
		if len(saves) != 3 {
			t.Fatalf("cutting 3 brambles, one of them twice, reached %d save points, want 3", len(saves))
		}

		data, err := json.Marshal(s.Snapshot())
		if err != nil {
			t.Fatalf("Marshal: %v", err)
		}
		const wantJSON = `{"quests":{"quests":{}},` +
			`"inventory":{"items":{},"stickers":null,"companion":"","weapons":null},` +
			`"picked":[],` +
			`"cut":[{"map":"gate_test","object":2},{"map":"gate_test","object":7},{"map":"woods","object":4}]}`
		if string(data) != wantJSON {
			t.Errorf("JSON = %s\nwant   %s", data, wantJSON)
		}
		var state session.State
		if err := json.Unmarshal(data, &state); err != nil {
			t.Fatalf("Unmarshal: %v", err)
		}
		r, err := session.Restore(defs, catalog, state)
		if err != nil {
			t.Fatalf("Restore: %v", err)
		}
		for _, k := range []session.ItemKey{woods, gate7, gate2} {
			if !r.BrambleCut(k) {
				t.Errorf("BrambleCut(%v) after the load = false, want true", k)
			}
		}
		if r.BrambleCut(session.ItemKey{Map: "gate_test", ObjectID: 3}) {
			t.Errorf("a bramble never cut reads as cut after the load")
		}
	})

	t.Run("a save without the cut field", func(t *testing.T) {
		const oldSave = `{"quests":{"quests":{}},` +
			`"inventory":{"items":{},"stickers":null,"companion":"","weapons":null},` +
			`"picked":[],"opened":[{"map":"puzzle_test","object":41}]}`
		var state session.State
		if err := json.Unmarshal([]byte(oldSave), &state); err != nil {
			t.Fatalf("Unmarshal: %v", err)
		}
		r, err := session.Restore(defs, catalog, state)
		if err != nil {
			t.Fatalf("Restore: %v", err)
		}
		for _, k := range []session.ItemKey{woods, gate7, gate2} {
			if r.BrambleCut(k) {
				t.Errorf("BrambleCut(%v) from a save before cutting = true, want false", k)
			}
		}
		if got := r.Snapshot().Cut; got != nil {
			t.Errorf("Snapshot().Cut from a save before cutting = %v, want none", got)
		}
	})
}

func TestDecorate_OnlyAnUnlockedStickerGoesOnTheWallAndOnlyAChangeIsASavePoint(t *testing.T) {
	catalog, defs := stateCatalog(t)
	s := session.New(defs, catalog)
	s.UnlockSticker("frog")
	s.UnlockSticker("bird")
	slot := session.ItemKey{Map: "house", ObjectID: 7}
	// Each save point keeps the walls a save taken right then would hold.
	var saves [][]session.Decoration
	s.OnSavePoint(func() { saves = append(saves, s.Snapshot().Decor) })
	put := func(id string) func() error { return func() error { return s.Decorate(slot, id) } }
	frog := []session.Decoration{{Map: "house", ObjectID: 7, Sticker: "frog"}}
	bird := []session.Decoration{{Map: "house", ObjectID: 7, Sticker: "bird"}}

	steps := []struct {
		name      string
		do        func() error
		wantErr   error
		wantSaves [][]session.Decoration // the walls each save point saw
		wantOn    string                 // the slot's sticker afterwards; "" for empty
	}{
		{"putting up a sticker not unlocked", put("snail"), session.ErrStickerLocked, nil, ""},
		{"putting up an unlocked sticker", put("frog"), nil, [][]session.Decoration{frog}, "frog"},
		{"putting up the sticker already there", put("frog"), nil, nil, "frog"},
		{"putting up another unlocked sticker in the same slot", put("bird"), nil, [][]session.Decoration{bird}, "bird"},
		{"putting up a locked sticker over one already there", put("snail"), session.ErrStickerLocked, nil, "bird"},
		{"taking the sticker down", put(""), nil, [][]session.Decoration{nil}, ""},
		{"taking down from an empty slot", put(""), nil, nil, ""},
	}
	for _, st := range steps {
		saves = nil
		err := st.do()
		if st.wantErr == nil && err != nil {
			t.Errorf("%s: error %v, want nil", st.name, err)
		}
		if st.wantErr != nil && !errors.Is(err, st.wantErr) {
			t.Errorf("%s: error %v, want one wrapping %v", st.name, err, st.wantErr)
		}
		if !reflect.DeepEqual(saves, st.wantSaves) {
			t.Errorf("%s: save points saw walls %+v, want %+v", st.name, saves, st.wantSaves)
		}
		got, ok := s.Decoration(slot)
		if got != st.wantOn || ok != (st.wantOn != "") {
			t.Errorf("%s: Decoration = %q, %v; want %q, %v", st.name, got, ok, st.wantOn, st.wantOn != "")
		}
	}
}

func TestSnapshot_ListsWallStickersByMapThenSlotAndLeavesDecorOutForABareWall(t *testing.T) {
	catalog, defs := stateCatalog(t)
	s := session.New(defs, catalog)
	s.UnlockSticker("frog")
	s.UnlockSticker("bird")
	// The same sticker may hang in more than one slot.
	walls := []struct {
		key     session.ItemKey
		sticker string
	}{
		{session.ItemKey{Map: "village", ObjectID: 3}, "bird"},
		{session.ItemKey{Map: "house", ObjectID: 12}, "frog"},
		{session.ItemKey{Map: "house", ObjectID: 4}, "frog"},
	}
	for _, w := range walls {
		if err := s.Decorate(w.key, w.sticker); err != nil {
			t.Fatalf("Decorate(%v, %s): %v", w.key, w.sticker, err)
		}
	}

	data, err := json.Marshal(s.Snapshot())
	if err != nil {
		t.Fatalf("Marshal: %v", err)
	}
	const wantJSON = `{"quests":{"quests":{}},` +
		`"inventory":{"items":{},"stickers":["frog","bird"],"companion":"","weapons":null},` +
		`"picked":[],` +
		`"decor":[{"map":"house","object":4,"sticker":"frog"},{"map":"house","object":12,"sticker":"frog"},{"map":"village","object":3,"sticker":"bird"}]}`
	if string(data) != wantJSON {
		t.Errorf("JSON = %s\nwant   %s", data, wantJSON)
	}

	for _, w := range walls {
		if err := s.Decorate(w.key, ""); err != nil {
			t.Fatalf("Decorate(%v, \"\"): %v", w.key, err)
		}
	}
	data, err = json.Marshal(s.Snapshot())
	if err != nil {
		t.Fatalf("Marshal: %v", err)
	}
	const bareJSON = `{"quests":{"quests":{}},` +
		`"inventory":{"items":{},"stickers":["frog","bird"],"companion":"","weapons":null},` +
		`"picked":[]}`
	if string(data) != bareJSON {
		t.Errorf("JSON with every sticker taken down = %s\nwant   %s", data, bareJSON)
	}
}
