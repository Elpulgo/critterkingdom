package assets_test

import (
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
// Completed change the session reported.
type playthrough struct {
	s         *session.Session
	dialogues map[string]*dialogue.Dialogue
	meadow    *world.Map
	completed []quest.Change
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
	p := &playthrough{s: session.New(defs, catalog), dialogues: dialogues, meadow: meadow}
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
	r, err := dialogue.Start(p.dialogues[npc], p.s, p.s)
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
	wantOpening(t, baker, p.talk(t, baker), "baker.chat.1")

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
