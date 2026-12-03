package ui_test

import (
	"reflect"
	"slices"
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
	// while the sticker page needs the whole width for a row of five
	// stickers.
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

// fakeSpeaker records what the backpack asks to read aloud. It stands in for
// the browser's speech voices, a process boundary.
type fakeSpeaker struct{ calls []spoken }

type spoken struct {
	lang i18n.Lang
	text string
}

func (s *fakeSpeaker) Speak(lang i18n.Lang, text string) {
	s.calls = append(s.calls, spoken{lang, text})
}

// press runs one backpack tick on the test screen with in.
func press(t *testing.T, b *ui.Backpack, in engine.Input) {
	t.Helper()
	f := engine.Frame{Input: in, DT: 1.0 / 60, ScreenW: screenW, ScreenH: screenH, Unit: unit}
	if err := b.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

// openStickerPage returns a backpack with book, showing its sticker grid.
func openStickerPage(t *testing.T, book *ui.StickerBook) *ui.Backpack {
	t.Helper()
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	b := ui.NewBackpack(font, nil, keys).WithStickers(book, nil)
	press(t, b, tapAt(centre(ui.LayoutTabbedBackpack(screenW, screenH, unit, 0).Tabs[1])))
	return b
}

// tapSticker taps the grid cell of the i-th sticker of the shipped book, one
// per species of critters.json.
func tapSticker(t *testing.T, b *ui.Backpack, i int) {
	t.Helper()
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	cells := ui.LayoutStickerGrid(screenW, screenH, unit, len(species))
	if len(cells) <= i {
		t.Fatalf("only %d sticker cells fit on the screen", len(cells))
	}
	press(t, b, tapAt(centre(cells[i])))
}

// frogCell is the frog's place in the grid: second in critters.json.
const frogCell = 1

func TestBackpack_TappingABefriendedStickerShowsItsDetailsAndReadsItsNameAndFactAloud(t *testing.T) {
	tests := []struct {
		lang      i18n.Lang
		wantName  string
		wantFact  string
		wantSpeak string
	}{
		{i18n.English, "Frog", "Frogs can jump many times their own length.", "Frog. Frogs can jump many times their own length."},
		{i18n.Swedish, "Groda", "Grodor kan hoppa många gånger sin egen längd.", "Groda. Grodor kan hoppa många gånger sin egen längd."},
	}
	for _, tc := range tests {
		t.Run(string(tc.lang), func(t *testing.T) {
			speaker := &fakeSpeaker{}
			b := openStickerPage(t, stickerBook(t, []string{"frog"}, "", tc.lang))
			b.WithSpeaker(speaker)

			tapSticker(t, b, frogCell)

			got, ok := b.Detail()
			if !ok {
				t.Fatal("no sticker view is open after a tap on the frog")
			}
			if got.ID != "frog" || got.Name != tc.wantName || got.Fact != tc.wantFact || got.Habitat != "pond" || got.SnackIcon != "cookie" {
				t.Errorf("Detail = %+v, want the frog with name %q, fact %q, habitat pond and the cookie icon", got, tc.wantName, tc.wantFact)
			}
			if want := []spoken{{tc.lang, tc.wantSpeak}}; !reflect.DeepEqual(speaker.calls, want) {
				t.Errorf("speaker calls = %+v, want %+v", speaker.calls, want)
			}
		})
	}
}

func TestBackpack_ASilhouetteOpensAHintWithHabitatAndSnackButNoNameOrFactAndSpeaksNothing(t *testing.T) {
	speaker := &fakeSpeaker{}
	b := openStickerPage(t, stickerBook(t, nil, "", i18n.English))
	b.WithSpeaker(speaker)

	tapSticker(t, b, frogCell)

	got, ok := b.Detail()
	if !ok {
		t.Fatal("no sticker view is open after a tap on the frog's silhouette")
	}
	want := ui.StickerEntry{ID: "frog", Name: "ui.sticker.unknown", Habitat: "pond", SnackIcon: "cookie"}
	if got != want {
		t.Errorf("Detail = %+v, want %+v", got, want)
	}
	if len(speaker.calls) != 0 {
		t.Errorf("speaker calls = %+v, want none", speaker.calls)
	}
}

func TestBackpack_MenuOrBackReturnsFromAStickerViewToTheGridAndMenuOnTheGridCloses(t *testing.T) {
	back := tapAt(centre(ui.LayoutStickerDetail(screenW, screenH, unit).Back))
	tests := []struct {
		name     string
		unlocked []string
		leave    engine.Input
	}{
		{"menu from a detail view", []string{"frog"}, engine.Input{Menu: true}},
		{"the back button from a detail view", []string{"frog"}, back},
		{"menu from a hint view", nil, engine.Input{Menu: true}},
		{"the back button from a hint view", nil, back},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			// No speaker is given: a detail view opens silently.
			b := openStickerPage(t, stickerBook(t, tc.unlocked, "", i18n.English))
			tapSticker(t, b, frogCell)
			if _, ok := b.Detail(); !ok {
				t.Fatal("no sticker view is open after a tap on the frog")
			}

			press(t, b, tc.leave)

			if _, ok := b.Detail(); ok || b.Done() {
				t.Fatalf("after %s: a view is open = %v, closed = %v; want the grid", tc.name, ok, b.Done())
			}
			if b.Title() != "ui.backpack.stickers" {
				t.Errorf("after %s the title is %q, want the sticker page's", tc.name, b.Title())
			}
			press(t, b, engine.Input{Menu: true})
			if !b.Done() {
				t.Error("menu on the grid did not close the backpack")
			}
		})
	}
}

func TestBackpack_OnlyABefriendedCritterOffersTheCompanionButton_FollowOrStayAsItIsTheCompanionOrNot(t *testing.T) {
	button := tapAt(centre(ui.LayoutStickerDetail(screenW, screenH, unit).Companion))
	tests := []struct {
		name       string
		unlocked   []string
		companion  string
		wantLabel  string
		wantButton bool
		wantChoice []string
	}{
		{"a befriended critter that is not the companion is asked to follow", []string{"frog"}, "", "ui.sticker.follow", true, []string{"frog"}},
		{"the companion is asked to stay home", []string{"frog"}, "frog", "ui.sticker.stay", true, []string{""}},
		{"a critter not befriended yet has no button", nil, "", "", false, nil},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var chosen []string
			b := openStickerPage(t, stickerBook(t, tc.unlocked, tc.companion, i18n.English))
			b.WithChooser(func(id string) { chosen = append(chosen, id) })
			tapSticker(t, b, frogCell)

			label, ok := b.CompanionButton()
			if ok != tc.wantButton || label != tc.wantLabel {
				t.Errorf("CompanionButton = %q, %v; want %q, %v", label, ok, tc.wantLabel, tc.wantButton)
			}
			press(t, b, button)
			if !slices.Equal(chosen, tc.wantChoice) {
				t.Errorf("choices after a tap on the button's place = %q, want %q", chosen, tc.wantChoice)
			}
			if _, ok := b.Detail(); !ok || b.Done() {
				t.Errorf("after a tap on the button's place: a view is open = %v, closed = %v; want the view still open", ok, b.Done())
			}
		})
	}
}
