package session_test

import (
	"errors"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/session"
)

const catalogJSON = `[
	{"id": "berry", "name": {"en": "Berry", "sv": "Bär"}, "icon": "berry"},
	{"id": "cookie", "name": {"en": "Cookie", "sv": "Kaka"}, "icon": "cookie"},
	{"id": "grandmas_hat", "name": {"en": "Grandma's Hat", "sv": "Mormors hatt"}, "icon": "hat", "key": true},
	{"id": "key", "name": {"en": "Key", "sv": "Nyckel"}, "icon": "key", "key": true},
	{"id": "plank", "name": {"en": "Plank", "sv": "Planka"}, "icon": "plank", "key": true},
	{"id": "glow_seed", "name": {"en": "Glow Seed", "sv": "Lysfrö"}, "icon": "glow_seed", "key": true}
]`

const berryPieJSON = `{
	"id": "berry_pie",
	"giver": "baker_badger",
	"title": {"en": "Berry Pie", "sv": "Bärpaj"},
	"steps": [
		{"type": "collect", "item": "berry", "count": 5, "icon": "berry"},
		{"type": "talk", "npc": "baker_badger", "icon": "speech"}
	],
	"reward": {"sticker": "pie_helper", "item": "cookie"}
}`

const missingHatJSON = `{
	"id": "missing_hat",
	"giver": "grandma_hedgehog",
	"title": {"en": "The Missing Hat", "sv": "Den försvunna hatten"},
	"steps": [
		{"type": "goto", "target": "meadow", "icon": "footsteps"},
		{"type": "collect", "item": "grandmas_hat", "count": 1, "icon": "hat"},
		{"type": "talk", "npc": "grandma_hedgehog", "icon": "speech"}
	],
	"reward": {"sticker": "hat_hero", "item": "cookie"}
}`

const gardenGateJSON = `{
	"id": "garden_gate",
	"giver": "gardener_mole",
	"title": {"en": "The Garden Gate", "sv": "Trädgårdsgrinden"},
	"steps": [
		{"type": "puzzle", "room": "flower_room", "icon": "flower"},
		{"type": "talk", "npc": "gardener_mole", "icon": "speech"}
	],
	"reward": {"sticker": "gate_opener"}
}`

const fixBridgeJSON = `{
	"id": "fix_bridge",
	"giver": "beaver_woodcutter",
	"title": {"en": "Fix the Bridge", "sv": "Laga bron"},
	"steps": [
		{"type": "collect", "item": "plank", "count": 3, "icon": "plank"},
		{"type": "deliver", "item": "plank", "count": 3, "npc": "beaver_woodcutter", "icon": "plank"}
	]
}`

const sleepyTreeJSON = `{
	"id": "sleepy_tree",
	"giver": "mayor_owl",
	"main": true,
	"title": {"en": "The Sleepy Tree", "sv": "Det sömniga trädet"},
	"steps": [
		{"type": "collect", "item": "glow_seed", "count": 4, "icon": "glow_seed"},
		{"type": "talk", "npc": "mayor_owl", "icon": "speech"}
	]
}`

// newSession returns a session over the given quest files and catalogJSON.
func newSession(t *testing.T, questFiles ...string) *session.Session {
	t.Helper()
	catalog, err := inventory.ParseCatalog([]byte(catalogJSON))
	if err != nil {
		t.Fatalf("ParseCatalog: %v", err)
	}
	var defs []quest.Definition
	for _, f := range questFiles {
		d, err := quest.Parse([]byte(f))
		if err != nil {
			t.Fatalf("quest.Parse: %v", err)
		}
		defs = append(defs, d)
	}
	return session.New(defs, catalog)
}

func TestSession_EachBerryObjectCountsOnceTowardsTheCollectStep(t *testing.T) {
	s := newSession(t, berryPieJSON)
	if err := s.Log().Start("berry_pie"); err != nil {
		t.Fatalf("Start: %v", err)
	}
	var changes []quest.Change
	s.OnChange(func(c quest.Change) { changes = append(changes, c) })

	// Picked out of map and id order, so Picked has to sort them.
	keys := []session.ItemKey{{"meadow", 12}, {"meadow", 3}, {"forest", 7}, {"meadow", 5}, {"forest", 2}}
	wants := []quest.Change{
		{Quest: "berry_pie", Kind: quest.Progressed, Step: 0, Count: 1, Of: 5},
		{Quest: "berry_pie", Kind: quest.Progressed, Step: 0, Count: 2, Of: 5},
		{Quest: "berry_pie", Kind: quest.Progressed, Step: 0, Count: 3, Of: 5},
		{Quest: "berry_pie", Kind: quest.Progressed, Step: 0, Count: 4, Of: 5},
		// The fifth berry finishes the step: the quest moves to talking to
		// the baker.
		{Quest: "berry_pie", Kind: quest.StepAdvanced, Step: 1, Count: 0, Of: 1},
	}
	for i, k := range keys {
		changes = nil
		if err := s.Collect(k, "berry"); err != nil {
			t.Fatalf("Collect(%v): %v", k, err)
		}
		if want := []quest.Change{wants[i]}; !reflect.DeepEqual(changes, want) {
			t.Fatalf("Collect berry %d (%v): changes = %+v, want %+v", i+1, k, changes, want)
		}
	}
	if got := s.Inventory().Count("berry"); got != 5 {
		t.Errorf("berries held = %d, want 5", got)
	}
	wantPicked := []session.ItemKey{{"forest", 2}, {"forest", 7}, {"meadow", 3}, {"meadow", 5}, {"meadow", 12}}
	if got := s.Picked(); !slices.Equal(got, wantPicked) {
		t.Errorf("Picked() = %v, want %v", got, wantPicked)
	}
}

func TestSession_CollectingTheSameObjectTwiceOrAnUnknownItem_ChangesNothing(t *testing.T) {
	s := newSession(t, berryPieJSON)
	if err := s.Log().Start("berry_pie"); err != nil {
		t.Fatalf("Start: %v", err)
	}
	var changes []quest.Change
	s.OnChange(func(c quest.Change) { changes = append(changes, c) })
	berry := session.ItemKey{Map: "meadow", ObjectID: 3}
	if err := s.Collect(berry, "berry"); err != nil {
		t.Fatalf("first Collect: %v", err)
	}
	changes = nil

	if err := s.Collect(berry, "berry"); !errors.Is(err, session.ErrAlreadyPicked) {
		t.Errorf("second Collect of the same object = %v, want ErrAlreadyPicked", err)
	}
	unknown := session.ItemKey{Map: "meadow", ObjectID: 4}
	if err := s.Collect(unknown, "acorn"); !errors.Is(err, inventory.ErrUnknownItem) {
		t.Errorf("Collect of an item not in the catalog = %v, want ErrUnknownItem", err)
	}

	if len(changes) != 0 {
		t.Errorf("changes = %+v, want none", changes)
	}
	if got := s.Inventory().Count("berry"); got != 1 {
		t.Errorf("berries held = %d, want 1", got)
	}
	if step, count, of, _ := s.Log().Progress("berry_pie"); step != 0 || count != 1 || of != 5 {
		t.Errorf("Progress = step %d, %d/%d; want step 0, 1/5", step, count, of)
	}
	if got, want := s.Picked(), []session.ItemKey{berry}; !slices.Equal(got, want) {
		t.Errorf("Picked() = %v, want %v (the unknown item is not picked)", got, want)
	}
}

func TestSession_QuestItemIsShownOnlyWhileItsQuestIsActiveAndUntilPicked(t *testing.T) {
	s := newSession(t, missingHatJSON)
	hat := session.ItemKey{Map: "meadow", ObjectID: 9}
	// A second object bound to the same quest that is never picked: only the
	// quest being done can hide it.
	spare := session.ItemKey{Map: "meadow", ObjectID: 10}
	free := session.ItemKey{Map: "meadow", ObjectID: 11}

	type shown struct{ hat, spare, free bool }
	check := func(when string, want shown) {
		t.Helper()
		got := shown{
			s.ItemShown(hat, "missing_hat"),
			s.ItemShown(spare, "missing_hat"),
			s.ItemShown(free, ""),
		}
		if got != want {
			t.Errorf("%s: shown (hat, spare, free) = %+v, want %+v", when, got, want)
		}
	}

	check("before the quest starts", shown{false, false, true})
	if err := s.Log().Start("missing_hat"); err != nil {
		t.Fatalf("Start: %v", err)
	}
	check("quest active", shown{true, true, true})

	s.EnterArea("meadow")
	if err := s.Collect(hat, "grandmas_hat"); err != nil {
		t.Fatalf("Collect hat: %v", err)
	}
	check("hat picked", shown{false, true, true})

	s.TalkTo("grandma_hedgehog")
	if got := s.Log().Status("missing_hat"); got != quest.Done {
		t.Fatalf("Status after meadow, hat, grandma = %v, want Done", got)
	}
	check("quest done", shown{false, false, true})
}

func TestSession_DroppedBerryCountsTowardTheCollectStepAndIsCarried(t *testing.T) {
	s := newSession(t, berryPieJSON)
	if err := s.Log().Start("berry_pie"); err != nil {
		t.Fatalf("Start: %v", err)
	}
	var changes []quest.Change
	s.OnChange(func(c quest.Change) { changes = append(changes, c) })

	if err := s.CollectDrop("berry"); err != nil {
		t.Fatalf("CollectDrop(berry): %v", err)
	}

	want := []quest.Change{{Quest: "berry_pie", Kind: quest.Progressed, Step: 0, Count: 1, Of: 5}}
	if !reflect.DeepEqual(changes, want) {
		t.Errorf("changes = %+v, want %+v", changes, want)
	}
	if step, count, of, _ := s.Log().Progress("berry_pie"); step != 0 || count != 1 || of != 5 {
		t.Errorf("Progress = step %d, %d/%d; want step 0, 1/5", step, count, of)
	}
	if got := s.Inventory().Count("berry"); got != 1 {
		t.Errorf("berries held = %d, want 1", got)
	}
	snap := s.Snapshot()
	if got := snap.Inventory.Items["berry"]; got != 1 {
		t.Errorf("snapshot berries = %d, want 1", got)
	}
	if got := snap.Quests.Quests["berry_pie"].Count; got != 1 {
		t.Errorf("snapshot berry_pie count = %d, want 1", got)
	}
	// A drop is not a map object: nothing is remembered as picked.
	if len(snap.Picked) != 0 {
		t.Errorf("snapshot picked = %v, want none", snap.Picked)
	}
}

func TestSession_UnknownDropIsRefusedAndChangesNothing(t *testing.T) {
	s := newSession(t, berryPieJSON)
	if err := s.Log().Start("berry_pie"); err != nil {
		t.Fatalf("Start: %v", err)
	}
	var changes []quest.Change
	s.OnChange(func(c quest.Change) { changes = append(changes, c) })
	before := s.Snapshot()

	if err := s.CollectDrop("acorn"); !errors.Is(err, inventory.ErrUnknownItem) {
		t.Errorf("CollectDrop(acorn) = %v, want ErrUnknownItem", err)
	}

	if len(changes) != 0 {
		t.Errorf("changes = %+v, want none", changes)
	}
	if after := s.Snapshot(); !reflect.DeepEqual(after, before) {
		t.Errorf("snapshot after refused drop = %+v, want unchanged %+v", after, before)
	}
}

const frogFriendJSON = `{
	"id": "frog_friend",
	"giver": "grandma_hedgehog",
	"title": {"en": "A Frog Friend", "sv": "En grodvän"},
	"steps": [
		{"type": "befriend", "critter": "frog", "icon": "heart"},
		{"type": "talk", "npc": "grandma_hedgehog", "icon": "speech"}
	]
}`

func TestSession_BefriendingUnlocksTheSpeciesStickerOnceAndReportsWhetherItWasNew(t *testing.T) {
	s := newSession(t)
	var events []quest.Event
	s.Bus().Subscribe(func(e quest.Event) { events = append(events, e) })
	befriended := quest.Event{Kind: quest.Befriended, ID: "frog"}

	if !s.Befriend("frog", nil, "") {
		t.Errorf("first Befriend(frog) = false, want true (a new sticker)")
	}
	if !s.Inventory().HasSticker("frog") {
		t.Errorf("HasSticker(frog) after befriending = false, want true")
	}
	if want := []quest.Event{befriended}; !reflect.DeepEqual(events, want) {
		t.Errorf("events after first Befriend = %+v, want %+v", events, want)
	}

	if s.Befriend("frog", nil, "") {
		t.Errorf("second Befriend(frog) = true, want false (sticker already unlocked)")
	}
	if got, want := s.Inventory().Stickers(), []string{"frog"}; !slices.Equal(got, want) {
		t.Errorf("Stickers() after befriending twice = %v, want %v", got, want)
	}
	if want := []quest.Event{befriended, befriended}; !reflect.DeepEqual(events, want) {
		t.Errorf("events after second Befriend = %+v, want %+v (published again)", events, want)
	}
}

func TestSession_BefriendingMovesTheQuestsBefriendStepOnEvenForAnAlreadyBefriendedSpecies(t *testing.T) {
	s := newSession(t, frogFriendJSON)
	var changes []quest.Change
	s.OnChange(func(c quest.Change) { changes = append(changes, c) })

	// Befriended before the quest starts: the step that comes later must
	// still be able to move on when the frog is befriended again.
	s.Befriend("frog", nil, "")
	if err := s.Log().Start("frog_friend"); err != nil {
		t.Fatalf("Start: %v", err)
	}
	changes = nil

	s.Befriend("frog", nil, "")

	want := []quest.Change{{Quest: "frog_friend", Kind: quest.StepAdvanced, Step: 1, Count: 0, Of: 1}}
	if !reflect.DeepEqual(changes, want) {
		t.Errorf("changes after befriending the frog with the quest active = %+v, want %+v", changes, want)
	}
}

func TestSession_AKeyDoorOpensOnlyBySpendingAKeyAndStaysOpen(t *testing.T) {
	s := newSession(t)
	gate := session.ItemKey{Map: "puzzle_test", ObjectID: 40}
	shed := session.ItemKey{Map: "puzzle_test", ObjectID: 41}

	if s.UnlockDoor(gate) {
		t.Fatal("UnlockDoor without a key = true, want false")
	}
	if s.DoorOpened(gate) {
		t.Fatal("DoorOpened after a failed unlock = true, want false")
	}

	if err := s.Inventory().Add(session.KeyItem, 1); err != nil {
		t.Fatalf("Add key: %v", err)
	}
	if !s.UnlockDoor(gate) {
		t.Fatal("UnlockDoor with one key = false, want true")
	}
	if !s.DoorOpened(gate) {
		t.Error("DoorOpened after unlocking = false, want true")
	}
	if got := s.Inventory().Count(session.KeyItem); got != 0 {
		t.Errorf("keys held after unlocking = %d, want 0", got)
	}
	if s.UnlockDoor(shed) || s.DoorOpened(shed) {
		t.Error("a second door opened with the key already spent")
	}

	if err := s.Inventory().Add(session.KeyItem, 1); err != nil {
		t.Fatalf("Add key: %v", err)
	}
	if !s.UnlockDoor(gate) {
		t.Error("UnlockDoor on the open door = false, want true")
	}
	if got := s.Inventory().Count(session.KeyItem); got != 1 {
		t.Errorf("keys held after unlocking the open door again = %d, want 1 (nothing spent)", got)
	}
}

func TestSession_SpendingAnItemNotHeldChangesNothing(t *testing.T) {
	s := newSession(t)
	if err := s.Inventory().Add("cookie", 2); err != nil {
		t.Fatalf("Add cookie: %v", err)
	}
	before := s.Snapshot()
	saves := 0
	s.OnSavePoint(func() { saves++ })

	for _, id := range []string{"berry", "pinecone"} {
		if s.Spend(id) {
			t.Errorf("Spend(%q) holding none = true, want false", id)
		}
	}
	if got := s.Snapshot(); !reflect.DeepEqual(got, before) {
		t.Errorf("state after spending items not held = %+v, want unchanged %+v", got, before)
	}
	if saves != 0 {
		t.Errorf("%d save points after spending nothing, want 0", saves)
	}
}

func TestSession_SolvingAPuzzleAdvancesItsQuestStepOnceAndIsRemembered(t *testing.T) {
	s := newSession(t, gardenGateJSON)
	if err := s.Log().Start("garden_gate"); err != nil {
		t.Fatalf("Start: %v", err)
	}
	var changes []quest.Change
	s.OnChange(func(c quest.Change) { changes = append(changes, c) })
	var solvedEvents int
	s.Bus().Subscribe(func(e quest.Event) {
		if e.Kind == quest.PuzzleSolved {
			solvedEvents++
		}
	})
	room := session.PuzzleKey{Map: "puzzle_test", ID: "flower_room"}

	s.SolvePuzzle(room)
	want := []quest.Change{{Quest: "garden_gate", Kind: quest.StepAdvanced, Step: 1, Count: 0, Of: 1}}
	if !reflect.DeepEqual(changes, want) {
		t.Fatalf("first SolvePuzzle: changes = %+v, want %+v", changes, want)
	}
	if !s.PuzzleSolved(room) {
		t.Error("PuzzleSolved after solving = false, want true")
	}
	if s.PuzzleSolved(session.PuzzleKey{Map: "meadow", ID: "flower_room"}) {
		t.Error("the same puzzle id on another map counts as solved")
	}

	changes = nil
	s.SolvePuzzle(room)
	if len(changes) != 0 || solvedEvents != 1 {
		t.Errorf("second SolvePuzzle: changes = %+v and %d PuzzleSolved events; want none and 1", changes, solvedEvents)
	}
	if step, _, _, _ := s.Log().Progress("garden_gate"); step != 1 {
		t.Errorf("quest step after solving twice = %d, want 1", step)
	}
}

const slimeHuntJSON = `{
	"id": "slime_hunt",
	"giver": "baker_badger",
	"title": {"en": "Slime Hunt", "sv": "Slemjakt"},
	"steps": [
		{"type": "defeat", "enemy": "sulky_slime", "count": 3, "icon": "stick"},
		{"type": "talk", "npc": "baker_badger", "icon": "speech"}
	],
	"reward": {"sticker": "slime_calmer", "item": "cookie"}
}`

func TestSession_OnlyDefeatsOfTheNamedEnemyWhileTheQuestIsActiveCountTowardsTheDefeatStep(t *testing.T) {
	s := newSession(t, slimeHuntJSON)
	var changes []quest.Change
	s.OnChange(func(c quest.Change) { changes = append(changes, c) })
	saves := 0
	s.OnSavePoint(func() { saves++ })
	// defeat plays one DefeatEnemy and checks the changes and save points
	// it caused.
	defeat := func(what, enemy string, want []quest.Change) {
		t.Helper()
		changes, saves = nil, 0
		s.DefeatEnemy(enemy)
		if !reflect.DeepEqual(changes, want) {
			t.Fatalf("%s: changes = %+v, want %+v", what, changes, want)
		}
		if saves != len(want) {
			t.Fatalf("%s: %d save points, want %d", what, saves, len(want))
		}
	}

	defeat("a slime calmed before the quest starts", "sulky_slime", nil)
	if err := s.Log().Start("slime_hunt"); err != nil {
		t.Fatalf("Start: %v", err)
	}
	defeat("a mushroom calmed", "grumpy_mushroom", nil)
	defeat("first slime", "sulky_slime", []quest.Change{{Quest: "slime_hunt", Kind: quest.Progressed, Step: 0, Count: 1, Of: 3}})
	defeat("second slime", "sulky_slime", []quest.Change{{Quest: "slime_hunt", Kind: quest.Progressed, Step: 0, Count: 2, Of: 3}})
	// The third slime finishes the step: the quest moves to talking to the
	// baker.
	defeat("third slime", "sulky_slime", []quest.Change{{Quest: "slime_hunt", Kind: quest.StepAdvanced, Step: 1, Count: 0, Of: 1}})

	s.TalkTo("baker_badger")
	defeat("a slime calmed after the quest is done", "sulky_slime", nil)
	if got := s.Log().Status("slime_hunt"); got != quest.Done {
		t.Errorf("Status = %v, want Done", got)
	}
	if got := s.Inventory().Count("cookie"); got != 1 {
		t.Errorf("cookies held = %d, want 1", got)
	}
	if got, want := s.Inventory().Stickers(), []string{"slime_calmer"}; !slices.Equal(got, want) {
		t.Errorf("Stickers() = %v, want %v", got, want)
	}
}

const cellarSweepJSON = `{
	"id": "cellar_sweep",
	"giver": "baker_badger",
	"title": {"en": "Cellar Sweep", "sv": "Källarstädning"},
	"steps": [
		{"type": "clear", "room": "cellar", "icon": "stick"},
		{"type": "talk", "npc": "baker_badger", "icon": "speech"}
	]
}`

func TestSession_ClearingTheNamedRoomAdvancesTheClearStep_AnotherRoomDoesNot(t *testing.T) {
	s := newSession(t, cellarSweepJSON)
	if err := s.Log().Start("cellar_sweep"); err != nil {
		t.Fatalf("Start: %v", err)
	}
	var changes []quest.Change
	s.OnChange(func(c quest.Change) { changes = append(changes, c) })
	saves := 0
	s.OnSavePoint(func() { saves++ })

	s.ClearRoom("attic")
	if len(changes) != 0 || saves != 0 {
		t.Fatalf("ClearRoom(attic): changes = %+v and %d save points, want none", changes, saves)
	}

	s.ClearRoom("cellar")
	want := []quest.Change{{Quest: "cellar_sweep", Kind: quest.StepAdvanced, Step: 1, Count: 0, Of: 1}}
	if !reflect.DeepEqual(changes, want) {
		t.Errorf("ClearRoom(cellar): changes = %+v, want %+v", changes, want)
	}
	if saves != 1 {
		t.Errorf("ClearRoom(cellar): %d save points, want 1", saves)
	}
}

// finishBerryPie starts berry_pie and plays its steps: five berries picked
// and a talk with the baker.
func finishBerryPie(t *testing.T, s *session.Session) {
	t.Helper()
	if err := s.Log().Start("berry_pie"); err != nil {
		t.Fatalf("Start: %v", err)
	}
	for id := 1; id <= 5; id++ {
		if err := s.Collect(session.ItemKey{Map: "meadow", ObjectID: id}, "berry"); err != nil {
			t.Fatalf("Collect berry %d: %v", id, err)
		}
	}
	s.TalkTo("baker_badger")
}

func TestSession_FinishingAQuestGivesItsRewardOnce_BeforeListenersHearOfIt(t *testing.T) {
	s := newSession(t, berryPieJSON)
	type seen struct {
		cookies int
		sticker bool
	}
	var atCompletion []seen
	s.OnChange(func(c quest.Change) {
		if c.Kind == quest.Completed {
			atCompletion = append(atCompletion, seen{s.Inventory().Count("cookie"), s.Inventory().HasSticker("pie_helper")})
		}
	})

	finishBerryPie(t, s)
	// Talking to the baker again after the quest is done gives nothing more.
	s.TalkTo("baker_badger")

	if want := []seen{{cookies: 1, sticker: true}}; !slices.Equal(atCompletion, want) {
		t.Errorf("inventory seen by the listener on Completed = %+v, want %+v", atCompletion, want)
	}
	if got := s.Inventory().Count("cookie"); got != 1 {
		t.Errorf("cookies held = %d, want 1", got)
	}
	if got, want := s.Inventory().Stickers(), []string{"pie_helper"}; !slices.Equal(got, want) {
		t.Errorf("Stickers() = %v, want %v", got, want)
	}
}

func TestSession_ARewardItemNotInTheCatalog_StillUnlocksTheStickerAndCompletes(t *testing.T) {
	// berry_pie with a reward item the catalog does not know.
	acornPieJSON := strings.Replace(berryPieJSON, `"item": "cookie"`, `"item": "acorn"`, 1)
	s := newSession(t, acornPieJSON)
	var completed []string
	s.OnChange(func(c quest.Change) {
		if c.Kind == quest.Completed {
			completed = append(completed, c.Quest)
		}
	})

	finishBerryPie(t, s)

	if want := []string{"berry_pie"}; !slices.Equal(completed, want) {
		t.Errorf("Completed changes heard = %v, want %v", completed, want)
	}
	if got := s.Log().Status("berry_pie"); got != quest.Done {
		t.Errorf("Status = %v, want Done", got)
	}
	if !s.Inventory().HasSticker("pie_helper") {
		t.Errorf("sticker pie_helper not unlocked")
	}
	if got := s.Inventory().Count("acorn"); got != 0 {
		t.Errorf("acorns held = %d, want 0", got)
	}
}

// shippedSpecies are the critter species ids of critters.json, the ones the
// game registers with SetSpecies.
var shippedSpecies = []string{"firefly", "frog", "snail", "bird", "squirrel"}

func TestSession_OnlyABefriendedCritterSpeciesCanBecomeTheCompanion(t *testing.T) {
	tests := []struct {
		name     string
		species  []string // registered with SetSpecies; nil leaves it uncalled
		stickers []string // unlocked before choosing
		before   string   // companion chosen before the tested choice
		choose   string
		wantErr  error
		want     string // companion after the tested choice
	}{
		{
			name:     "a befriended species becomes the companion",
			species:  shippedSpecies,
			stickers: []string{"frog", "snail"},
			before:   "frog",
			choose:   "snail",
			want:     "snail",
		},
		{
			name:     "a species not befriended yet is refused",
			species:  shippedSpecies,
			stickers: []string{"frog"},
			before:   "frog",
			choose:   "snail",
			wantErr:  session.ErrNotBefriended,
			want:     "frog",
		},
		{
			name:     "the befriended boss is no critter species and is refused",
			species:  shippedSpecies,
			stickers: []string{"frog", "grumbling_grub"},
			before:   "frog",
			choose:   "grumbling_grub",
			wantErr:  session.ErrUnknownSpecies,
			want:     "frog",
		},
		{
			name:     "a session told no species refuses even a befriended critter",
			stickers: []string{"frog"},
			choose:   "frog",
			wantErr:  session.ErrUnknownSpecies,
			want:     "",
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := newSession(t)
			if tc.species != nil {
				s.SetSpecies(tc.species)
			}
			for _, id := range tc.stickers {
				s.UnlockSticker(id)
			}
			if tc.before != "" {
				if err := s.SetCompanion(tc.before); err != nil {
					t.Fatalf("SetCompanion(%q) before the test: %v", tc.before, err)
				}
			}

			err := s.SetCompanion(tc.choose)
			if tc.wantErr == nil && err != nil {
				t.Errorf("SetCompanion(%q) = %v, want nil", tc.choose, err)
			}
			if tc.wantErr != nil && !errors.Is(err, tc.wantErr) {
				t.Errorf("SetCompanion(%q) = %v, want an error wrapping %v", tc.choose, err, tc.wantErr)
			}
			if got, ok := s.Companion(); got != tc.want || ok != (tc.want != "") {
				t.Errorf("Companion() = %q, %v; want %q, %v", got, ok, tc.want, tc.want != "")
			}
		})
	}
}

func TestSession_TheChosenCompanionSurvivesSnapshotAndRestore(t *testing.T) {
	catalog, defs := stateCatalog(t)
	s := session.New(defs, catalog)
	s.SetSpecies(shippedSpecies)
	s.Befriend("frog", nil, "")
	if err := s.SetCompanion("frog"); err != nil {
		t.Fatalf("SetCompanion(frog): %v", err)
	}

	state := s.Snapshot()
	if state.Inventory.Companion != "frog" {
		t.Fatalf("Snapshot().Inventory.Companion = %q, want \"frog\"", state.Inventory.Companion)
	}
	r, err := session.Restore(defs, catalog, state)
	if err != nil {
		t.Fatalf("Restore: %v", err)
	}
	if got, ok := r.Companion(); got != "frog" || !ok {
		t.Errorf("restored Companion() = %q, %v; want \"frog\", true", got, ok)
	}
}

// swingDamage is the damage the swing does with the newest weapon s owns.
func swingDamage(s *session.Session) int {
	weapon, _ := s.Inventory().Weapon()
	return combat.WeaponDamage(weapon)
}

func TestSession_TheNewestWeaponIsAlwaysTheOneUsed(t *testing.T) {
	s := newSession(t)
	if got := swingDamage(s); got != 1 {
		t.Fatalf("swing damage with no weapon = %d; want 1", got)
	}

	s.GrantWeapon("stick")
	if got := swingDamage(s); got != 1 {
		t.Errorf("swing damage with the stick = %d; want 1", got)
	}

	s.GrantWeapon("sturdy_stick")
	if got := swingDamage(s); got != 2 {
		t.Errorf("swing damage after the Sturdy Stick = %d; want 2", got)
	}

	s.GrantWeapon("stick")
	if got := swingDamage(s); got != 2 {
		t.Errorf("swing damage after granting the stick again = %d; want 2, the Sturdy Stick still in use", got)
	}
	if got, want := s.Inventory().Weapons(), []string{"stick", "sturdy_stick"}; !slices.Equal(got, want) {
		t.Errorf("Weapons() = %v; want %v", got, want)
	}
}

func TestSession_ANewWeaponReachesOneSavePointAndAnOwnedOneNone(t *testing.T) {
	s := newSession(t)
	// Each save point keeps what a save taken right then would hold.
	var saves []session.State
	s.OnSavePoint(func() { saves = append(saves, s.Snapshot()) })

	s.GrantWeapon("sturdy_stick")
	if len(saves) != 1 {
		t.Fatalf("a new weapon reached %d save points; want 1", len(saves))
	}
	if got, want := saves[0].Inventory.Weapons, []string{"sturdy_stick"}; !slices.Equal(got, want) {
		t.Errorf("the save point saw weapons %v; want %v", got, want)
	}

	saves = nil
	s.GrantWeapon("sturdy_stick")
	if len(saves) != 0 {
		t.Errorf("granting an owned weapon reached %d save points; want none", len(saves))
	}
}

// collectPlanks picks up n planks from meadow objects 1 to n.
func collectPlanks(t *testing.T, s *session.Session, n int) {
	t.Helper()
	for i := 1; i <= n; i++ {
		if err := s.Collect(session.ItemKey{Map: "meadow", ObjectID: i}, "plank"); err != nil {
			t.Fatalf("Collect plank %d: %v", i, err)
		}
	}
}

func TestSession_TalkingToTheReceiverHandsOverTheDeliveryAndFinishesTheStep(t *testing.T) {
	s := newSession(t, fixBridgeJSON)
	startFixBridge(t, s)
	// The first three finish the collect step; the fourth is a spare that
	// must stay in the backpack.
	collectPlanks(t, s, 4)
	if step, _, _, _ := s.Log().Progress("fix_bridge"); step != 1 {
		t.Fatalf("Progress step after collecting = %d; want 1, the deliver step", step)
	}

	s.TalkTo("beaver_woodcutter")

	if got := s.Inventory().Count("plank"); got != 1 {
		t.Errorf("planks held after handing over = %d; want 1, the step's three taken", got)
	}
	if got := s.Log().Status("fix_bridge"); got != quest.Done {
		t.Errorf("Status(fix_bridge) = %v; want Done", got)
	}
}

func TestSession_TalkingHandsOverNothingUnlessTheReceiverIsWaitingForTheFullCount(t *testing.T) {
	tests := []struct {
		name string
		// setup leaves s holding planks with the quest at some step.
		setup    func(t *testing.T, s *session.Session)
		talkTo   string
		want     int // planks held after the talk
		wantStep int // fix_bridge's step after the talk
	}{
		{
			name: "two of three held",
			setup: func(t *testing.T, s *session.Session) {
				startFixBridge(t, s)
				collectPlanks(t, s, 3)
				if !s.Spend("plank") {
					t.Fatal("Spend(plank) = false")
				}
			},
			talkTo:   "beaver_woodcutter",
			want:     2,
			wantStep: 1,
		},
		{
			name: "another villager",
			setup: func(t *testing.T, s *session.Session) {
				startFixBridge(t, s)
				collectPlanks(t, s, 3)
			},
			talkTo:   "grandma_hedgehog",
			want:     3,
			wantStep: 1,
		},
		{
			name: "the deliver step is not current yet",
			setup: func(t *testing.T, s *session.Session) {
				// Picked up before the quest, so the collect step is still
				// at 0 of 3 with three planks held.
				collectPlanks(t, s, 3)
				startFixBridge(t, s)
			},
			talkTo:   "beaver_woodcutter",
			want:     3,
			wantStep: 0,
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := newSession(t, fixBridgeJSON)
			tc.setup(t, s)

			s.TalkTo(tc.talkTo)

			if got := s.Inventory().Count("plank"); got != tc.want {
				t.Errorf("planks held after talking to %s = %d; want %d", tc.talkTo, got, tc.want)
			}
			if step, _, _, ok := s.Log().Progress("fix_bridge"); !ok || step != tc.wantStep {
				t.Errorf("Progress(fix_bridge) = step %d, active %v; want step %d, still active", step, ok, tc.wantStep)
			}
		})
	}
}

// fireflyLightJSON ends in a talk step that only counts at night with the
// firefly as the companion.
const fireflyLightJSON = `{
	"id": "firefly_light",
	"giver": "pip_mouse",
	"title": {"en": "Firefly Light", "sv": "Eldflugeljus"},
	"steps": [
		{"type": "talk", "npc": "pip_mouse", "companion": "firefly", "time": "night", "icon": "speech"}
	],
	"reward": {"item": "cookie"}
}`

func TestSession_TalkingFinishesAStepNeedingTheFireflyAtNightOnlyWithTheFireflyAlongAtNight(t *testing.T) {
	night := func() string { return "night" }
	day := func() string { return "day" }
	tests := []struct {
		name      string
		timeOfDay func() string // nil leaves SetTimeOfDay uncalled
		sendHome  bool          // ClearCompanion before talking
		want      quest.Status
	}{
		{"the firefly along at night", night, false, quest.Done},
		{"the firefly along by day", day, false, quest.Active},
		{"the firefly sent home at night", night, true, quest.Active},
		{"the firefly along with no time of day known", nil, false, quest.Active},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := newSession(t, fireflyLightJSON)
			s.SetSpecies(shippedSpecies)
			s.Befriend("firefly", nil, "")
			if err := s.SetCompanion("firefly"); err != nil {
				t.Fatalf("SetCompanion(firefly): %v", err)
			}
			if tc.sendHome {
				s.ClearCompanion()
			}
			if tc.timeOfDay != nil {
				s.SetTimeOfDay(tc.timeOfDay)
			}
			if err := s.Log().Start("firefly_light"); err != nil {
				t.Fatalf("Start: %v", err)
			}

			s.TalkTo("pip_mouse")

			if got := s.Log().Status("firefly_light"); got != tc.want {
				t.Errorf("Status after talking to Pip = %v, want %v", got, tc.want)
			}
		})
	}
}

// startFixBridge starts the fix_bridge quest.
func startFixBridge(t *testing.T, s *session.Session) {
	t.Helper()
	if err := s.Log().Start("fix_bridge"); err != nil {
		t.Fatalf("Start(fix_bridge): %v", err)
	}
}

func TestSession_AGivenGlowSeedCountsTowardsTheActiveCollectStep(t *testing.T) {
	s := newSession(t, sleepyTreeJSON)
	if err := s.Log().Start("sleepy_tree"); err != nil {
		t.Fatalf("Start(sleepy_tree): %v", err)
	}

	if err := s.Give("glow_seed"); err != nil {
		t.Fatalf("Give(glow_seed): %v", err)
	}

	if step, count, of, _ := s.Log().Progress("sleepy_tree"); step != 0 || count != 1 || of != 4 {
		t.Errorf("Progress(sleepy_tree) = step %d, %d/%d; want step 0, 1/4", step, count, of)
	}
	if got := s.Inventory().Count("glow_seed"); got != 1 {
		t.Errorf("glow seeds held = %d; want 1", got)
	}
}

func TestSession_AGivenItemIsSavedEvenWhenNoQuestIsWaitingForIt(t *testing.T) {
	// sleepy_tree is not started, so no quest change comes with the seed.
	s := newSession(t, sleepyTreeJSON)
	// Each save point keeps what a save taken right then would hold.
	var saves []session.State
	s.OnSavePoint(func() { saves = append(saves, s.Snapshot()) })

	if err := s.Give("glow_seed"); err != nil {
		t.Fatalf("Give(glow_seed): %v", err)
	}

	if len(saves) != 1 {
		t.Fatalf("Give reached %d save points; want 1", len(saves))
	}
	if got := saves[0].Inventory.Items["glow_seed"]; got != 1 {
		t.Errorf("the save point saw %d glow seeds; want 1", got)
	}
}

func TestSession_GivingAnItemNotInTheCatalog_ChangesNothing(t *testing.T) {
	s := newSession(t, sleepyTreeJSON)
	if err := s.Log().Start("sleepy_tree"); err != nil {
		t.Fatalf("Start(sleepy_tree): %v", err)
	}
	var changes []quest.Change
	s.OnChange(func(c quest.Change) { changes = append(changes, c) })
	saves := 0
	s.OnSavePoint(func() { saves++ })

	if err := s.Give("acorn"); !errors.Is(err, inventory.ErrUnknownItem) {
		t.Errorf("Give(acorn) = %v; want ErrUnknownItem", err)
	}

	if len(changes) != 0 {
		t.Errorf("changes = %+v; want none", changes)
	}
	if saves != 0 {
		t.Errorf("Give(acorn) reached %d save points; want none", saves)
	}
	if got := s.Inventory().Items(); len(got) != 0 {
		t.Errorf("Items() = %v; want none", got)
	}
}

func TestSession_ABossRewardIsInPlaceWithItsStickerAtEverySavePointAndCountsForTheQuest(t *testing.T) {
	s := newSession(t, sleepyTreeJSON)
	if err := s.Log().Start("sleepy_tree"); err != nil {
		t.Fatalf("Start(sleepy_tree): %v", err)
	}
	// Each save point keeps what a save taken right then would hold.
	var saves []session.State
	s.OnSavePoint(func() { saves = append(saves, s.Snapshot()) })

	if !s.Befriend("grumbling_grub", []string{"glow_seed", "cookie"}, "sturdy_stick") {
		t.Fatal("Befriend = false for a new sticker; want true")
	}

	if step, count, of, _ := s.Log().Progress("sleepy_tree"); step != 0 || count != 1 || of != 4 {
		t.Errorf("Progress(sleepy_tree) = step %d, %d/%d; want step 0, 1/4", step, count, of)
	}
	// One for the collect step's progress, one for the befriending.
	if len(saves) != 2 {
		t.Fatalf("save points = %d; want 2", len(saves))
	}
	for i, st := range saves {
		inv := st.Inventory
		if !slices.Equal(inv.Stickers, []string{"grumbling_grub"}) || inv.Items["glow_seed"] != 1 ||
			inv.Items["cookie"] != 1 || !slices.Equal(inv.Weapons, []string{"sturdy_stick"}) {
			t.Errorf("save point %d holds %+v; want the sticker, a glow seed, a cookie and the sturdy stick", i, inv)
		}
	}
}

// hatCatalogJSON holds two hats and an item that is not one.
const hatCatalogJSON = `[
	{"id": "berry", "name": {"en": "Berry", "sv": "Bär"}, "icon": "berry"},
	{"id": "glow_hat", "name": {"en": "Glow Hat", "sv": "Lysmössa"}, "icon": "glow_hat", "hat": true},
	{"id": "leaf_crown", "name": {"en": "Leaf Crown", "sv": "Lövkrona"}, "icon": "leaf_crown", "hat": true}
]`

func TestSession_WearingOrTakingOffAHatIsASavePointOnlyWhenWhatIsWornChanges(t *testing.T) {
	catalog, err := inventory.ParseCatalog([]byte(hatCatalogJSON))
	if err != nil {
		t.Fatalf("ParseCatalog: %v", err)
	}
	s := session.New(nil, catalog)
	for _, id := range []string{"berry", "glow_hat", "leaf_crown"} {
		if err := s.Give(id); err != nil {
			t.Fatalf("Give(%s): %v", id, err)
		}
	}
	// Each save point keeps the hat a save taken right then would hold.
	var saves []string
	s.OnSavePoint(func() { saves = append(saves, s.Snapshot().Inventory.Hat) })

	steps := []struct {
		name      string
		do        func() error
		wantErr   error
		wantSaves []string // the worn hat each save point saw
		wantHat   string
	}{
		{"wearing a held hat", func() error { return s.WearHat("glow_hat") }, nil, []string{"glow_hat"}, "glow_hat"},
		{"wearing the same hat again", func() error { return s.WearHat("glow_hat") }, nil, nil, "glow_hat"},
		{"wearing another held hat", func() error { return s.WearHat("leaf_crown") }, nil, []string{"leaf_crown"}, "leaf_crown"},
		{"wearing an item that is not a hat", func() error { return s.WearHat("berry") }, inventory.ErrNotAHat, nil, "leaf_crown"},
		{"taking the hat off", func() error { s.TakeOffHat(); return nil }, nil, []string{""}, ""},
		{"taking off with no hat worn", func() error { s.TakeOffHat(); return nil }, nil, nil, ""},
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
		if !slices.Equal(saves, st.wantSaves) {
			t.Errorf("%s: save points saw hats %q, want %q", st.name, saves, st.wantSaves)
		}
		if got := s.Hat(); got != st.wantHat {
			t.Errorf("%s: Hat() = %q, want %q", st.name, got, st.wantHat)
		}
	}
}
