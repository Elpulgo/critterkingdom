package session_test

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/dialogue"

	"github.com/Elpulgo/critterkingdom/internal/session"
)

// meadowWalkJSON is a side quest finished by the same arrival that moves the
// Missing Hat past its goto step, so one event reports two changes.
const meadowWalkJSON = `{
	"id": "meadow_walk",
	"giver": "fox",
	"title": {"en": "A Meadow Walk", "sv": "En ängspromenad"},
	"steps": [{"type": "goto", "target": "meadow", "icon": "footsteps"}]
}`

func TestSession_SavePointAfterEveryQuestStartQuestChangeAndNewSticker(t *testing.T) {
	s := newSession(t, missingHatJSON, meadowWalkJSON)
	d, err := dialogue.Parse([]byte(grandmaDialogueJSON))
	if err != nil {
		t.Fatalf("dialogue.Parse: %v", err)
	}
	// Each save point keeps what a save taken right then would hold.
	var saves []session.State
	s.OnSavePoint(func() { saves = append(saves, s.Snapshot()) })
	// expectSaves checks that the step just played reached n save points
	// and returns the state the last of them saw.
	expectSaves := func(step string, n int) session.State {
		t.Helper()
		if len(saves) != n {
			t.Fatalf("%s reached %d save points, want %d", step, len(saves), n)
		}
		var last session.State
		if n > 0 {
			last = saves[n-1]
		}
		saves = nil
		return last
	}

	r, err := dialogue.Start(d, s, s)
	if err != nil {
		t.Fatalf("dialogue.Start: %v", err)
	}
	if err := r.Choose(0); err != nil {
		t.Fatalf("Choose yes: %v", err)
	}
	got := expectSaves("accepting the Missing Hat from Grandma", 1)
	if q := got.Quests.Quests["missing_hat"]; q.Status != "active" {
		t.Errorf("save point after accepting sees missing_hat %q, want active", q.Status)
	}

	if err := s.Do(dialogue.Action(`{"startQuest": "meadow_walk"}`)); err != nil {
		t.Fatalf("Do startQuest meadow_walk: %v", err)
	}
	expectSaves("starting the meadow walk", 1)

	s.EnterArea("meadow")
	got = expectSaves("arriving in the meadow, which moves two quests", 2)
	if q := got.Quests.Quests["missing_hat"]; q.Status != "active" || q.Step != 1 {
		t.Errorf("save point after arriving sees missing_hat %q on step %d, want active on step 1", q.Status, q.Step)
	}
	if q := got.Quests.Quests["meadow_walk"]; q.Status != "done" {
		t.Errorf("save point after arriving sees meadow_walk %q, want done", q.Status)
	}

	if err := s.Collect(session.ItemKey{Map: "meadow", ObjectID: 9}, "grandmas_hat"); err != nil {
		t.Fatalf("Collect hat: %v", err)
	}
	got = expectSaves("picking up the hat", 1)
	if q := got.Quests.Quests["missing_hat"]; q.Step != 2 {
		t.Errorf("save point after the hat sees missing_hat on step %d, want 2", q.Step)
	}
	if want := []session.ItemKey{{Map: "meadow", ObjectID: 9}}; !slices.Equal(got.Picked, want) {
		t.Errorf("save point after the hat sees picked %v, want %v", got.Picked, want)
	}

	if !s.UnlockSticker("hat_hero") {
		t.Fatal("UnlockSticker(hat_hero) the first time = false, want true")
	}
	got = expectSaves("unlocking a new sticker", 1)
	if want := []string{"hat_hero"}; !slices.Equal(got.Inventory.Stickers, want) {
		t.Errorf("save point after the sticker sees stickers %v, want %v", got.Inventory.Stickers, want)
	}

	if s.UnlockSticker("hat_hero") {
		t.Error("UnlockSticker(hat_hero) again = true, want false")
	}
	expectSaves("unlocking the same sticker again", 0)

	if err := s.Do(dialogue.Action(`{"startQuest": "missing_hat"}`)); err == nil {
		t.Fatal("Do startQuest on the active Missing Hat = nil, want an error")
	}
	expectSaves("a refused quest start", 0)

	if err := s.Collect(session.ItemKey{Map: "meadow", ObjectID: 4}, "berry"); err != nil {
		t.Fatalf("Collect berry: %v", err)
	}
	s.TalkTo("baker_badger")
	expectSaves("a berry and a chat no quest is waiting for", 0)
}

func TestSession_BefriendingANewSpeciesReachesASavePointThatKeepsItsSticker(t *testing.T) {
	s := newSession(t)
	var saves []session.State
	s.OnSavePoint(func() { saves = append(saves, s.Snapshot()) })

	s.Befriend("frog", nil, "")
	if len(saves) != 1 {
		t.Fatalf("befriending the frog reached %d save points, want 1", len(saves))
	}
	if want := []string{"frog"}; !slices.Equal(saves[0].Inventory.Stickers, want) {
		t.Errorf("save point after befriending sees stickers %v, want %v", saves[0].Inventory.Stickers, want)
	}

	saves = nil
	s.Befriend("frog", nil, "")
	if len(saves) != 0 {
		t.Errorf("befriending the frog again, with no quest waiting, reached %d save points, want 0", len(saves))
	}
}

func TestSession_ChangingTheCompanionIsASavePoint_RepeatingTheChoiceIsNot(t *testing.T) {
	s := newSession(t)
	s.SetSpecies(shippedSpecies)
	s.Befriend("frog", nil, "")
	s.Befriend("snail", nil, "")
	var saves []session.State
	s.OnSavePoint(func() { saves = append(saves, s.Snapshot()) })

	steps := []struct {
		name      string
		do        func()
		wantSaves int
		wantSeen  string // companion the save point sees, when one is reached
	}{
		{"choosing the frog", func() { _ = s.SetCompanion("frog") }, 1, "frog"},
		{"choosing the frog again", func() { _ = s.SetCompanion("frog") }, 0, ""},
		{"switching to the snail", func() { _ = s.SetCompanion("snail") }, 1, "snail"},
		{"a refused choice", func() { _ = s.SetCompanion("squirrel") }, 0, ""},
		{"sending the snail home", s.ClearCompanion, 1, ""},
		{"clearing with no companion", s.ClearCompanion, 0, ""},
	}
	for _, st := range steps {
		saves = nil
		st.do()
		if len(saves) != st.wantSaves {
			t.Errorf("%s reached %d save points, want %d", st.name, len(saves), st.wantSaves)
			continue
		}
		if st.wantSaves > 0 && saves[0].Inventory.Companion != st.wantSeen {
			t.Errorf("save point after %s sees companion %q, want %q", st.name, saves[0].Inventory.Companion, st.wantSeen)
		}
	}
}
