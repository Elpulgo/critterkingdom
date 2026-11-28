package quest_test

import (
	"reflect"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/quest"
)

func TestBus_PlayingTheMissingHatThroughTheBus_CompletesItStepByStep(t *testing.T) {
	def, err := quest.Parse([]byte(missingHatJSON))
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	l := startedLog(t, []quest.Definition{def}, "missing_hat")
	bus := quest.NewBus()
	var changes []quest.Change
	l.Listen(bus, func(c quest.Change) { changes = append(changes, c) })
	// A subscriber added after the log runs after it, so it already sees the
	// log moved by the event.
	var seen []progress
	bus.Subscribe(func(quest.Event) { seen = append(seen, progressOf(l, "missing_hat")) })

	plays := []struct {
		event quest.Event
		want  []quest.Change
		after progress
	}{
		{quest.Event{Kind: quest.EnteredArea, ID: "meadow"},
			[]quest.Change{{Quest: "missing_hat", Kind: quest.StepAdvanced, Step: 1, Count: 0, Of: 1}},
			progress{1, 0, 1, true}},
		{quest.Event{Kind: quest.ItemCollected, ID: "grandmas_hat"},
			[]quest.Change{{Quest: "missing_hat", Kind: quest.StepAdvanced, Step: 2, Count: 0, Of: 1}},
			progress{2, 0, 1, true}},
		{quest.Event{Kind: quest.TalkedTo, ID: "grandma_hedgehog"},
			[]quest.Change{{Quest: "missing_hat", Kind: quest.Completed, Step: 2, Count: 1, Of: 1,
				Reward: quest.Reward{Sticker: "hat_hero", Item: "cookie"}}},
			progress{}},
	}
	for i, p := range plays {
		changes = nil
		bus.Publish(p.event)
		if !reflect.DeepEqual(changes, p.want) {
			t.Fatalf("Publish(%+v): changes = %+v, want %+v", p.event, changes, p.want)
		}
		if got := seen[i]; got != p.after {
			t.Fatalf("Publish(%+v): later subscriber saw progress %+v, want %+v", p.event, got, p.after)
		}
	}
	if got := l.Status("missing_hat"); got != quest.Done {
		t.Errorf("Status = %v, want Done", got)
	}
}

func TestBus_EventForALaterStepPublishedEarly_MovesNothing(t *testing.T) {
	def, err := quest.Parse([]byte(missingHatJSON))
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	l := startedLog(t, []quest.Definition{def}, "missing_hat")
	bus := quest.NewBus()
	var changes []quest.Change
	l.Listen(bus, func(c quest.Change) { changes = append(changes, c) })

	bus.Publish(quest.Event{Kind: quest.ItemCollected, ID: "grandmas_hat"})
	bus.Publish(quest.Event{Kind: quest.TalkedTo, ID: "grandma_hedgehog"})

	if len(changes) != 0 {
		t.Errorf("changes = %+v, want none", changes)
	}
	if got, want := progressOf(l, "missing_hat"), (progress{0, 0, 1, true}); got != want {
		t.Errorf("Progress = %+v, want %+v (still on the goto step)", got, want)
	}
}

func TestBus_LogListeningWithoutAChangeSink_StillMoves(t *testing.T) {
	def, err := quest.Parse([]byte(missingHatJSON))
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	l := startedLog(t, []quest.Definition{def}, "missing_hat")
	bus := quest.NewBus()
	l.Listen(bus, nil)

	bus.Publish(quest.Event{Kind: quest.EnteredArea, ID: "meadow"})

	if got, want := progressOf(l, "missing_hat"), (progress{1, 0, 1, true}); got != want {
		t.Errorf("Progress = %+v, want %+v", got, want)
	}
}
