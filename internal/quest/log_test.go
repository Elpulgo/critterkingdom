package quest_test

import (
	"errors"
	"reflect"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/quest"
)

// afterwards is a closing step so the step under test is not the last one.
var afterwards = quest.Step{Type: quest.Talk, NPC: "afterwards_npc"}

// startedLog returns a Log over defs with the quests in start already started.
func startedLog(t *testing.T, defs []quest.Definition, start ...string) *quest.Log {
	t.Helper()
	l := quest.NewLog(defs)
	for _, id := range start {
		if err := l.Start(id); err != nil {
			t.Fatalf("Start(%q): %v", id, err)
		}
	}
	return l
}

type progress struct {
	step, count, of int
	ok              bool
}

func progressOf(l *quest.Log, id string) progress {
	step, count, of, ok := l.Progress(id)
	return progress{step, count, of, ok}
}

func TestLog_EachStepType_AdvancesOnItsEventAndIgnoresAllOthers(t *testing.T) {
	allKinds := []quest.EventKind{
		quest.TalkedTo, quest.EnteredArea, quest.ItemCollected, quest.ItemDelivered,
		quest.Befriended, quest.HiddenFound, quest.PuzzleSolved, quest.EnemyDefeated,
		quest.RoomCleared,
	}
	tests := []struct {
		name  string
		step  quest.Step
		right quest.Event
	}{
		{"talk", quest.Step{Type: quest.Talk, NPC: "mole"}, quest.Event{Kind: quest.TalkedTo, ID: "mole"}},
		{"goto", quest.Step{Type: quest.GoTo, Target: "meadow"}, quest.Event{Kind: quest.EnteredArea, ID: "meadow"}},
		{"collect", quest.Step{Type: quest.Collect, Item: "berry", Count: 1}, quest.Event{Kind: quest.ItemCollected, ID: "berry"}},
		{"deliver", quest.Step{Type: quest.Deliver, Item: "plank", NPC: "beaver", Count: 1}, quest.Event{Kind: quest.ItemDelivered, ID: "plank", To: "beaver"}},
		{"befriend", quest.Step{Type: quest.Befriend, Critter: "firefly"}, quest.Event{Kind: quest.Befriended, ID: "firefly"}},
		{"find", quest.Step{Type: quest.Find, Target: "lost_key"}, quest.Event{Kind: quest.HiddenFound, ID: "lost_key"}},
		{"puzzle", quest.Step{Type: quest.Puzzle, Room: "mirror_room"}, quest.Event{Kind: quest.PuzzleSolved, ID: "mirror_room"}},
		{"defeat", quest.Step{Type: quest.Defeat, Enemy: "sulky_slime", Count: 1}, quest.Event{Kind: quest.EnemyDefeated, ID: "sulky_slime"}},
		{"clear", quest.Step{Type: quest.Clear, Room: "cellar"}, quest.Event{Kind: quest.RoomCleared, ID: "cellar"}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			defs := []quest.Definition{{ID: "q", Steps: []quest.Step{tc.step, afterwards}}}
			l := startedLog(t, defs, "q")

			// Every other kind, carrying the step's own ids, and the right
			// kind with a wrong id leave the step where it is.
			var wrong []quest.Event
			for _, k := range allKinds {
				if k != tc.right.Kind {
					wrong = append(wrong, quest.Event{Kind: k, ID: tc.right.ID, To: tc.right.To})
				}
			}
			wrongID := tc.right
			wrongID.ID = "something_else"
			wrong = append(wrong, wrongID)
			for _, e := range wrong {
				if got := l.Handle(e); len(got) != 0 {
					t.Errorf("Handle(%+v) = %+v, want no change", e, got)
				}
				if got, want := progressOf(l, "q"), (progress{0, 0, 1, true}); got != want {
					t.Errorf("after %+v Progress = %+v, want %+v", e, got, want)
				}
			}

			got := l.Handle(tc.right)
			want := []quest.Change{{Quest: "q", Kind: quest.StepAdvanced, Step: 1, Count: 0, Of: 1}}
			if !reflect.DeepEqual(got, want) {
				t.Errorf("Handle(%+v) = %+v, want %+v", tc.right, got, want)
			}
			if got, want := progressOf(l, "q"), (progress{1, 0, 1, true}); got != want {
				t.Errorf("Progress = %+v, want %+v", got, want)
			}
		})
	}
}

func TestLog_DeliverStep_NeedsTheRightItemAndTheRightReceiver(t *testing.T) {
	defs := []quest.Definition{{ID: "q", Steps: []quest.Step{
		{Type: quest.Deliver, Item: "plank", NPC: "beaver", Count: 1}, afterwards,
	}}}
	l := startedLog(t, defs, "q")

	for _, e := range []quest.Event{
		{Kind: quest.ItemDelivered, ID: "plank", To: "owl"},
		{Kind: quest.ItemDelivered, ID: "acorn", To: "beaver"},
		{Kind: quest.ItemDelivered, ID: "plank"},
	} {
		if got := l.Handle(e); len(got) != 0 {
			t.Errorf("Handle(%+v) = %+v, want no change", e, got)
		}
	}
	if got, want := progressOf(l, "q"), (progress{0, 0, 1, true}); got != want {
		t.Errorf("Progress = %+v, want %+v", got, want)
	}
}

func TestLog_CountedSteps_CountUpCapAtTheirCountAndTheNextStepStartsAtZero(t *testing.T) {
	tests := []struct {
		name  string
		steps []quest.Step
		event quest.Event
	}{
		{
			name: "collect",
			steps: []quest.Step{
				{Type: quest.Collect, Item: "berry", Count: 5},
				{Type: quest.Collect, Item: "berry", Count: 3},
				{Type: quest.Collect, Item: "berry", Count: 2},
			},
			event: quest.Event{Kind: quest.ItemCollected, ID: "berry"},
		},
		{
			name: "deliver",
			steps: []quest.Step{
				{Type: quest.Deliver, Item: "plank", NPC: "beaver", Count: 5},
				{Type: quest.Deliver, Item: "plank", NPC: "beaver", Count: 3},
				{Type: quest.Deliver, Item: "plank", NPC: "beaver", Count: 2},
			},
			event: quest.Event{Kind: quest.ItemDelivered, ID: "plank", To: "beaver"},
		},
		{
			name: "defeat",
			steps: []quest.Step{
				{Type: quest.Defeat, Enemy: "sulky_slime", Count: 5},
				{Type: quest.Defeat, Enemy: "sulky_slime", Count: 3},
				{Type: quest.Defeat, Enemy: "sulky_slime", Count: 2},
			},
			event: quest.Event{Kind: quest.EnemyDefeated, ID: "sulky_slime"},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			defs := []quest.Definition{{ID: "q", Steps: append(tc.steps, afterwards)}}
			l := startedLog(t, defs, "q")
			n := func(n int) quest.Event { e := tc.event; e.N = n; return e }

			plays := []struct {
				event quest.Event
				want  quest.Change
			}{
				// N of 0 counts as one.
				{n(0), quest.Change{Quest: "q", Kind: quest.Progressed, Step: 0, Count: 1, Of: 5}},
				{n(1), quest.Change{Quest: "q", Kind: quest.Progressed, Step: 0, Count: 2, Of: 5}},
			}
			for _, p := range plays {
				got := l.Handle(p.event)
				if want := []quest.Change{p.want}; !reflect.DeepEqual(got, want) {
					t.Fatalf("Handle(%+v) = %+v, want %+v", p.event, got, want)
				}
			}
			if got, want := progressOf(l, "q"), (progress{0, 2, 5, true}); got != want {
				t.Fatalf("Progress after two = %+v, want %+v", got, want)
			}

			plays = []struct {
				event quest.Event
				want  quest.Change
			}{
				{n(1), quest.Change{Quest: "q", Kind: quest.Progressed, Step: 0, Count: 3, Of: 5}},
				{n(1), quest.Change{Quest: "q", Kind: quest.Progressed, Step: 0, Count: 4, Of: 5}},
				// The fifth finishes the step.
				{n(1), quest.Change{Quest: "q", Kind: quest.StepAdvanced, Step: 1, Count: 0, Of: 3}},
				{n(2), quest.Change{Quest: "q", Kind: quest.Progressed, Step: 1, Count: 2, Of: 3}},
				// One left but five handed in: the step finishes and the
				// extra four do not carry over into the next step.
				{n(5), quest.Change{Quest: "q", Kind: quest.StepAdvanced, Step: 2, Count: 0, Of: 2}},
			}
			for _, p := range plays {
				got := l.Handle(p.event)
				if want := []quest.Change{p.want}; !reflect.DeepEqual(got, want) {
					t.Fatalf("Handle(%+v) = %+v, want %+v", p.event, got, want)
				}
			}
			if got, want := progressOf(l, "q"), (progress{2, 0, 2, true}); got != want {
				t.Errorf("Progress after the oversized events = %+v, want %+v", got, want)
			}
		})
	}
}

func TestLog_EventsOnlyReachTheCurrentStepOfActiveQuests(t *testing.T) {
	defs := []quest.Definition{{ID: "hat", Steps: []quest.Step{
		{Type: quest.GoTo, Target: "meadow"},
		{Type: quest.Collect, Item: "grandmas_hat", Count: 1},
		{Type: quest.Talk, NPC: "grandma_hedgehog"},
	}}}
	l := quest.NewLog(defs)
	meadow := quest.Event{Kind: quest.EnteredArea, ID: "meadow"}
	hat := quest.Event{Kind: quest.ItemCollected, ID: "grandmas_hat"}
	grandma := quest.Event{Kind: quest.TalkedTo, ID: "grandma_hedgehog"}

	if got := l.Handle(meadow); len(got) != 0 {
		t.Errorf("not started: Handle(meadow) = %+v, want no change", got)
	}
	if got := l.Status("hat"); got != quest.NotStarted {
		t.Errorf("not started: Status = %v, want NotStarted", got)
	}

	if err := l.Start("hat"); err != nil {
		t.Fatalf("Start: %v", err)
	}
	for _, e := range []quest.Event{hat, grandma} {
		if got := l.Handle(e); len(got) != 0 {
			t.Errorf("on step 0: Handle(%+v) of a later step = %+v, want no change", e, got)
		}
	}
	if got, want := progressOf(l, "hat"), (progress{0, 0, 1, true}); got != want {
		t.Errorf("on step 0: Progress = %+v, want %+v", got, want)
	}

	if got := l.Handle(meadow); len(got) != 1 || got[0].Kind != quest.StepAdvanced {
		t.Fatalf("Handle(meadow) = %+v, want one StepAdvanced", got)
	}
	for _, e := range []quest.Event{meadow, grandma} {
		if got := l.Handle(e); len(got) != 0 {
			t.Errorf("on step 1: Handle(%+v) of another step = %+v, want no change", e, got)
		}
	}
	if got, want := progressOf(l, "hat"), (progress{1, 0, 1, true}); got != want {
		t.Errorf("on step 1: Progress = %+v, want %+v", got, want)
	}
}

func TestLog_OneEventMovesEveryMatchingQuestByOneStepInDefinitionOrder(t *testing.T) {
	owl := quest.Step{Type: quest.Talk, NPC: "owl"}
	defs := []quest.Definition{
		{ID: "letters", Steps: []quest.Step{owl, owl, afterwards}},
		{ID: "not_yet", Steps: []quest.Step{owl, afterwards}},
		{ID: "stars", Steps: []quest.Step{owl, {Type: quest.Find, Target: "star"}}},
	}
	// Started out of definition order on purpose.
	l := startedLog(t, defs, "stars", "letters")

	got := l.Handle(quest.Event{Kind: quest.TalkedTo, ID: "owl"})
	want := []quest.Change{
		{Quest: "letters", Kind: quest.StepAdvanced, Step: 1, Count: 0, Of: 1},
		{Quest: "stars", Kind: quest.StepAdvanced, Step: 1, Count: 0, Of: 1},
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("Handle(talked to owl) = %+v, want %+v", got, want)
	}
	if got, want := progressOf(l, "letters"), (progress{1, 0, 1, true}); got != want {
		t.Errorf("letters Progress = %+v, want %+v (one step, not two)", got, want)
	}
	if got, want := l.Active(), []string{"letters", "stars"}; !reflect.DeepEqual(got, want) {
		t.Errorf("Active = %v, want %v", got, want)
	}
}

func TestLog_Start_MakesANewQuestActiveAndRejectsUnknownOrActiveQuests(t *testing.T) {
	defs := []quest.Definition{
		{ID: "hat", Steps: []quest.Step{{Type: quest.Collect, Item: "berry", Count: 5}, afterwards}},
		{ID: "pie", Steps: []quest.Step{afterwards}},
	}
	l := quest.NewLog(defs)
	for _, id := range []string{"hat", "pie"} {
		if got := l.Status(id); got != quest.NotStarted {
			t.Errorf("new log: Status(%q) = %v, want NotStarted", id, got)
		}
	}
	if got := l.Active(); len(got) != 0 {
		t.Errorf("new log: Active = %v, want none", got)
	}

	if err := l.Start("hat"); err != nil {
		t.Fatalf("Start(hat): %v", err)
	}
	if got := l.Status("hat"); got != quest.Active {
		t.Errorf("Status(hat) = %v, want Active", got)
	}
	if got, want := progressOf(l, "hat"), (progress{0, 0, 5, true}); got != want {
		t.Errorf("Progress(hat) = %+v, want %+v", got, want)
	}

	l.Handle(quest.Event{Kind: quest.ItemCollected, ID: "berry", N: 2})
	if err := l.Start("hat"); err == nil {
		t.Error("Start of an active quest: want an error")
	}
	if got, want := progressOf(l, "hat"), (progress{0, 2, 5, true}); got != want {
		t.Errorf("Progress(hat) after the second Start = %+v, want %+v", got, want)
	}

	if err := l.Start("no_such_quest"); err == nil {
		t.Error("Start of an unknown quest: want an error")
	}
	if got, want := l.Active(), []string{"hat"}; !reflect.DeepEqual(got, want) {
		t.Errorf("Active = %v, want %v", got, want)
	}
}

func TestLog_PlayingTheMissingHat_CompletesOnTheLastStepWithItsReward(t *testing.T) {
	def, err := quest.Parse([]byte(missingHatJSON))
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	l := startedLog(t, []quest.Definition{def}, "missing_hat")

	plays := []struct {
		event quest.Event
		want  quest.Change
	}{
		{quest.Event{Kind: quest.EnteredArea, ID: "meadow"},
			quest.Change{Quest: "missing_hat", Kind: quest.StepAdvanced, Step: 1, Count: 0, Of: 1}},
		{quest.Event{Kind: quest.ItemCollected, ID: "grandmas_hat"},
			quest.Change{Quest: "missing_hat", Kind: quest.StepAdvanced, Step: 2, Count: 0, Of: 1}},
		{quest.Event{Kind: quest.TalkedTo, ID: "grandma_hedgehog"},
			quest.Change{Quest: "missing_hat", Kind: quest.Completed, Step: 2, Count: 1, Of: 1,
				Reward: quest.Reward{Sticker: "hat_hero", Item: "cookie"}}},
	}
	for _, p := range plays {
		got := l.Handle(p.event)
		if want := []quest.Change{p.want}; !reflect.DeepEqual(got, want) {
			t.Fatalf("Handle(%+v) = %+v, want %+v", p.event, got, want)
		}
	}
	if got := l.Status("missing_hat"); got != quest.Done {
		t.Errorf("Status = %v, want Done", got)
	}
	if got, want := progressOf(l, "missing_hat"), (progress{}); got != want {
		t.Errorf("Progress of a done quest = %+v, want %+v", got, want)
	}
}

func TestLog_DoneQuest_NeverGrantsItsRewardAgain(t *testing.T) {
	grandma := quest.Event{Kind: quest.TalkedTo, ID: "grandma_hedgehog"}
	talkToGrandma := quest.Step{Type: quest.Talk, NPC: "grandma_hedgehog"}
	defs := []quest.Definition{
		{ID: "hat", Steps: []quest.Step{talkToGrandma},
			Reward: quest.Reward{Sticker: "hat_hero", Item: "cookie"}},
		// Still listening to grandma after the hat quest is done, to show
		// the event keeps reaching active quests.
		{ID: "tea", Steps: []quest.Step{talkToGrandma, talkToGrandma, afterwards}},
	}
	l := startedLog(t, defs, "hat")
	if got := l.Handle(grandma); len(got) != 1 || got[0].Kind != quest.Completed {
		t.Fatalf("finishing Handle = %+v, want one Completed", got)
	}
	if err := l.Start("tea"); err != nil {
		t.Fatalf("Start(tea): %v", err)
	}

	later := []struct {
		event quest.Event
		want  []quest.Change
	}{
		{grandma, []quest.Change{{Quest: "tea", Kind: quest.StepAdvanced, Step: 1, Count: 0, Of: 1}}},
		{grandma, []quest.Change{{Quest: "tea", Kind: quest.StepAdvanced, Step: 2, Count: 0, Of: 1}}},
		{quest.Event{Kind: quest.EnteredArea, ID: "meadow"}, nil},
		{quest.Event{Kind: quest.ItemCollected, ID: "grandmas_hat"}, nil},
	}
	for _, p := range later {
		if got := l.Handle(p.event); !reflect.DeepEqual(got, p.want) {
			t.Errorf("after completion: Handle(%+v) = %+v, want %+v", p.event, got, p.want)
		}
	}

	if err := l.Start("hat"); err == nil {
		t.Error("Start of a done quest: want an error")
	}
	if got := l.Status("hat"); got != quest.Done {
		t.Errorf("Status(hat) = %v, want Done", got)
	}
	if got, want := l.Active(), []string{"tea"}; !reflect.DeepEqual(got, want) {
		t.Errorf("Active = %v, want %v", got, want)
	}
	// After the failed restart the finishing event still grants nothing.
	if got := l.Handle(grandma); len(got) != 0 {
		t.Errorf("after the failed restart: Handle(grandma) = %+v, want no change", got)
	}
}

func TestLog_CountedLastStep_CompletesOnlyWhenTheCounterIsFull(t *testing.T) {
	// A quest without a reward: it completes with an empty one.
	defs := []quest.Definition{{ID: "berries", Steps: []quest.Step{
		{Type: quest.Collect, Item: "berry", Count: 3},
	}}}
	l := startedLog(t, defs, "berries")

	got := l.Handle(quest.Event{Kind: quest.ItemCollected, ID: "berry", N: 2})
	want := []quest.Change{{Quest: "berries", Kind: quest.Progressed, Step: 0, Count: 2, Of: 3}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("Handle(2 berries) = %+v, want %+v", got, want)
	}
	if got := l.Status("berries"); got != quest.Active {
		t.Errorf("at 2 of 3: Status = %v, want Active", got)
	}

	got = l.Handle(quest.Event{Kind: quest.ItemCollected, ID: "berry"})
	want = []quest.Change{{Quest: "berries", Kind: quest.Completed, Step: 0, Count: 3, Of: 3}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("Handle(third berry) = %+v, want %+v", got, want)
	}
	if got := l.Status("berries"); got != quest.Done {
		t.Errorf("at 3 of 3: Status = %v, want Done", got)
	}
}

func TestLog_Start_AllowsAtMostOneMainAndTwoSideQuestsActive(t *testing.T) {
	quest1 := func(id string, main bool) quest.Definition {
		return quest.Definition{ID: id, Main: main, Steps: []quest.Step{{Type: quest.Talk, NPC: id + "_npc"}}}
	}
	defs := []quest.Definition{
		quest1("tree", true), quest1("castle", true),
		quest1("hat", false), quest1("pie", false), quest1("kite", false),
	}
	finish := func(id string) quest.Event { return quest.Event{Kind: quest.TalkedTo, ID: id + "_npc"} }
	tests := []struct {
		name   string
		start  []string
		finish []string
		try    string
		// ok: Start succeeds; capped: it fails with ErrTooManyActive.
		ok, capped bool
	}{
		{name: "first side quest", try: "hat", ok: true},
		{name: "second side quest", start: []string{"hat"}, try: "pie", ok: true},
		{name: "third side quest is refused", start: []string{"hat", "pie"}, try: "kite", capped: true},
		{name: "second main quest is refused", start: []string{"tree"}, try: "castle", capped: true},
		{name: "main quest alongside two side quests", start: []string{"hat", "pie"}, try: "tree", ok: true},
		{name: "side quest alongside a main quest", start: []string{"tree", "hat"}, try: "pie", ok: true},
		{name: "a done side quest frees its slot", start: []string{"hat", "pie"}, finish: []string{"hat"}, try: "kite", ok: true},
		{name: "a done main quest frees its slot", start: []string{"tree"}, finish: []string{"tree"}, try: "castle", ok: true},
		{name: "unknown quest", try: "no_such_quest"},
		{name: "active quest", start: []string{"hat"}, try: "hat"},
		{name: "done quest", start: []string{"hat"}, finish: []string{"hat"}, try: "hat"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			l := startedLog(t, defs, tc.start...)
			for _, id := range tc.finish {
				l.Handle(finish(id))
			}
			before := l.Status(tc.try)

			if got := l.CanStart(tc.try); got != tc.ok {
				t.Errorf("CanStart(%q) = %v, want %v", tc.try, got, tc.ok)
			}
			err := l.Start(tc.try)
			if tc.ok {
				if err != nil {
					t.Fatalf("Start(%q): %v", tc.try, err)
				}
				if got := l.Status(tc.try); got != quest.Active {
					t.Errorf("Status(%q) = %v, want Active", tc.try, got)
				}
				return
			}
			if err == nil {
				t.Fatalf("Start(%q): want an error", tc.try)
			}
			if got := errors.Is(err, quest.ErrTooManyActive); got != tc.capped {
				t.Errorf("Start(%q) = %v; errors.Is(ErrTooManyActive) = %v, want %v", tc.try, err, got, tc.capped)
			}
			if got := l.Status(tc.try); got != before {
				t.Errorf("Status(%q) after a refused Start = %v, want %v", tc.try, got, before)
			}
		})
	}
}

// berryPieJSON is the shipped berry_pie quest: a counted collect step, then
// a talk step.
const berryPieJSON = `{
  "id": "berry_pie",
  "giver": "baker_badger",
  "title": {"en": "Berry Pie", "sv": "Bärpaj"},
  "steps": [
    {"type": "collect", "item": "berry", "count": 5, "icon": "berry"},
    {"type": "talk",    "npc": "baker_badger",       "icon": "speech"}
  ],
  "reward": {"sticker": "pie_helper", "item": "cookie"}
}`

func TestLog_Entries_ListEveryQuestInDefinitionOrderWithWhereItStands(t *testing.T) {
	hat, err := quest.Parse([]byte(missingHatJSON))
	if err != nil {
		t.Fatalf("Parse missing_hat: %v", err)
	}
	pie, err := quest.Parse([]byte(berryPieJSON))
	if err != nil {
		t.Fatalf("Parse berry_pie: %v", err)
	}
	tea := quest.Definition{ID: "tea", Steps: []quest.Step{
		{Type: quest.Collect, Item: "leaf", Count: 3}, afterwards,
	}}
	// Definition order differs from status order, so a listing sorted by
	// status would show.
	l := startedLog(t, []quest.Definition{hat, tea, pie}, "missing_hat", "berry_pie")
	for _, e := range []quest.Event{
		{Kind: quest.EnteredArea, ID: "meadow"},
		{Kind: quest.ItemCollected, ID: "grandmas_hat"},
		{Kind: quest.TalkedTo, ID: "grandma_hedgehog"},
		{Kind: quest.ItemCollected, ID: "berry"},
		{Kind: quest.ItemCollected, ID: "berry"},
	} {
		l.Handle(e)
	}

	got := l.Entries()
	want := []quest.Entry{
		// Done: on its last step with the counter full.
		{Definition: hat, Status: quest.Done, Step: 2, Count: 1, Of: 1},
		// Not started: on its first step at zero.
		{Definition: tea, Status: quest.NotStarted, Step: 0, Count: 0, Of: 3},
		// Active on the counted berry step at 2 of 5.
		{Definition: pie, Status: quest.Active, Step: 0, Count: 2, Of: 5},
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("Entries =\n%+v\nwant\n%+v", got, want)
	}
}

func TestLog_Definition_ReturnsTheQuestsDefinitionAndFalseForAnUnknownID(t *testing.T) {
	pie, err := quest.Parse([]byte(berryPieJSON))
	if err != nil {
		t.Fatalf("Parse berry_pie: %v", err)
	}
	l := quest.NewLog([]quest.Definition{pie})

	got, ok := l.Definition("berry_pie")
	if !ok || got.ID != "berry_pie" || got.Title["en"] != "Berry Pie" || got.Reward.Item != "cookie" {
		t.Errorf("Definition(berry_pie) = %+v, %v; want the berry_pie definition, true", got, ok)
	}
	if got, ok := l.Definition("no_such_quest"); ok || !reflect.DeepEqual(got, quest.Definition{}) {
		t.Errorf("Definition(no_such_quest) = %+v, %v; want zero value, false", got, ok)
	}
}

func TestLog_StartHolding_AFirstCollectStepWithCountHeldCountsWhatIsAlreadyHeld(t *testing.T) {
	seeds := func(countHeld bool) quest.Definition {
		return quest.Definition{ID: "tree", Steps: []quest.Step{
			{Type: quest.Collect, Item: "seed", Count: 4, CountHeld: countHeld},
			afterwards,
		}}
	}
	tests := []struct {
		name      string
		countHeld bool
		held      int
		want      progress
		changes   []quest.Change
	}{
		{name: "nothing held starts at zero", countHeld: true, held: 0,
			want: progress{step: 0, count: 0, of: 4, ok: true}},
		{name: "one seed held starts at one of four", countHeld: true, held: 1,
			want:    progress{step: 0, count: 1, of: 4, ok: true},
			changes: []quest.Change{{Quest: "tree", Kind: quest.Progressed, Step: 0, Count: 1, Of: 4}}},
		{name: "more seeds held than needed finish the step", countHeld: true, held: 6,
			want:    progress{step: 1, count: 0, of: 1, ok: true},
			changes: []quest.Change{{Quest: "tree", Kind: quest.StepAdvanced, Step: 1, Count: 0, Of: 1}}},
		{name: "a step without count_held ignores what is held", countHeld: false, held: 3,
			want: progress{step: 0, count: 0, of: 4, ok: true}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			l := quest.NewLog([]quest.Definition{seeds(tc.countHeld)})
			held := func(item string) int {
				if item == "seed" {
					return tc.held
				}
				return 0
			}

			changes, err := l.StartHolding("tree", held)
			if err != nil {
				t.Fatalf("StartHolding: %v", err)
			}
			if got := progressOf(l, "tree"); got != tc.want {
				t.Errorf("progress = %+v; want %+v", got, tc.want)
			}
			if !reflect.DeepEqual(changes, tc.changes) {
				t.Errorf("changes = %+v; want %+v", changes, tc.changes)
			}
		})
	}
}

func TestLog_TalkStepNeedingACompanionAndATime_MovesOnlyWhenBothMatch(t *testing.T) {
	withFireflyAtNight := quest.Step{Type: quest.Talk, NPC: "pip_mouse", Companion: "firefly", Time: "night"}
	plainTalk := quest.Step{Type: quest.Talk, NPC: "pip_mouse"}
	tests := []struct {
		name  string
		step  quest.Step
		event quest.Event
		moves bool
	}{
		{"firefly at night", withFireflyAtNight, quest.Event{Kind: quest.TalkedTo, ID: "pip_mouse", Companion: "firefly", Time: "night"}, true},
		{"another companion at night", withFireflyAtNight, quest.Event{Kind: quest.TalkedTo, ID: "pip_mouse", Companion: "frog", Time: "night"}, false},
		{"no companion at night", withFireflyAtNight, quest.Event{Kind: quest.TalkedTo, ID: "pip_mouse", Time: "night"}, false},
		{"firefly by day", withFireflyAtNight, quest.Event{Kind: quest.TalkedTo, ID: "pip_mouse", Companion: "firefly", Time: "day"}, false},
		{"firefly at an unknown time", withFireflyAtNight, quest.Event{Kind: quest.TalkedTo, ID: "pip_mouse", Companion: "firefly"}, false},
		{"firefly at night to someone else", withFireflyAtNight, quest.Event{Kind: quest.TalkedTo, ID: "mayor_owl", Companion: "firefly", Time: "night"}, false},
		{"plain talk with a companion by day", plainTalk, quest.Event{Kind: quest.TalkedTo, ID: "pip_mouse", Companion: "frog", Time: "day"}, true},
		{"plain talk alone at night", plainTalk, quest.Event{Kind: quest.TalkedTo, ID: "pip_mouse", Time: "night"}, true},
		{"plain talk with nothing known", plainTalk, quest.Event{Kind: quest.TalkedTo, ID: "pip_mouse"}, true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			defs := []quest.Definition{{ID: "q", Steps: []quest.Step{tc.step, afterwards}}}
			l := startedLog(t, defs, "q")

			l.Handle(tc.event)

			want := progress{0, 0, 1, true}
			if tc.moves {
				want = progress{1, 0, 1, true}
			}
			if got := progressOf(l, "q"); got != want {
				t.Errorf("after %+v Progress = %+v, want %+v", tc.event, got, want)
			}
		})
	}
}
