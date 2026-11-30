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
	wantOpening(t, baker, p.talk(t, baker), "baker.slimes.offer.1")

	if got := p.s.Inventory().Count("berry"); got != 5 {
		t.Errorf("berries held = %d, want 5", got)
	}
	want := []quest.Change{{Quest: "berry_pie", Kind: quest.Completed, Step: 1, Count: 1, Of: 1, Reward: quest.Reward{Sticker: "pie_helper", Item: "cookie"}}}
	if !reflect.DeepEqual(p.completed, want) {
		t.Errorf("Completed changes = %+v, want %+v", p.completed, want)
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
