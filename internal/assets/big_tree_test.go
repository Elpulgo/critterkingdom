package assets_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// bigTreeObject returns the village map's Big Tree quest_prop from its props
// layer.
func bigTreeObject(t *testing.T, m *world.Map) world.Object {
	t.Helper()
	props := m.ObjectLayer("props")
	if props == nil {
		t.Fatal("village has no props layer")
	}
	for _, obj := range props.Objects {
		if obj.Name == "big_tree" {
			return obj
		}
	}
	t.Fatal("village props layer has no big_tree object")
	return world.Object{}
}

// questDoneFrom reads a quest_prop's questDone answer straight from s, the
// way the game's questDone helper does.
func questDoneFrom(s *session.Session) func(string) bool {
	return func(questID string) bool {
		return s.Log().Status(questID) == quest.Done
	}
}

// TestVillage_TheBigTreeShowsItsAwakeSpriteOnlyOnceTheSleepyTreeIsDoneAlsoAfterLoading
// plays The Sleepy Tree on the real village map and checks the Big Tree's
// quest_prop sprite: asleep before the quest is done, even once all four
// Glow Seeds are held, and awake only once Mayor Owl's hand-in finishes it,
// including after the game is saved and loaded back into a new session.
func TestVillage_TheBigTreeShowsItsAwakeSpriteOnlyOnceTheSleepyTreeIsDoneAlsoAfterLoading(t *testing.T) {
	m, err := assets.LoadMap("village")
	if err != nil {
		t.Fatalf("LoadMap(village): %v", err)
	}
	tree := bigTreeObject(t, m)

	p := newPlaythrough(t)
	if got := world.PropKind(m, tree, 0, questDoneFrom(p.s)); got != "big_tree_sleepy" {
		t.Fatalf("Big Tree sprite before the quest starts = %q, want big_tree_sleepy", got)
	}

	const mayor = "mayor_owl"
	p.talk(t, mayor)
	for i := 0; i < 4; i++ {
		if err := p.s.Give("glow_seed"); err != nil {
			t.Fatalf("Give(glow_seed): %v", err)
		}
	}
	if got := world.PropKind(m, tree, 0, questDoneFrom(p.s)); got != "big_tree_sleepy" {
		t.Fatalf("Big Tree sprite while holding four Glow Seeds but before handing them in = %q, want big_tree_sleepy", got)
	}

	p.talk(t, mayor)
	if got := p.s.Log().Status("sleepy_tree"); got != quest.Done {
		t.Fatalf("sleepy_tree after handing in four Glow Seeds = %v, want Done", got)
	}
	if got := world.PropKind(m, tree, 0, questDoneFrom(p.s)); got != "big_tree_awake" {
		t.Fatalf("Big Tree sprite once sleepy_tree is Done = %q, want big_tree_awake", got)
	}

	// The game is saved mid-play, as it autosaves after every action, and
	// read back into a brand new session, as it does at start.
	store := save.FileStore{Dir: t.TempDir()}
	critter := save.Critter{Name: "Pip", Species: "fox", Colour: "red"}
	where := func() (string, geom.Vec) { return "village", geom.Vec{X: 0, Y: 0} }
	if err := save.Write(store, "slot1", save.Capture(critter, p.s, where)); err != nil {
		t.Fatalf("Write slot1: %v", err)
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
	if got := world.PropKind(m, tree, 0, questDoneFrom(restored)); got != "big_tree_awake" {
		t.Fatalf("Big Tree sprite after loading = %q, want big_tree_awake", got)
	}
}
