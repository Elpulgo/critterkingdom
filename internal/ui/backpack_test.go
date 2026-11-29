package ui_test

import (
	"reflect"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/ui"
)

// questLog returns the log of the shipped quests with start started and
// events handled, in that order.
func questLog(t *testing.T, start []string, events []quest.Event) *quest.Log {
	t.Helper()
	defs, err := assets.LoadQuests()
	if err != nil {
		t.Fatalf("LoadQuests: %v", err)
	}
	log := quest.NewLog(defs)
	for _, id := range start {
		if err := log.Start(id); err != nil {
			t.Fatalf("Start(%q): %v", id, err)
		}
	}
	for _, e := range events {
		log.Handle(e)
	}
	return log
}

func TestQuestPageRows_ListStartedQuestsWithTheirStepsCheckedOff(t *testing.T) {
	hatStep2 := []quest.Event{{Kind: quest.EnteredArea, ID: "meadow"}}
	pieDone := []quest.Event{
		{Kind: quest.ItemCollected, ID: "berry", N: 5},
		{Kind: quest.TalkedTo, ID: "baker_badger"},
	}
	hatRow := ui.QuestPageRow{Quest: "missing_hat", Title: "The Missing Hat", Steps: []ui.QuestPageStep{
		{Icon: "footsteps", Done: true}, {Icon: "hat"}, {Icon: "speech"},
	}}
	tests := []struct {
		name   string
		lang   i18n.Lang
		start  []string
		events []quest.Event
		want   []ui.QuestPageRow
	}{
		{
			name:   "a quest on its second step has its first picture checked and a not-started quest has no row",
			lang:   i18n.English,
			start:  []string{"missing_hat"},
			events: hatStep2,
			want:   []ui.QuestPageRow{hatRow},
		},
		{
			name:   "a done quest has every step and the row checked and sorts after active ones",
			lang:   i18n.English,
			start:  []string{"berry_pie", "missing_hat"},
			events: append(append([]quest.Event{}, pieDone...), hatStep2...),
			want: []ui.QuestPageRow{
				hatRow,
				{Quest: "berry_pie", Title: "Berry Pie", Done: true, Steps: []ui.QuestPageStep{
					{Icon: "berry", Done: true}, {Icon: "speech", Done: true},
				}},
			},
		},
		{
			name:  "titles are in the page's language",
			lang:  i18n.Swedish,
			start: []string{"berry_pie"},
			want: []ui.QuestPageRow{
				{Quest: "berry_pie", Title: "Bärpaj", Steps: []ui.QuestPageStep{{Icon: "berry"}, {Icon: "speech"}}},
			},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			log := questLog(t, tc.start, tc.events)

			if got := ui.QuestPageRows(log.Entries(), tc.lang); !reflect.DeepEqual(got, tc.want) {
				t.Errorf("QuestPageRows =\n%+v\nwant\n%+v", got, tc.want)
			}
		})
	}
}

func TestBackpack_ClosesOnMenuTheCloseButtonOrATapOutsideButNotATapInside(t *testing.T) {
	log := questLog(t, []string{"berry_pie", "missing_hat"}, nil)
	rows := ui.QuestPageRows(log.Entries(), i18n.English)
	l := ui.LayoutBackpack(screenW, screenH, unit, len(rows))
	centre := func(r geom.Rect) geom.Vec { return r.Min.Add(r.Max).Scale(0.5) }
	if len(l.Rows) == 0 {
		t.Fatal("no quest row fits on the screen")
	}

	tests := []struct {
		name string
		in   engine.Input
		want bool
	}{
		// A tick without a tap has TapAt at the origin, outside the panel.
		{"a tick without input", engine.Input{}, false},
		{"a tap on a quest row", tapAt(centre(l.Rows[0])), false},
		{"a tap on the page title", tapAt(centre(l.Title)), false},
		{"menu", engine.Input{Menu: true}, true},
		{"a tap on the close button", tapAt(centre(l.Close)), true},
		{"a tap outside the panel", tapAt(geom.Vec{X: l.Panel.Min.X - 2, Y: centre(l.Panel).Y}), true},
	}
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b := ui.NewBackpack(font, rows, keys)

			f := engine.Frame{Input: tc.in, DT: 1.0 / 60, ScreenW: screenW, ScreenH: screenH, Unit: unit}
			if err := b.Update(f); err != nil {
				t.Fatalf("Update: %v", err)
			}

			if got := b.Done(); got != tc.want {
				t.Errorf("Done after %s = %v, want %v", tc.name, got, tc.want)
			}
		})
	}
}

func TestBackpack_TheTabsSwitchBetweenTheQuestAndStickerPagesWithoutClosingIt(t *testing.T) {
	const quests, stickers = 0, 1
	tests := []struct {
		name     string
		withBook bool
		taps     []int
		want     string
	}{
		{"it opens on the quest page", true, nil, "ui.backpack.quests"},
		{"a tap on the stickers tab shows the sticker page", true, []int{stickers}, "ui.backpack.stickers"},
		{"a tap on the quests tab goes back to the quest page", true, []int{stickers, quests}, "ui.backpack.quests"},
		{"without a sticker book a tap where the stickers tab would be keeps the quest page", false, []int{stickers}, "ui.backpack.quests"},
	}
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	l := ui.LayoutTabbedBackpack(screenW, screenH, unit, 0)
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b := ui.NewBackpack(font, nil, keys)
			if tc.withBook {
				b.WithStickers(stickerBook(t, []string{"frog"}, "", i18n.English), nil)
			}

			for _, tab := range tc.taps {
				at := l.Tabs[tab].Min.Add(l.Tabs[tab].Max).Scale(0.5)
				f := engine.Frame{Input: tapAt(at), DT: 1.0 / 60, ScreenW: screenW, ScreenH: screenH, Unit: unit}
				if err := b.Update(f); err != nil {
					t.Fatalf("Update: %v", err)
				}
				if b.Done() {
					t.Fatalf("the backpack closed on a tap on tab %d", tab)
				}
			}

			if got := b.Title(); got != tc.want {
				t.Errorf("Title = %q, want %q", got, tc.want)
			}
		})
	}
}

func TestBackpack_OnTheSmallestScreenOnlyTheStickerPageWidensThePanelToTheScreenEdge(t *testing.T) {
	// 320 by 180 CSS pixels: the quest-only panel keeps its 12 px margin,
	// while the sticker page needs the whole width for five stickers.
	const w, h = 320, 180
	edge := geom.Vec{X: 6, Y: 90}
	tests := []struct {
		name     string
		withBook bool
		want     bool
	}{
		{"without a sticker book a tap in the margin closes the backpack", false, true},
		{"with a sticker book the panel reaches the edge, so the tap stays inside", true, false},
	}
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b := ui.NewBackpack(font, nil, keys)
			if tc.withBook {
				b.WithStickers(stickerBook(t, []string{"frog"}, "", i18n.English), nil)
			}

			f := engine.Frame{Input: tapAt(edge), DT: 1.0 / 60, ScreenW: w, ScreenH: h, Unit: 1}
			if err := b.Update(f); err != nil {
				t.Fatalf("Update: %v", err)
			}

			if got := b.Done(); got != tc.want {
				t.Errorf("Done after a tap at %v = %v, want %v", edge, got, tc.want)
			}
		})
	}
}
