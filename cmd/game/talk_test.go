package main

import (
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/dialogue"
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

// at returns conditions for a scene stuck at the given time of day.
func at(tod critter.TimeOfDay) conditions {
	return conditions{timeOfDay: func() critter.TimeOfDay { return tod }}
}

func TestTalk_ANightGatedNodeIsChosenOnlyAtNight_AndQuestNodesStayDormant(t *testing.T) {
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
		{"by day the night and quest nodes are skipped", critter.Day, "owl.always"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			r, err := dialogue.Start(d, at(tc.tod), noQuests{})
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
	_, err = dialogue.Start(d, at(critter.Day), noQuests{})
	if err == nil {
		t.Fatal("Start with {\"time\": \"noon\"} succeeded; want an error")
	}
	if !strings.Contains(err.Error(), `"noon"`) {
		t.Errorf("Start error = %q; want it to name \"noon\"", err)
	}
}
