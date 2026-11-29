package main

import (
	"errors"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/save"
)

func TestStartLanguage_StartOptionBeatsSavedLanguageWhichBeatsSwedish(t *testing.T) {
	tests := []struct {
		name          string
		option, saved string
		want          i18n.Lang
		wantErr       bool
	}{
		{name: "start option beats the saved language", option: "sv", saved: "en", want: i18n.Swedish},
		{name: "start option with nothing saved", option: "en", saved: "", want: i18n.English},
		{name: "saved language beats the default", option: "", saved: "en", want: i18n.English},
		{name: "nothing given or saved starts in Swedish", option: "", saved: "", want: i18n.Swedish},
		{name: "unknown saved language keeps Swedish", option: "", saved: "de", want: i18n.Swedish},
		{name: "unknown start option falls back to the saved language", option: "fi", saved: "en", want: i18n.English, wantErr: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := startLanguage(tc.option, tc.saved)
			if got != tc.want {
				t.Errorf("startLanguage(%q, %q) = %q, want %q", tc.option, tc.saved, got, tc.want)
			}
			if (err != nil) != tc.wantErr {
				t.Errorf("startLanguage(%q, %q) error = %v, want error %v", tc.option, tc.saved, err, tc.wantErr)
			}
		})
	}
}

func TestOpenStore_StoreThatCannotBeOpened_StartsWithThreeEmptySlots(t *testing.T) {
	store := openStore(func() (save.Store, error) {
		return nil, errors.New("default save store: window.localStorage is unavailable")
	})
	for _, slot := range save.ReadSlots(store) {
		if slot.State != save.SlotEmpty {
			t.Errorf("slot %d state = %v, want empty", slot.Number, slot.State)
		}
	}
	// The title writes a new critter to its slot before the world starts,
	// so the fallback store must take that write.
	want := save.Critter{Name: "Luna", Species: "bunny", Colour: "pink"}
	if err := save.Write(store, "slot2", save.SaveGame{Critter: want}); err != nil {
		t.Fatalf("write slot 2 to the fallback store: %v", err)
	}
	if got := save.ReadSlots(store)[1]; got.State != save.SlotFilled || got.Critter != want {
		t.Errorf("slot 2 after writing = %+v, want filled with %+v", got, want)
	}
}
