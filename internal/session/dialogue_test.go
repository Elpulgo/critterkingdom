package session_test

import (
	"errors"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/dialogue"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/session"
)

// lostKiteJSON is a third side quest, so two others can fill the side slots.
const lostKiteJSON = `{
	"id": "lost_kite",
	"giver": "fox",
	"title": {"en": "The Lost Kite", "sv": "Den borttappade draken"},
	"steps": [{"type": "talk", "npc": "fox", "icon": "speech"}]
}`

// grandmaDialogueJSON offers the Missing Hat while it can start, thanks the
// player on the hand-in step, cheers them on while they look, and chats
// otherwise.
const grandmaDialogueJSON = `{
	"npc": "grandma_hedgehog",
	"nodes": {
		"offer": {
			"if": [{"quest": "missing_hat", "is": "available"}],
			"lines": [{"text": "grandma.hat.offer", "face": "sad"}],
			"choices": [
				{"text": "ui.yes", "icon": "check", "do": [{"startQuest": "missing_hat"}], "goto": "accepted"},
				{"text": "ui.later", "icon": "cross", "goto": "end"}
			]
		},
		"accepted": {"lines": [{"text": "grandma.hat.accepted", "face": "happy"}]},
		"found": {
			"if": [{"quest": "missing_hat", "is": "active", "step": 2}],
			"lines": [{"text": "grandma.hat.found", "face": "happy"}]
		},
		"looking": {
			"if": [{"quest": "missing_hat", "is": "active"}],
			"lines": [{"text": "grandma.hat.looking", "face": "neutral"}]
		},
		"chat": {"if": [], "lines": [{"text": "grandma.chat.1", "face": "happy"}]}
	}
}`

func TestSession_GrandmaOffersTheHatQuestAndYesStartsIt(t *testing.T) {
	s := newSession(t, missingHatJSON)
	d, err := dialogue.Parse([]byte(grandmaDialogueJSON))
	if err != nil {
		t.Fatalf("dialogue.Parse: %v", err)
	}

	r, err := dialogue.Start(d, s, s)
	if err != nil {
		t.Fatalf("first Start: %v", err)
	}
	if got := r.Line().Text; got != "grandma.hat.offer" {
		t.Fatalf("first conversation opens with %q, want the offer grandma.hat.offer", got)
	}
	if err := r.Choose(0); err != nil {
		t.Fatalf("Choose yes: %v", err)
	}
	if got := s.Log().Status("missing_hat"); got != quest.Active {
		t.Fatalf("missing_hat after yes = %v, want Active", got)
	}
	if got := r.Line().Text; got != "grandma.hat.accepted" {
		t.Errorf("after yes Grandma says %q, want grandma.hat.accepted", got)
	}

	r, err = dialogue.Start(d, s, s)
	if err != nil {
		t.Fatalf("second Start: %v", err)
	}
	if got := r.Line().Text; got != "grandma.hat.looking" {
		t.Errorf("next conversation opens with %q, want the in-progress grandma.hat.looking", got)
	}
}

func TestSession_QuestConditionHoldsPerTheQuestsState(t *testing.T) {
	// Each state is reached through the bus, as in the game.
	states := map[string]func(t *testing.T, s *session.Session){
		"new game": func(*testing.T, *session.Session) {},
		"two side quests active": func(t *testing.T, s *session.Session) {
			start(t, s, "berry_pie")
			start(t, s, "lost_kite")
		},
		"on step 1": func(t *testing.T, s *session.Session) {
			start(t, s, "missing_hat")
			s.EnterArea("meadow")
		},
		"done": func(t *testing.T, s *session.Session) {
			start(t, s, "missing_hat")
			s.EnterArea("meadow")
			if err := s.Collect(session.ItemKey{Map: "meadow", ObjectID: 9}, "grandmas_hat"); err != nil {
				t.Fatalf("Collect hat: %v", err)
			}
			s.TalkTo("grandma_hedgehog")
		},
	}
	tests := []struct {
		state string
		cond  string
		want  bool
	}{
		{"new game", `{"quest": "missing_hat", "is": "not_started"}`, true},
		{"new game", `{"quest": "missing_hat", "is": "available"}`, true},
		{"new game", `{"quest": "missing_hat", "is": "active"}`, false},
		{"new game", `{"quest": "missing_hat", "is": "active", "step": 0}`, false},
		{"new game", `{"quest": "missing_hat", "is": "done"}`, false},

		{"two side quests active", `{"quest": "missing_hat", "is": "not_started"}`, true},
		{"two side quests active", `{"quest": "missing_hat", "is": "available"}`, false},

		{"on step 1", `{"quest": "missing_hat", "is": "not_started"}`, false},
		{"on step 1", `{"quest": "missing_hat", "is": "available"}`, false},
		{"on step 1", `{"quest": "missing_hat", "is": "active"}`, true},
		{"on step 1", `{"quest": "missing_hat", "is": "active", "step": 1}`, true},
		{"on step 1", `{"quest": "missing_hat", "is": "active", "step": 0}`, false},
		{"on step 1", `{"quest": "missing_hat", "is": "active", "step": 2}`, false},
		{"on step 1", `{"quest": "missing_hat", "is": "done"}`, false},

		{"done", `{"quest": "missing_hat", "is": "not_started"}`, false},
		{"done", `{"quest": "missing_hat", "is": "available"}`, false},
		{"done", `{"quest": "missing_hat", "is": "active"}`, false},
		{"done", `{"quest": "missing_hat", "is": "active", "step": 2}`, false},
		{"done", `{"quest": "missing_hat", "is": "done"}`, true},
	}
	for _, tc := range tests {
		t.Run(tc.state+" "+tc.cond, func(t *testing.T) {
			s := newSession(t, missingHatJSON, berryPieJSON, lostKiteJSON)
			states[tc.state](t, s)
			got, err := s.Holds(dialogue.Condition(tc.cond))
			if err != nil {
				t.Fatalf("Holds: %v", err)
			}
			if got != tc.want {
				t.Errorf("Holds = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestSession_CompanionConditionHoldsOnlyForTheCritterFollowingThePlayer(t *testing.T) {
	tests := []struct {
		name      string
		companion string // chosen after befriending firefly and frog; "" chooses none
		sendHome  bool   // ClearCompanion after choosing
		cond      string
		want      bool
	}{
		{"firefly along, asked for firefly", "firefly", false, `{"companion": "firefly"}`, true},
		{"frog along, asked for firefly", "frog", false, `{"companion": "firefly"}`, false},
		{"frog along, asked for frog", "frog", false, `{"companion": "frog"}`, true},
		{"none chosen, asked for firefly", "", false, `{"companion": "firefly"}`, false},
		{"firefly sent home, asked for firefly", "firefly", true, `{"companion": "firefly"}`, false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := newSession(t, missingHatJSON)
			s.SetSpecies(shippedSpecies)
			s.Befriend("firefly", nil, "")
			s.Befriend("frog", nil, "")
			if tc.companion != "" {
				if err := s.SetCompanion(tc.companion); err != nil {
					t.Fatalf("SetCompanion(%q): %v", tc.companion, err)
				}
			}
			if tc.sendHome {
				s.ClearCompanion()
			}

			got, err := s.Holds(dialogue.Condition(tc.cond))
			if err != nil {
				t.Fatalf("Holds(%s): %v", tc.cond, err)
			}
			if got != tc.want {
				t.Errorf("Holds(%s) = %v, want %v", tc.cond, got, tc.want)
			}
		})
	}
}

func TestSession_ItemCountConditionHoldsOnlyAtOrAboveTheAskedCount(t *testing.T) {
	tests := []struct {
		name  string
		given int // times s.Give("glow_seed") is called
		cond  string
		want  bool
	}{
		{"none held, needs four", 0, `{"holds": "glow_seed", "count": 4}`, false},
		{"three held, needs four", 3, `{"holds": "glow_seed", "count": 4}`, false},
		{"four held, needs four", 4, `{"holds": "glow_seed", "count": 4}`, true},
		{"five held, needs four", 5, `{"holds": "glow_seed", "count": 4}`, true},
		{"one held, needs one", 1, `{"holds": "glow_seed", "count": 1}`, true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := newSession(t, missingHatJSON)
			for i := 0; i < tc.given; i++ {
				if err := s.Give("glow_seed"); err != nil {
					t.Fatalf("Give(glow_seed): %v", err)
				}
			}

			got, err := s.Holds(dialogue.Condition(tc.cond))
			if err != nil {
				t.Fatalf("Holds(%s): %v", tc.cond, err)
			}
			if got != tc.want {
				t.Errorf("Holds(%s) = %v, want %v", tc.cond, got, tc.want)
			}
		})
	}
}

func TestSession_MalformedConditionsAndActionsAreErrorsNamingTheirJSON(t *testing.T) {
	conditions := []struct{ name, json string }{
		{"unknown key", `{"quest": "missing_hat", "is": "active", "when": "now"}`},
		{"unknown is", `{"quest": "missing_hat", "is": "finished"}`},
		{"missing is", `{"quest": "missing_hat"}`},
		{"missing quest", `{"is": "done"}`},
		{"step with not_started", `{"quest": "missing_hat", "is": "not_started", "step": 0}`},
		{"step with done", `{"quest": "missing_hat", "is": "done", "step": 2}`},
		{"negative step", `{"quest": "missing_hat", "is": "active", "step": -1}`},
		{"unknown quest", `{"quest": "sleepy_tree", "is": "not_started"}`},
		{"not an object", `"missing_hat"`},
		{"empty companion", `{"companion": ""}`},
		{"companion with quest", `{"companion": "firefly", "quest": "missing_hat"}`},
		{"companion with is", `{"companion": "firefly", "is": "active"}`},
		{"companion with step", `{"companion": "firefly", "step": 0}`},
		{"empty holds", `{"holds": "", "count": 4}`},
		{"holds without count", `{"holds": "glow_seed"}`},
		{"holds with count below 1", `{"holds": "glow_seed", "count": 0}`},
		{"holds with quest", `{"holds": "glow_seed", "count": 4, "quest": "missing_hat"}`},
		{"holds with companion", `{"holds": "glow_seed", "count": 4, "companion": "firefly"}`},
	}
	for _, tc := range conditions {
		t.Run("condition "+tc.name, func(t *testing.T) {
			s := newSession(t, missingHatJSON)
			got, err := s.Holds(dialogue.Condition(tc.json))
			if err == nil {
				t.Fatalf("Holds = %v, nil; want an error", got)
			}
			if !strings.Contains(err.Error(), tc.json) {
				t.Errorf("error %q does not name the condition %s", err, tc.json)
			}
		})
	}

	actions := []struct{ name, json string }{
		{"unknown key", `{"giveItem": "cookie"}`},
		{"extra key", `{"startQuest": "missing_hat", "silently": true}`},
		{"no action", `{}`},
		{"unknown quest", `{"startQuest": "sleepy_tree"}`},
	}
	for _, tc := range actions {
		t.Run("action "+tc.name, func(t *testing.T) {
			s := newSession(t, missingHatJSON)
			err := s.Do(dialogue.Action(tc.json))
			if err == nil {
				t.Fatal("Do = nil, want an error")
			}
			if !strings.Contains(err.Error(), tc.json) {
				t.Errorf("error %q does not name the action %s", err, tc.json)
			}
			if got := s.Log().Status("missing_hat"); got != quest.NotStarted {
				t.Errorf("missing_hat after the failed action = %v, want NotStarted", got)
			}
		})
	}
}

func TestSession_StartQuestActionFailsWhenTheLogRefuses(t *testing.T) {
	startHat := dialogue.Action(`{"startQuest": "missing_hat"}`)
	tests := []struct {
		name    string
		setup   func(t *testing.T, s *session.Session)
		want    quest.Status
		wantErr error
	}{
		{"already active", func(t *testing.T, s *session.Session) {
			start(t, s, "missing_hat")
		}, quest.Active, nil},
		{"already done", func(t *testing.T, s *session.Session) {
			start(t, s, "missing_hat")
			s.EnterArea("meadow")
			if err := s.Collect(session.ItemKey{Map: "meadow", ObjectID: 9}, "grandmas_hat"); err != nil {
				t.Fatalf("Collect hat: %v", err)
			}
			s.TalkTo("grandma_hedgehog")
		}, quest.Done, nil},
		{"two side quests active", func(t *testing.T, s *session.Session) {
			start(t, s, "berry_pie")
			start(t, s, "lost_kite")
		}, quest.NotStarted, quest.ErrTooManyActive},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := newSession(t, missingHatJSON, berryPieJSON, lostKiteJSON)
			tc.setup(t, s)
			err := s.Do(startHat)
			if err == nil {
				t.Fatal("Do startQuest = nil, want an error")
			}
			if tc.wantErr != nil && !errors.Is(err, tc.wantErr) {
				t.Errorf("Do startQuest = %v, want it to wrap %v", err, tc.wantErr)
			}
			if got := s.Log().Status("missing_hat"); got != tc.want {
				t.Errorf("missing_hat after the refused start = %v, want %v", got, tc.want)
			}
		})
	}
}

// start starts quest id through the log, failing the test if it cannot.
func start(t *testing.T, s *session.Session, id string) {
	t.Helper()
	if err := s.Log().Start(id); err != nil {
		t.Fatalf("Start(%q): %v", id, err)
	}
}
