package main

import (
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/dialogue"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/session"
)

// owlDialogue has a night-only entry node before one that always holds.
const owlDialogue = `{
  "npc": "mayor_owl",
  "nodes": {
    "night": {"if": [{"time": "night"}], "lines": [{"text": "owl.night", "face": "happy"}]},
    "quest": {"if": [{"quest": "missing_hat", "is": "not_started"}], "lines": [{"text": "owl.quest", "face": "sad"}]},
    "always": {"if": [], "lines": [{"text": "owl.always", "face": "neutral"}]}
  }
}`

const missingHatJSON = `{
	"id": "missing_hat",
	"giver": "grandma_hedgehog",
	"title": {"en": "The Missing Hat", "sv": "Den försvunna hatten"},
	"steps": [
		{"type": "goto", "target": "meadow", "icon": "footsteps"},
		{"type": "talk", "npc": "grandma_hedgehog", "icon": "speech"}
	],
	"reward": {"sticker": "hat_hero"}
}`

// hatSession returns a fresh session with the missing_hat quest, not started.
func hatSession(t *testing.T) *session.Session {
	t.Helper()
	def, err := quest.Parse([]byte(missingHatJSON))
	if err != nil {
		t.Fatalf("quest.Parse: %v", err)
	}
	return session.New([]quest.Definition{def}, nil)
}

// at returns conditions for a scene stuck at the given time of day, with s
// answering the quest conditions.
func at(tod critter.TimeOfDay, s *session.Session) conditions {
	return conditions{timeOfDay: func() critter.TimeOfDay { return tod }, quests: s}
}

func TestTalk_ANightGatedNodeIsChosenOnlyAtNight_AndQuestNodesAreAnsweredByTheSession(t *testing.T) {
	d, err := dialogue.Parse([]byte(owlDialogue))
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	tests := []struct {
		name string
		tod  critter.TimeOfDay
		want string
	}{
		{"at night the night node opens", critter.Night, "owl.night"},
		{"by day the night node is skipped for the quest node", critter.Day, "owl.quest"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := hatSession(t)
			r, err := dialogue.Start(d, at(tc.tod, s), s)
			if err != nil {
				t.Fatalf("Start: %v", err)
			}
			if got := r.Line().Text; got != tc.want {
				t.Errorf("first line = %q; want %q", got, tc.want)
			}
		})
	}
}

func TestTalk_AnUnknownTimeOfDayInAConditionIsAnError(t *testing.T) {
	d, err := dialogue.Parse([]byte(`{
  "npc": "mayor_owl",
  "nodes": {
    "noon": {"if": [{"time": "noon"}], "lines": [{"text": "owl.noon", "face": "happy"}]},
    "always": {"if": [], "lines": [{"text": "owl.always", "face": "neutral"}]}
  }
}`))
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	s := hatSession(t)
	_, err = dialogue.Start(d, at(critter.Day, s), s)
	if err == nil {
		t.Fatal("Start with {\"time\": \"noon\"} succeeded; want an error")
	}
	if !strings.Contains(err.Error(), `"noon"`) {
		t.Errorf("Start error = %q; want it to name \"noon\"", err)
	}
}

func TestTalk_AConversationAnswersTimeConditionsFromTheSceneAndQuestConditionsFromTheSession(t *testing.T) {
	def, err := quest.Parse([]byte(`{
	"id": "missing_hat",
	"giver": "mayor_owl",
	"title": {"en": "The Missing Hat", "sv": "Den borttappade hatten"},
	"steps": [{"type": "talk", "npc": "mayor_owl", "icon": "speech"}]
}`))
	if err != nil {
		t.Fatalf("quest.Parse: %v", err)
	}
	play := session.New([]quest.Definition{def}, nil)
	d, err := dialogue.Parse([]byte(owlDialogue))
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	tests := []struct {
		name string
		tod  critter.TimeOfDay
		want string
	}{
		{"at night the night node opens", critter.Night, "owl.night"},
		{"by day the not-started quest node opens", critter.Day, "owl.quest"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			r, err := dialogue.Start(d, talkConditions{time: at(tc.tod, play), session: play}, play)
			if err != nil {
				t.Fatalf("Start: %v", err)
			}
			if got := r.Line().Text; got != tc.want {
				t.Errorf("first line = %q; want %q", got, tc.want)
			}
		})
	}
}
