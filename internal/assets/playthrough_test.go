package assets_test

import (
	"encoding/json"
	"reflect"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/dialogue"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// The shipped quests played from the giver's offer to Done with the shipped
// quest files, item catalog, dialogues and meadow items, through a session
// as the game drives it.

// playthrough is one session over the embedded content, with every
// Completed change the session reported. timeOfDay stands in for the
// scene's clock: it answers the dialogues' {"time": ...} conditions and is
// the session's time-of-day source, and starts as "day" like every load.
type playthrough struct {
	s         *session.Session
	dialogues map[string]*dialogue.Dialogue
	meadow    *world.Map
	completed []quest.Change
	timeOfDay string
}

// Holds answers a dialogue condition as the game's talker does: a `time`
// condition from the playthrough's time of day, every other one from the
// session.
func (p *playthrough) Holds(c dialogue.Condition) (bool, error) {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(c, &fields); err == nil {
		if raw, ok := fields["time"]; ok {
			var want string
			if err := json.Unmarshal(raw, &want); err != nil {
				return false, err
			}
			return want == p.timeOfDay, nil
		}
	}
	return p.s.Holds(c)
}

func newPlaythrough(t *testing.T) *playthrough {
	t.Helper()
	defs, err := assets.LoadQuests()
	if err != nil {
		t.Fatalf("LoadQuests: %v", err)
	}
	catalog, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	dialogues, err := assets.LoadDialogues()
	if err != nil {
		t.Fatalf("LoadDialogues: %v", err)
	}
	meadow, err := assets.LoadMap("meadow")
	if err != nil {
		t.Fatalf("LoadMap(meadow): %v", err)
	}
	p := &playthrough{s: session.New(defs, catalog), dialogues: dialogues, meadow: meadow, timeOfDay: "day"}
	p.s.SetTimeOfDay(func() string { return p.timeOfDay })
	p.s.OnChange(func(c quest.Change) {
		if c.Kind == quest.Completed {
			p.completed = append(p.completed, c)
		}
	})
	return p
}

// talk has one conversation with npc as the game's talker does: the entry
// node is chosen, TalkTo is published, and the conversation is played to its
// end, picking the first choice whenever choices are offered. It returns the
// key of the conversation's first line.
func (p *playthrough) talk(t *testing.T, npc string) string {
	t.Helper()
	r, err := dialogue.Start(p.dialogues[npc], p, p.s)
	if err != nil {
		t.Fatalf("talk to %s: Start: %v", npc, err)
	}
	first := r.Line().Text
	p.s.TalkTo(npc)
	for !r.Done() {
		if len(r.Choices()) > 0 {
			err = r.Choose(0)
		} else {
			err = r.Advance()
		}
		if err != nil {
			t.Fatalf("talk to %s: %v", npc, err)
		}
	}
	return first
}

// collectAll picks up every meadow item object with itemID, each of which
// must be shown first, and returns how many there were.
func (p *playthrough) collectAll(t *testing.T, itemID string) int {
	t.Helper()
	n := 0
	for _, it := range p.meadow.Items() {
		if it.ItemID != itemID {
			continue
		}
		key := session.ItemKey{Map: "meadow", ObjectID: it.ObjectID}
		if !p.s.ItemShown(key, it.Quest) {
			t.Fatalf("meadow item object %d (%s) is not shown while its quest %q is %v", it.ObjectID, itemID, it.Quest, p.s.Log().Status(it.Quest))
		}
		if err := p.s.Collect(key, it.ItemID); err != nil {
			t.Fatalf("Collect meadow object %d: %v", it.ObjectID, err)
		}
		n++
	}
	return n
}

// wantOpening fails unless the conversation opened with the line want.
func wantOpening(t *testing.T, npc, got, want string) {
	t.Helper()
	if got != want {
		t.Fatalf("talking to %s opens with %q, want %q", npc, got, want)
	}
}

func TestPlaythrough_GrandmaHedgehogsMissingHatPlaysFromTheOfferToDone(t *testing.T) {
	p := newPlaythrough(t)
	const grandma = "grandma_hedgehog"

	wantOpening(t, grandma, p.talk(t, grandma), "grandma.hat.offer.1")
	if got := p.s.Log().Status("missing_hat"); got != quest.Active {
		t.Fatalf("missing_hat after saying yes = %v, want Active", got)
	}
	wantOpening(t, grandma, p.talk(t, grandma), "grandma.hat.looking")

	p.s.EnterArea("meadow")
	if n := p.collectAll(t, "grandmas_hat"); n != 1 {
		t.Fatalf("the meadow holds %d grandmas_hat objects, want 1", n)
	}
	wantOpening(t, grandma, p.talk(t, grandma), "grandma.hat.found.1")
	if got := p.s.Log().Status("missing_hat"); got != quest.Done {
		t.Fatalf("missing_hat after handing in = %v, want Done", got)
	}
	wantOpening(t, grandma, p.talk(t, grandma), "grandma.chat.1")

	if got := p.s.Inventory().Count("grandmas_hat"); got != 1 {
		t.Errorf("grandmas_hat held = %d, want 1", got)
	}
	want := []quest.Change{{Quest: "missing_hat", Kind: quest.Completed, Step: 2, Count: 1, Of: 1, Reward: quest.Reward{Sticker: "hat_hero", Item: "cookie"}}}
	if !reflect.DeepEqual(p.completed, want) {
		t.Errorf("Completed changes = %+v, want %+v", p.completed, want)
	}
}

func TestPlaythrough_BakerBadgersBerryPiePlaysFromTheOfferToDone(t *testing.T) {
	p := newPlaythrough(t)
	const baker = "baker_badger"

	wantOpening(t, baker, p.talk(t, baker), "baker.pie.offer.1")
	if got := p.s.Log().Status("berry_pie"); got != quest.Active {
		t.Fatalf("berry_pie after saying yes = %v, want Active", got)
	}
	wantOpening(t, baker, p.talk(t, baker), "baker.pie.looking")

	if n := p.collectAll(t, "berry"); n != 5 {
		t.Fatalf("the meadow holds %d berry objects, want 5", n)
	}
	wantOpening(t, baker, p.talk(t, baker), "baker.pie.found.1")
	if got := p.s.Log().Status("berry_pie"); got != quest.Done {
		t.Fatalf("berry_pie after handing in = %v, want Done", got)
	}
	wantOpening(t, baker, p.talk(t, baker), "baker.slimes.offer.1")

	if got := p.s.Inventory().Count("berry"); got != 5 {
		t.Errorf("berries held = %d, want 5", got)
	}
	want := []quest.Change{{Quest: "berry_pie", Kind: quest.Completed, Step: 1, Count: 1, Of: 1, Reward: quest.Reward{Sticker: "pie_helper", Item: "cookie"}}}
	if !reflect.DeepEqual(p.completed, want) {
		t.Errorf("Completed changes = %+v, want %+v", p.completed, want)
	}
}

func TestPlaythrough_SayingYesToMayorOwlStartsTheSleepyTreeAndAGivenGlowSeedCountsOneOfFour(t *testing.T) {
	p := newPlaythrough(t)
	const mayor = "mayor_owl"

	wantOpening(t, mayor, p.talk(t, mayor), "mayor.tree.offer.1")
	if got := p.s.Log().Status("sleepy_tree"); got != quest.Active {
		t.Fatalf("sleepy_tree after saying yes = %v, want Active", got)
	}
	def, _ := p.s.Log().Definition("sleepy_tree")
	if !def.Main {
		t.Errorf("sleepy_tree is a side quest, want the main quest")
	}
	wantOpening(t, mayor, p.talk(t, mayor), "mayor.tree.looking")

	if err := p.s.Give("glow_seed"); err != nil {
		t.Fatalf("Give(glow_seed): %v", err)
	}
	step, count, of, ok := p.s.Log().Progress("sleepy_tree")
	if !ok || step != 0 || count != 1 || of != 4 {
		t.Errorf("sleepy_tree progress after one Glow Seed = step %d, %d of %d (ok %v), want step 0, 1 of 4", step, count, of, ok)
	}
}

func TestPlaythrough_AGlowSeedFromTheCaveBeforeMeetingMayorOwlCountsOnceTheSleepyTreeStarts(t *testing.T) {
	p := newPlaythrough(t)
	// The Grub hands over the only Glow Seed so far before The Sleepy Tree
	// is accepted.
	if err := p.s.Give("glow_seed"); err != nil {
		t.Fatalf("Give(glow_seed): %v", err)
	}

	wantOpening(t, "mayor_owl", p.talk(t, "mayor_owl"), "mayor.tree.offer.1")
	if step, count, of, ok := p.s.Log().Progress("sleepy_tree"); !ok || step != 0 || count != 1 || of != 4 {
		t.Fatalf("sleepy_tree after saying yes holding one Glow Seed = step %d, %d of %d (ok %v), want step 0, 1 of 4", step, count, of, ok)
	}

	if err := p.s.Give("glow_seed"); err != nil {
		t.Fatalf("Give(glow_seed): %v", err)
	}
	if step, count, _, _ := p.s.Log().Progress("sleepy_tree"); step != 0 || count != 2 {
		t.Errorf("sleepy_tree after a second Glow Seed = step %d, %d of 4, want step 0, 2 of 4", step, count)
	}
}

func TestPlaythrough_FourGlowSeedsDeliveredToMayorOwlFinishesTheSleepyTreeAndGrantsTheRewards(t *testing.T) {
	p := newPlaythrough(t)
	const mayor = "mayor_owl"

	wantOpening(t, mayor, p.talk(t, mayor), "mayor.tree.offer.1")
	for i := 0; i < 4; i++ {
		if err := p.s.Give("glow_seed"); err != nil {
			t.Fatalf("Give(glow_seed): %v", err)
		}
	}
	if step, count, of, ok := p.s.Log().Progress("sleepy_tree"); !ok || step != 1 || count != 0 || of != 4 {
		t.Fatalf("sleepy_tree after four Glow Seeds = step %d, %d of %d (ok %v), want step 1, 0 of 4", step, count, of, ok)
	}

	wantOpening(t, mayor, p.talk(t, mayor), "mayor.tree.found.1")
	if got := p.s.Log().Status("sleepy_tree"); got != quest.Done {
		t.Fatalf("sleepy_tree after handing in four Glow Seeds = %v, want Done", got)
	}
	wantOpening(t, mayor, p.talk(t, mayor), "mayor.tree.done.1")

	if got := p.s.Inventory().Count("glow_seed"); got != 0 {
		t.Errorf("glow_seed held = %d, want 0, all four handed to Mayor Owl", got)
	}
	if !p.s.Inventory().HasSticker("tree_waker") {
		t.Error("the tree_waker sticker is not unlocked after the quest")
	}
	if got := p.s.Inventory().Count("leaf_crown"); got != 1 {
		t.Errorf("leaf_crown held = %d, want 1", got)
	}
	want := []quest.Change{{Quest: "sleepy_tree", Kind: quest.Completed, Step: 1, Count: 4, Of: 4, Reward: quest.Reward{Sticker: "tree_waker", Item: "leaf_crown"}}}
	if !reflect.DeepEqual(p.completed, want) {
		t.Errorf("Completed changes = %+v, want %+v", p.completed, want)
	}
}

func TestPlaythrough_OnlyThreeGlowSeedsHeldAtHandInLeavesTheSleepyTreeOnTheDeliverStep(t *testing.T) {
	p := newPlaythrough(t)
	const mayor = "mayor_owl"

	wantOpening(t, mayor, p.talk(t, mayor), "mayor.tree.offer.1")
	for i := 0; i < 4; i++ {
		if err := p.s.Give("glow_seed"); err != nil {
			t.Fatalf("Give(glow_seed): %v", err)
		}
	}
	// One Glow Seed is lost before the hand-in, so only three of the four
	// the deliver step needs are held.
	if !p.s.Spend("glow_seed") {
		t.Fatal("Spend(glow_seed): held none")
	}
	if got := p.s.Inventory().Count("glow_seed"); got != 3 {
		t.Fatalf("glow_seed held = %d, want 3", got)
	}

	wantOpening(t, mayor, p.talk(t, mayor), "mayor.tree.short.1")
	if got := p.s.Log().Status("sleepy_tree"); got != quest.Active {
		t.Fatalf("sleepy_tree after handing in three of four Glow Seeds = %v, want Active", got)
	}
	if step, count, of, ok := p.s.Log().Progress("sleepy_tree"); !ok || step != 1 || count != 0 || of != 4 {
		t.Fatalf("sleepy_tree after handing in three of four Glow Seeds = step %d, %d of %d (ok %v), want step 1, 0 of 4", step, count, of, ok)
	}
	if got := p.s.Inventory().Count("glow_seed"); got != 3 {
		t.Errorf("glow_seed held = %d, want 3, nothing handed over short of the four needed", got)
	}
	if len(p.completed) != 0 {
		t.Errorf("Completed changes = %+v, want none", p.completed)
	}
}

func TestPlaythrough_BeaverWoodcuttersFixTheBridgeTakesTheThreeMeadowPlanksAndOpensTheBridge(t *testing.T) {
	p := newPlaythrough(t)
	const beaver = "beaver_woodcutter"

	wantOpening(t, beaver, p.talk(t, beaver), "beaver.bridge.offer.1")
	if got := p.s.Log().Status("fix_bridge"); got != quest.Active {
		t.Fatalf("fix_bridge after saying yes = %v, want Active", got)
	}
	wantOpening(t, beaver, p.talk(t, beaver), "beaver.bridge.looking")

	if n := p.collectAll(t, "plank"); n != 3 {
		t.Fatalf("the meadow holds %d plank objects, want 3", n)
	}
	wantOpening(t, beaver, p.talk(t, beaver), "beaver.bridge.found.1")
	if got := p.s.Log().Status("fix_bridge"); got != quest.Done {
		t.Fatalf("fix_bridge after handing over the planks = %v, want Done", got)
	}
	wantOpening(t, beaver, p.talk(t, beaver), "beaver.chat.1")

	if got := p.s.Inventory().Count("plank"); got != 0 {
		t.Errorf("planks held = %d, want 0, all three handed to the Beaver", got)
	}
	want := []quest.Change{{Quest: "fix_bridge", Kind: quest.Completed, Step: 1, Count: 3, Of: 3}}
	if !reflect.DeepEqual(p.completed, want) {
		t.Errorf("Completed changes = %+v, want %+v", p.completed, want)
	}
	// The game opens a quest gate once its quest is done
	// (cmd/game's gateOpen); the meadow's one quest gate is the bridge.
	var bridges []world.Gate
	for _, g := range p.meadow.Gates() {
		if g.Needs == world.GateNeedsQuest {
			bridges = append(bridges, g)
		}
	}
	if len(bridges) != 1 || bridges[0].Quest != "fix_bridge" {
		t.Fatalf("meadow quest gates = %+v, want one, opened by fix_bridge", bridges)
	}
}

func TestPlaythrough_BakerBadgersSlimesInTheBerryPatchPlaysFromTheOfferToDone(t *testing.T) {
	p := newPlaythrough(t)
	const baker, slimes = "baker_badger", "slimes_in_the_berry_patch"

	// Berry Pie comes first: the slime quest is only offered once it is done.
	p.talk(t, baker)
	p.collectAll(t, "berry")
	p.talk(t, baker)
	if got := p.s.Log().Status("berry_pie"); got != quest.Done {
		t.Fatalf("berry_pie after handing in = %v, want Done", got)
	}

	wantOpening(t, baker, p.talk(t, baker), "baker.slimes.offer.1")
	if got := p.s.Log().Status(slimes); got != quest.Active {
		t.Fatalf("%s after saying yes = %v, want Active", slimes, got)
	}
	wantOpening(t, baker, p.talk(t, baker), "baker.slimes.looking")

	n := 0
	for _, e := range p.meadow.Enemies() {
		if e.EnemyID != "sulky_slime" {
			continue
		}
		p.s.DefeatEnemy(e.EnemyID)
		n++
		if n == 2 {
			if step, count, of, _ := p.s.Log().Progress(slimes); step != 0 || count != 2 || of != 3 {
				t.Fatalf("after two slimes progress = step %d, %d/%d; want step 0, 2/3", step, count, of)
			}
			wantOpening(t, baker, p.talk(t, baker), "baker.slimes.looking")
		}
	}
	if n != 3 {
		t.Fatalf("the meadow holds %d sulky_slime objects, want 3", n)
	}

	wantOpening(t, baker, p.talk(t, baker), "baker.slimes.done.1")
	if got := p.s.Log().Status(slimes); got != quest.Done {
		t.Fatalf("%s after handing in = %v, want Done", slimes, got)
	}
	wantOpening(t, baker, p.talk(t, baker), "baker.chat.1")

	want := []quest.Change{
		{Quest: "berry_pie", Kind: quest.Completed, Step: 1, Count: 1, Of: 1, Reward: quest.Reward{Sticker: "pie_helper", Item: "cookie"}},
		{Quest: slimes, Kind: quest.Completed, Step: 1, Count: 1, Of: 1, Reward: quest.Reward{Sticker: "slime_calmer", Item: "cookie"}},
	}
	if !reflect.DeepEqual(p.completed, want) {
		t.Errorf("Completed changes = %+v, want %+v", p.completed, want)
	}
}

func TestPlaythrough_PipsScaredMouseIsHandedInOnlyAtNightWithTheBefriendedFireflyAlong(t *testing.T) {
	p := newPlaythrough(t)
	const pip = "pip_mouse"
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	ids := make([]string, len(species))
	for i, sp := range species {
		ids[i] = sp.ID
	}
	p.s.SetSpecies(ids)
	wantStep := func(want int) {
		t.Helper()
		if got := p.s.Log().Status("scared_mouse"); got != quest.Active {
			t.Fatalf("scared_mouse = %v, want Active", got)
		}
		if step, _, _, _ := p.s.Log().Progress("scared_mouse"); step != want {
			t.Fatalf("scared_mouse is on step %d, want %d", step, want)
		}
	}

	wantOpening(t, pip, p.talk(t, pip), "pip.dark.offer.1")
	wantStep(0)

	p.timeOfDay = "night"
	p.s.Befriend("firefly", nil, "")
	wantStep(1)

	wantOpening(t, pip, p.talk(t, pip), "pip.dark.bring.1")
	wantStep(1)

	if err := p.s.SetCompanion("firefly"); err != nil {
		t.Fatalf("SetCompanion(firefly): %v", err)
	}
	p.timeOfDay = "day"
	wantOpening(t, pip, p.talk(t, pip), "pip.dark.wait")
	wantStep(1)

	p.timeOfDay = "night"
	wantOpening(t, pip, p.talk(t, pip), "pip.dark.thanks.1")
	if got := p.s.Log().Status("scared_mouse"); got != quest.Done {
		t.Fatalf("scared_mouse after handing in = %v, want Done", got)
	}
	wantOpening(t, pip, p.talk(t, pip), "pip.chat.1")

	if !p.s.Inventory().HasSticker("mouse_friend") {
		t.Error("the mouse_friend sticker is not unlocked after the quest")
	}
	if got := p.s.Inventory().Count("cookie"); got != 1 {
		t.Errorf("cookies held = %d, want 1", got)
	}
	want := []quest.Change{{Quest: "scared_mouse", Kind: quest.Completed, Step: 1, Count: 1, Of: 1, Reward: quest.Reward{Sticker: "mouse_friend", Item: "cookie"}}}
	if !reflect.DeepEqual(p.completed, want) {
		t.Errorf("Completed changes = %+v, want %+v", p.completed, want)
	}
}
