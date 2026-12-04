package ui_test

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/ui"
)

// wallStickers are the picker's choices in the tests: the frog and the
// snail earned, the bird not yet.
var wallStickers = []ui.StickerChoice{{ID: "frog", Unlocked: true}, {ID: "bird"}, {ID: "snail", Unlocked: true}}

// newStickerPicker returns the picker for a slot holding current, offering
// wallStickers, and the ids its choose has been told so far.
func newStickerPicker(t *testing.T, current string) (*ui.StickerPicker, *[]string) {
	t.Helper()
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	chosen := new([]string)
	p := ui.NewStickerPicker(font, wallStickers, nil, current, func(id string) { *chosen = append(*chosen, id) }, keys)
	return p, chosen
}

// stepStickerPicker runs one picker tick on the test screen with in.
func stepStickerPicker(t *testing.T, p *ui.StickerPicker, in engine.Input) {
	t.Helper()
	f := engine.Frame{Input: in, DT: 1.0 / 60, ScreenW: screenW, ScreenH: screenH, Unit: unit}
	if err := p.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

func TestStickerPicker_AnUnlockedStickerCanBeChosenALockedOneCannot(t *testing.T) {
	tests := []struct {
		name       string
		tap        int
		wantChosen []string
		wantDone   bool
	}{
		{"a tap on the unlocked frog puts it up and closes", 0, []string{"frog"}, true},
		{"a tap on the unlocked snail puts it up and closes", 2, []string{"snail"}, true},
		{"a tap on the locked bird's silhouette does nothing", 1, nil, false},
	}
	cells := ui.LayoutStickerPicker(screenW, screenH, unit, len(wallStickers)).Stickers
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			p, chosen := newStickerPicker(t, "")

			stepStickerPicker(t, p, tapAt(centre(cells[tc.tap])))

			if !slices.Equal(*chosen, tc.wantChosen) {
				t.Errorf("choose calls = %q, want %q", *chosen, tc.wantChosen)
			}
			if p.Done() != tc.wantDone {
				t.Errorf("Done = %v, want %v", p.Done(), tc.wantDone)
			}
		})
	}
}

func TestStickerPicker_TakingDownIsOfferedOnlyForASlotThatHoldsASticker(t *testing.T) {
	tests := []struct {
		name       string
		current    string
		wantButton bool
		wantChosen []string
		wantDone   bool
	}{
		{"a slot with the frog offers take down, and a tap on it takes the frog down", "frog", true, []string{""}, true},
		{"an empty slot offers no take down, and a tap where it would be does nothing", "", false, nil, false},
	}
	l := ui.LayoutStickerPicker(screenW, screenH, unit, len(wallStickers))
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			p, chosen := newStickerPicker(t, tc.current)

			label, ok := p.TakeDownButton()
			if ok != tc.wantButton || (ok && label != "ui.wall.takedown") {
				t.Errorf("TakeDownButton = %q, %v; want the button shown = %v", label, ok, tc.wantButton)
			}

			stepStickerPicker(t, p, tapAt(centre(l.TakeDown)))

			if !slices.Equal(*chosen, tc.wantChosen) {
				t.Errorf("choose calls = %q, want %q", *chosen, tc.wantChosen)
			}
			if p.Done() != tc.wantDone {
				t.Errorf("Done = %v, want %v", p.Done(), tc.wantDone)
			}
		})
	}
}

func TestStickerPicker_ClosingThePickerChoosesNothing(t *testing.T) {
	l := ui.LayoutStickerPicker(screenW, screenH, unit, len(wallStickers))
	tests := []struct {
		name string
		in   engine.Input
	}{
		{"menu", engine.Input{Menu: true}},
		{"a tap on the close button", tapAt(centre(l.Close))},
		{"a tap outside the panel", tapAt(geom.Vec{X: l.Panel.Min.X - 2, Y: centre(l.Panel).Y})},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			p, chosen := newStickerPicker(t, "frog")

			stepStickerPicker(t, p, tc.in)

			if !p.Done() {
				t.Errorf("Done after %s = false, want the picker closed", tc.name)
			}
			if len(*chosen) != 0 {
				t.Errorf("choose calls after %s = %q, want none", tc.name, *chosen)
			}
		})
	}
}

func TestLayoutStickerPicker_EveryShippedStickerAndTheButtonsAreFingerSizedTargetsInsideThePanel(t *testing.T) {
	// The first cases hold six stickers: bird, firefly, frog, snail,
	// squirrel and tree_waker. The last hold all sixteen shipped ones: one
	// per critter species and tree_waker.
	cases := []struct {
		name       string
		cssW, cssH float64
		unit       float64
		stickers   int
	}{
		{"smallest screen at unit 1", 320, 180, 1, 6},
		{"smallest screen at unit 2", 320, 180, 2, 6},
		{"phone at unit 1", 568, 320, 1, 6},
		{"tablet at unit 2", 1024, 768, 2, 6},
		{"all 16 shipped stickers on a phone at unit 1", 568, 320, 1, 16},
		{"all 16 shipped stickers on a phone at unit 2", 568, 320, 2, 16},
		{"all 16 shipped stickers on a tablet at unit 1", 1024, 768, 1, 16},
		{"all 16 shipped stickers on a tablet at unit 2", 1024, 768, 2, 16},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			screenW, screenH := tc.cssW*tc.unit, tc.cssH*tc.unit
			least := 64 * tc.unit

			l := ui.LayoutStickerPicker(screenW, screenH, tc.unit, tc.stickers)

			if len(l.Stickers) != tc.stickers {
				t.Fatalf("got %d cells, want %d", len(l.Stickers), tc.stickers)
			}
			buttons := []geom.Rect{l.Close, l.TakeDown}
			for i, r := range append(slices.Clone(buttons), l.Stickers...) {
				if w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y; w < least || h < least {
					t.Errorf("target %d is %.0fx%.0f screen px, want at least %.0f each way", i, w, h, least)
				}
				if r.Min.X < l.Panel.Min.X || r.Min.Y < l.Panel.Min.Y || r.Max.X > l.Panel.Max.X || r.Max.Y > l.Panel.Max.Y {
					t.Errorf("target %d at %v is outside the panel %v", i, r, l.Panel)
				}
				if l.Panel.Min.X < 0 || l.Panel.Min.Y < 0 || l.Panel.Max.X > screenW || l.Panel.Max.Y > screenH {
					t.Fatalf("panel %v is off the %.0fx%.0f screen", l.Panel, screenW, screenH)
				}
			}
			for i, c := range l.Stickers {
				for _, b := range buttons {
					if overlaps(c, b) {
						t.Errorf("cell %d at %v overlaps the button at %v", i, c, b)
					}
				}
			}
			if overlaps(l.Close, l.TakeDown) {
				t.Errorf("the close button %v overlaps the take-down button %v", l.Close, l.TakeDown)
			}
		})
	}
}

// overlaps reports whether a and b share more than an edge.
func overlaps(a, b geom.Rect) bool {
	return a.Min.X < b.Max.X && b.Min.X < a.Max.X && a.Min.Y < b.Max.Y && b.Min.Y < a.Max.Y
}
