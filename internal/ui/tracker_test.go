package ui_test

import (
	"reflect"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/ui"
)

func TestTrackerRows_ShowTheCurrentStepOfEachActiveQuest(t *testing.T) {
	collect := func(item string, n int) quest.Event {
		return quest.Event{Kind: quest.ItemCollected, ID: item, N: n}
	}
	tests := []struct {
		name string
		// main marks these shipped quests as main quests.
		main   []string
		start  []string
		events []quest.Event
		want   []ui.TrackerRow
	}{
		{
			name:   "a counted step shows its icon and counter",
			start:  []string{"berry_pie"},
			events: []quest.Event{collect("berry", 2)},
			want:   []ui.TrackerRow{{Quest: "berry_pie", Icon: "berry", Counter: "2/5"}},
		},
		{
			name:   "a talk step shows the speech icon and no counter",
			start:  []string{"berry_pie"},
			events: []quest.Event{collect("berry", 5)},
			want:   []ui.TrackerRow{{Quest: "berry_pie", Icon: "speech"}},
		},
		{
			name:  "a not-started quest has no row",
			start: []string{"missing_hat"},
			want:  []ui.TrackerRow{{Quest: "missing_hat", Icon: "footsteps"}},
		},
		{
			name:  "a done quest has no row",
			start: []string{"missing_hat", "berry_pie"},
			events: []quest.Event{
				{Kind: quest.EnteredArea, ID: "meadow"},
				collect("grandmas_hat", 1),
				{Kind: quest.TalkedTo, ID: "grandma_hedgehog"},
			},
			want: []ui.TrackerRow{{Quest: "berry_pie", Icon: "berry", Counter: "0/5"}},
		},
		{
			name:  "side quests follow definition order",
			start: []string{"missing_hat", "berry_pie"},
			want: []ui.TrackerRow{
				{Quest: "berry_pie", Icon: "berry", Counter: "0/5"},
				{Quest: "missing_hat", Icon: "footsteps"},
			},
		},
		{
			name:  "a main quest sorts first",
			main:  []string{"missing_hat"},
			start: []string{"berry_pie", "missing_hat"},
			want: []ui.TrackerRow{
				{Quest: "missing_hat", Icon: "footsteps"},
				{Quest: "berry_pie", Icon: "berry", Counter: "0/5"},
			},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			defs, err := assets.LoadQuests()
			if err != nil {
				t.Fatalf("LoadQuests: %v", err)
			}
			for i := range defs {
				for _, id := range tc.main {
					if defs[i].ID == id {
						defs[i].Main = true
					}
				}
			}
			log := quest.NewLog(defs)
			for _, id := range tc.start {
				if err := log.Start(id); err != nil {
					t.Fatalf("Start(%q): %v", id, err)
				}
			}
			for _, e := range tc.events {
				log.Handle(e)
			}

			if got := ui.TrackerRows(log.Entries()); !reflect.DeepEqual(got, tc.want) {
				t.Errorf("TrackerRows = %+v, want %+v", got, tc.want)
			}
		})
	}
}
