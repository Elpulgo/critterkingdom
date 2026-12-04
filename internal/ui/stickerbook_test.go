package ui_test

import (
	"reflect"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/ui"
)

// stickerBook returns the book over the shipped species and items with the
// stickers in unlocked unlocked and companion as the companion.
func stickerBook(t *testing.T, unlocked []string, companion string, lang i18n.Lang) *ui.StickerBook {
	t.Helper()
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	items, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	has := make(map[string]bool, len(unlocked))
	for _, id := range unlocked {
		has[id] = true
	}
	return ui.NewStickerBook(species, func(id string) bool { return has[id] }, companion, items, lang)
}

func TestStickerBook_ProgressCountsBefriendedSpeciesOnly_QuestAndBossStickersNeitherShowNorCount(t *testing.T) {
	tests := []struct {
		name     string
		unlocked []string
	}{
		{"species stickers only", []string{"frog", "snail"}},
		{"with quest and boss stickers", []string{"frog", "snail", "hat_hero", "pie_helper", "grumbling_grub"}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			book := stickerBook(t, tc.unlocked, "", i18n.English)

			if got := book.Progress(); got != "2/15" {
				t.Errorf("Progress() = %q, want %q", got, "2/15")
			}
			var ids []string
			var unlocked []string
			for _, e := range book.Entries() {
				ids = append(ids, e.ID)
				if e.Unlocked {
					unlocked = append(unlocked, e.ID)
				}
			}
			if want := []string{"firefly", "frog", "snail", "bird", "squirrel", "butterfly", "ladybug", "dragonfly", "caterpillar", "fawn", "raccoon", "turtle", "seal", "bat", "mole"}; !reflect.DeepEqual(ids, want) {
				t.Errorf("entry ids = %v, want %v", ids, want)
			}
			if want := []string{"frog", "snail"}; !reflect.DeepEqual(unlocked, want) {
				t.Errorf("unlocked entries = %v, want %v", unlocked, want)
			}
		})
	}
}

func TestStickerBook_EntryTextsAreInTheAskedLanguage_FallingBackToIDAndNoFact(t *testing.T) {
	tests := []struct {
		name string
		lang i18n.Lang
		want ui.StickerEntry
	}{
		{"swedish", i18n.Swedish, ui.StickerEntry{
			ID: "frog", Name: "Groda", Habitat: "pond", SnackIcon: "cookie", SnackName: "Kaka",
			Fact: "Grodor kan hoppa många gånger sin egen längd.", Unlocked: true, Companion: true,
		}},
		{"english", i18n.English, ui.StickerEntry{
			ID: "frog", Name: "Frog", Habitat: "pond", SnackIcon: "cookie", SnackName: "Cookie",
			Fact: "Frogs can jump many times their own length.", Unlocked: true, Companion: true,
		}},
		{"language with no texts", i18n.Lang("de"), ui.StickerEntry{
			ID: "frog", Name: "frog", Habitat: "pond", SnackIcon: "cookie", SnackName: "cookie",
			Fact: "", Unlocked: true, Companion: true,
		}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			book := stickerBook(t, []string{"frog"}, "frog", tc.lang)

			if got := book.Entries()[1]; got != tc.want {
				t.Errorf("frog entry = %+v, want %+v", got, tc.want)
			}
		})
	}
}
