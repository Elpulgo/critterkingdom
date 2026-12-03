package assets_test

import (
	"reflect"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
)

// The shipped quests autosaved mid-play to a save slot, as the game does,
// and loaded back into a new session, as the game does at start.

// hatObject is the meadow object of Grandma's hat; berryObjects are the
// meadow's five berries, in map order.
const hatObject = 158

var berryObjects = []int{159, 160, 161, 162, 163}

// savedPlay is a game saved mid-play and loaded back.
type savedPlay struct {
	// before is the playthrough as it was saved.
	before *playthrough
	// after is a playthrough on the session restored from the slot.
	after *playthrough
	// loaded is the save read back from the slot.
	loaded save.SaveGame
}

// saveAndLoad plays Missing Hat to its talk step, with the hat picked up,
// and Berry Pie to 2 of 5 berries, autosaving to slot1 of a FileStore at
// every save point and flushing after every action as the game does after
// every tick. It then reads the slot back and restores a new session from it.
func saveAndLoad(t *testing.T) savedPlay {
	t.Helper()
	p := newPlaythrough(t)
	store := save.FileStore{Dir: t.TempDir()}
	pip := save.Critter{Name: "Pip", Species: "fox", Colour: "red"}
	where := func() (string, geom.Vec) { return "meadow", geom.Vec{X: 312.5, Y: 148} }
	autosaver := save.NewAutosaver(store, "slot1", func() save.SaveGame {
		return save.Capture(pip, p.s, where)
	})
	p.s.OnSavePoint(autosaver.MarkDirty)
	tick := func() {
		t.Helper()
		if err := autosaver.Flush(); err != nil {
			t.Fatalf("autosave: %v", err)
		}
	}

	p.talk(t, "grandma_hedgehog")
	tick()
	p.s.EnterArea("meadow")
	tick()
	if err := p.s.Collect(session.ItemKey{Map: "meadow", ObjectID: hatObject}, "grandmas_hat"); err != nil {
		t.Fatalf("Collect hat: %v", err)
	}
	tick()
	p.talk(t, "baker_badger")
	tick()
	for _, id := range berryObjects[:2] {
		if err := p.s.Collect(session.ItemKey{Map: "meadow", ObjectID: id}, "berry"); err != nil {
			t.Fatalf("Collect berry %d: %v", id, err)
		}
		tick()
	}

	loaded, err := save.Read(store, "slot1")
	if err != nil {
		t.Fatalf("Read slot1: %v", err)
	}
	if loaded.Progress == nil {
		t.Fatalf("slot1 holds %+v, want progress", loaded)
	}
	defs, err := assets.LoadQuests()
	if err != nil {
		t.Fatalf("LoadQuests: %v", err)
	}
	catalog, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	restored, err := session.Restore(defs, catalog, loaded.Progress.Session)
	if err != nil {
		t.Fatalf("Restore: %v", err)
	}
	after := &playthrough{s: restored, dialogues: p.dialogues, meadow: p.meadow}
	restored.OnChange(func(c quest.Change) {
		if c.Kind == quest.Completed {
			after.completed = append(after.completed, c)
		}
	})
	return savedPlay{before: p, after: after, loaded: loaded}
}

func TestSaveLoad_AGameInProgressLoadsBackToTheSameQuestsInventoryAndPickedItems(t *testing.T) {
	sp := saveAndLoad(t)
	before, after := sp.before.s, sp.after.s

	wantProgress := struct {
		critter save.Critter
		mapName string
		x, y    float64
	}{save.Critter{Name: "Pip", Species: "fox", Colour: "red"}, "meadow", 312.5, 148}
	if sp.loaded.Critter != wantProgress.critter || sp.loaded.Progress.Map != wantProgress.mapName ||
		sp.loaded.Progress.X != wantProgress.x || sp.loaded.Progress.Y != wantProgress.y {
		t.Errorf("slot1 holds critter %+v on %q at (%v, %v), want %+v", sp.loaded.Critter,
			sp.loaded.Progress.Map, sp.loaded.Progress.X, sp.loaded.Progress.Y, wantProgress)
	}

	wantQuests := quest.State{Quests: map[string]quest.QuestState{
		"missing_hat": {Status: "active", Step: 2},
		"berry_pie":   {Status: "active", Step: 0, Count: 2},
	}}
	if got := after.Log().Snapshot(); !reflect.DeepEqual(got, wantQuests) {
		t.Errorf("loaded quests = %+v, want %+v", got, wantQuests)
	}
	if got, saved := after.Log().Snapshot(), before.Log().Snapshot(); !reflect.DeepEqual(got, saved) {
		t.Errorf("loaded quests = %+v, saved game's = %+v", got, saved)
	}

	if got, saved := after.Inventory().Snapshot(), before.Inventory().Snapshot(); !reflect.DeepEqual(got, saved) {
		t.Errorf("loaded inventory = %+v, saved game's = %+v", got, saved)
	}
	if hats, berries := after.Inventory().Count("grandmas_hat"), after.Inventory().Count("berry"); hats != 1 || berries != 2 {
		t.Errorf("loaded inventory holds %d hats and %d berries, want 1 and 2", hats, berries)
	}

	wantPicked := []session.ItemKey{{Map: "meadow", ObjectID: 158}, {Map: "meadow", ObjectID: 159}, {Map: "meadow", ObjectID: 160}}
	if got := after.Picked(); !reflect.DeepEqual(got, wantPicked) {
		t.Errorf("loaded picked items = %+v, want %+v", got, wantPicked)
	}
	if got, saved := after.Picked(), before.Picked(); !reflect.DeepEqual(got, saved) {
		t.Errorf("loaded picked items = %+v, saved game's = %+v", got, saved)
	}
}

func TestSaveLoad_AfterLoadingOnlyTheItemsNotYetPickedLieOnTheMeadow(t *testing.T) {
	sp := saveAndLoad(t)

	// The planks (objects 175 to 177) belong to Fix the Bridge, which the
	// saved game never started, so none of them lies there.
	wantShown := map[int]bool{158: false, 159: false, 160: false, 161: true, 162: true, 163: true, 175: false, 176: false, 177: false}
	for _, it := range sp.after.meadow.Items() {
		want, ok := wantShown[it.ObjectID]
		if !ok {
			t.Fatalf("meadow item object %d (%s) is not one of the hat, berries and planks", it.ObjectID, it.ItemID)
		}
		if got := sp.after.s.ItemShown(session.ItemKey{Map: "meadow", ObjectID: it.ObjectID}, it.Quest); got != want {
			t.Errorf("after loading, meadow object %d (%s) shown = %v, want %v", it.ObjectID, it.ItemID, got, want)
		}
	}
}

func TestSaveLoad_BothShippedQuestsPlayOnToDoneAfterLoading(t *testing.T) {
	p := saveAndLoad(t).after

	for _, id := range berryObjects[2:] {
		if err := p.s.Collect(session.ItemKey{Map: "meadow", ObjectID: id}, "berry"); err != nil {
			t.Fatalf("Collect berry %d after loading: %v", id, err)
		}
	}
	wantOpening(t, "baker_badger", p.talk(t, "baker_badger"), "baker.pie.found.1")
	wantOpening(t, "grandma_hedgehog", p.talk(t, "grandma_hedgehog"), "grandma.hat.found.1")

	for _, id := range []string{"missing_hat", "berry_pie"} {
		if got := p.s.Log().Status(id); got != quest.Done {
			t.Errorf("%s after loading and handing in = %v, want Done", id, got)
		}
	}
	want := []quest.Change{
		{Quest: "berry_pie", Kind: quest.Completed, Step: 1, Count: 1, Of: 1, Reward: quest.Reward{Sticker: "pie_helper", Item: "cookie"}},
		{Quest: "missing_hat", Kind: quest.Completed, Step: 2, Count: 1, Of: 1, Reward: quest.Reward{Sticker: "hat_hero", Item: "cookie"}},
	}
	if !reflect.DeepEqual(p.completed, want) {
		t.Errorf("Completed changes after loading = %+v, want %+v", p.completed, want)
	}
}

func TestSaveLoad_TheWornHatComesBackAndASaveFromBeforeHatsLoadsBareHeaded(t *testing.T) {
	tests := []struct {
		name    string
		wear    string // hat worn before saving; "" wears none
		wantKey bool   // whether the encoded save holds a "hat" key
	}{
		{name: "a worn Glow Hat is worn again after loading", wear: "glow_hat", wantKey: true},
		{name: "a save with no hat key loads with no hat worn", wear: "", wantKey: false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			p := newPlaythrough(t)
			if err := p.s.Give("glow_hat"); err != nil {
				t.Fatalf("Give(glow_hat): %v", err)
			}
			if tc.wear != "" {
				if err := p.s.WearHat(tc.wear); err != nil {
					t.Fatalf("WearHat(%s): %v", tc.wear, err)
				}
			}
			pip := save.Critter{Name: "Pip", Species: "fox", Colour: "red"}
			where := func() (string, geom.Vec) { return "village", geom.Vec{X: 40, Y: 60} }
			data, err := save.Encode(save.Capture(pip, p.s, where))
			if err != nil {
				t.Fatalf("Encode: %v", err)
			}
			if got := strings.Contains(string(data), `"hat"`); got != tc.wantKey {
				t.Fatalf("encoded save holds a \"hat\" key = %v, want %v:\n%s", got, tc.wantKey, data)
			}

			loaded, err := save.Decode(data)
			if err != nil {
				t.Fatalf("Decode: %v", err)
			}
			defs, err := assets.LoadQuests()
			if err != nil {
				t.Fatalf("LoadQuests: %v", err)
			}
			catalog, err := assets.LoadItems()
			if err != nil {
				t.Fatalf("LoadItems: %v", err)
			}
			restored, err := session.Restore(defs, catalog, loaded.Progress.Session)
			if err != nil {
				t.Fatalf("Restore: %v", err)
			}
			if got := restored.Hat(); got != tc.wear {
				t.Errorf("Hat() after loading = %q, want %q", got, tc.wear)
			}
		})
	}
}

func TestSaveLoad_WallStickersComeBackInTheirSlotsAndASaveFromBeforeDecoratingLoadsABareWall(t *testing.T) {
	left := session.ItemKey{Map: "house", ObjectID: 4}
	right := session.ItemKey{Map: "house", ObjectID: 7}
	tests := []struct {
		name    string
		decor   map[session.ItemKey]string // stickers put up before saving
		wantKey bool                       // whether the encoded save holds a "decor" key
	}{
		{name: "two decorated slots hold the same stickers after loading", decor: map[session.ItemKey]string{left: "frog", right: "tree_waker"}, wantKey: true},
		{name: "a save with no decor key loads with every slot empty", decor: nil, wantKey: false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			p := newPlaythrough(t)
			p.s.UnlockSticker("frog")
			p.s.UnlockSticker("tree_waker")
			for key, sticker := range tc.decor {
				if err := p.s.Decorate(key, sticker); err != nil {
					t.Fatalf("Decorate(%v, %s): %v", key, sticker, err)
				}
			}
			pip := save.Critter{Name: "Pip", Species: "fox", Colour: "red"}
			where := func() (string, geom.Vec) { return "house", geom.Vec{X: 40, Y: 60} }
			data, err := save.Encode(save.Capture(pip, p.s, where))
			if err != nil {
				t.Fatalf("Encode: %v", err)
			}
			if got := strings.Contains(string(data), `"decor"`); got != tc.wantKey {
				t.Fatalf("encoded save holds a \"decor\" key = %v, want %v:\n%s", got, tc.wantKey, data)
			}

			loaded, err := save.Decode(data)
			if err != nil {
				t.Fatalf("Decode: %v", err)
			}
			defs, err := assets.LoadQuests()
			if err != nil {
				t.Fatalf("LoadQuests: %v", err)
			}
			catalog, err := assets.LoadItems()
			if err != nil {
				t.Fatalf("LoadItems: %v", err)
			}
			restored, err := session.Restore(defs, catalog, loaded.Progress.Session)
			if err != nil {
				t.Fatalf("Restore: %v", err)
			}
			for _, key := range []session.ItemKey{left, right} {
				want := tc.decor[key]
				if got, ok := restored.Decoration(key); got != want || ok != (want != "") {
					t.Errorf("Decoration(%v) after loading = %q, %v; want %q, %v", key, got, ok, want, want != "")
				}
			}
		})
	}
}
