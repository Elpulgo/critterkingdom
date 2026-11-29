package ui_test

import (
	"math/rand/v2"
	"reflect"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/ui"
)

// celebrate returns the celebration of the shipped quest id, changed by
// edit when it is not nil.
func celebrate(t *testing.T, id string, edit func(*quest.Definition)) *ui.Celebration {
	t.Helper()
	defs, err := assets.LoadQuests()
	if err != nil {
		t.Fatalf("LoadQuests: %v", err)
	}
	def, ok := quest.NewLog(defs).Definition(id)
	if !ok {
		t.Fatalf("no quest %q", id)
	}
	if edit != nil {
		edit(&def)
	}
	items, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	return ui.NewCelebration(font, def, items, i18n.English, rand.New(rand.NewPCG(1, 2)), keys)
}

func TestCelebration_IgnoresTapsForItsFirstMomentThenTapOrPawClosesIt(t *testing.T) {
	const tick = 1.0 / 60
	tap := engine.Input{Tap: true}
	tests := []struct {
		name string
		// wait is how many ticks without input run before the press.
		wait int
		in   engine.Input
		want bool
	}{
		{"a tap right away", 0, tap, false},
		{"a tap at 0.3 s", 18, tap, false},
		{"paw at 0.3 s", 18, engine.Input{Paw: true}, false},
		{"a tap after 0.6 s", 39, tap, true},
		{"paw after 0.6 s", 39, engine.Input{Paw: true}, true},
		{"menu after 0.6 s", 39, engine.Input{Menu: true}, false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			c := celebrate(t, "berry_pie", nil)
			update := func(in engine.Input) {
				t.Helper()
				f := engine.Frame{Input: in, DT: tick, ScreenW: screenW, ScreenH: screenH, Unit: unit}
				if err := c.Update(f); err != nil {
					t.Fatalf("Update: %v", err)
				}
			}
			for range tc.wait {
				update(engine.Input{})
			}

			update(tc.in)

			if got := c.Done(); got != tc.want {
				t.Errorf("Done after %s = %v, want %v", tc.name, got, tc.want)
			}
		})
	}
}

func TestCelebration_ShowsAPictureOfEachPartOfTheReward(t *testing.T) {
	tests := []struct {
		name string
		edit func(*quest.Definition)
		want []string
	}{
		{"berry pie gives a cookie and a sticker", nil, []string{"cookie", "sticker"}},
		{"a reward with only a sticker shows only the sticker", func(d *quest.Definition) { d.Reward.Item = "" }, []string{"sticker"}},
		{"the item shows its catalog icon", func(d *quest.Definition) { d.Reward.Item = "grandmas_hat" }, []string{"hat", "sticker"}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			c := celebrate(t, "berry_pie", tc.edit)

			if got := c.RewardIcons(); !reflect.DeepEqual(got, tc.want) {
				t.Errorf("RewardIcons = %q, want %q", got, tc.want)
			}
		})
	}
}
