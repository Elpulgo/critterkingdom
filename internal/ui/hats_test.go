package ui_test

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/ui"
)

// hatTab is the hat page's tab: the third.
const hatTab = 2

func TestBackpack_TheThreeTabsSwitchBetweenTheQuestStickerAndHatPagesWithoutClosingIt(t *testing.T) {
	const quests, stickers, hats = 0, 1, hatTab
	tests := []struct {
		name string
		taps []int
		want string
	}{
		{"a tap on the hats tab shows the hat page", []int{hats}, "ui.backpack.hats"},
		{"a tap on the quests tab leaves the hat page for the quest page", []int{hats, quests}, "ui.backpack.quests"},
		{"a tap on the stickers tab leaves the hat page for the sticker page", []int{hats, stickers}, "ui.backpack.stickers"},
		{"a tap on the hats tab leaves the sticker page for the hat page", []int{stickers, hats}, "ui.backpack.hats"},
	}
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	l := ui.LayoutTabbedBackpack(screenW, screenH, unit, 0)
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b := ui.NewBackpack(font, nil, keys).
				WithStickers(stickerBook(t, []string{"frog"}, "", i18n.English), nil).
				WithHats([]ui.HatEntry{{ID: "glow_hat"}}, nil, func(string) {})

			for _, tab := range tc.taps {
				press(t, b, tapAt(centre(l.Tabs[tab])))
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

func TestBackpack_TappingAHeldHatWearsItAndTappingTheWornHatTakesItOff(t *testing.T) {
	held := func(worn string) []ui.HatEntry {
		hats := []ui.HatEntry{{ID: "grandmas_hat"}, {ID: "glow_hat"}, {ID: "leaf_crown"}}
		for i := range hats {
			hats[i].Worn = hats[i].ID == worn
		}
		return hats
	}
	tests := []struct {
		name      string
		hats      []ui.HatEntry
		tap       int
		wantWear  []string
		wantShown []ui.HatEntry
	}{
		{"a hat tapped bare-headed is worn", held(""), 1, []string{"glow_hat"}, held("glow_hat")},
		{"a hat tapped while another is worn replaces it", held("leaf_crown"), 1, []string{"glow_hat"}, held("glow_hat")},
		{"the worn hat tapped is taken off", held("glow_hat"), 1, []string{""}, held("")},
		{"a tap where a hat would be on an empty page does nothing", nil, 0, nil, nil},
	}
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	// The grid of three hats; with none, a tap on its first cell is a tap
	// on the empty page.
	cells := ui.LayoutHatGrid(screenW, screenH, unit, 3)
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var worn []string
			b := ui.NewBackpack(font, nil, keys).
				WithStickers(stickerBook(t, nil, "", i18n.English), nil).
				WithHats(tc.hats, nil, func(id string) { worn = append(worn, id) })
			press(t, b, tapAt(centre(ui.LayoutTabbedBackpack(screenW, screenH, unit, 0).Tabs[hatTab])))

			press(t, b, tapAt(centre(cells[tc.tap])))

			if !slices.Equal(worn, tc.wantWear) {
				t.Errorf("wear calls = %q, want %q", worn, tc.wantWear)
			}
			if got := b.Hats(); !slices.Equal(got, tc.wantShown) {
				t.Errorf("Hats = %+v, want %+v", got, tc.wantShown)
			}
			if b.Done() || b.Title() != "ui.backpack.hats" {
				t.Errorf("after the tap: closed = %v, title = %q; want the hat page still open", b.Done(), b.Title())
			}
		})
	}
}
