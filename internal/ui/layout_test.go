package ui_test

import (
	"testing"

	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/ui"
)

func TestLayoutDialogue_ChoiceButtonsAreBigTouchTargetsOnScreenAndApart(t *testing.T) {
	cases := []struct {
		name       string
		cssW, cssH float64
		unit       float64
	}{
		{"phone at unit 1", 568, 320, 1},
		{"phone at unit 2", 568, 320, 2},
		{"tablet at unit 1", 1024, 768, 1},
		{"tablet at unit 2", 1024, 768, 2},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			screenW, screenH := tc.cssW*tc.unit, tc.cssH*tc.unit
			least := 64 * tc.unit

			l := ui.LayoutDialogue(screenW, screenH, tc.unit, 2)

			if len(l.Choices) != 2 {
				t.Fatalf("got %d choice buttons, want 2", len(l.Choices))
			}
			for i, r := range l.Choices {
				if w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y; w < least || h < least {
					t.Errorf("button %d is %.0fx%.0f screen px, want at least %.0f each way", i, w, h, least)
				}
				if r.Min.X < 0 || r.Min.Y < 0 || r.Max.X > screenW || r.Max.Y > screenH {
					t.Errorf("button %d at %v is off the %.0fx%.0f screen", i, r, screenW, screenH)
				}
			}
			a, b := l.Choices[0], l.Choices[1]
			if a.Min.X < b.Max.X && b.Min.X < a.Max.X && a.Min.Y < b.Max.Y && b.Min.Y < a.Max.Y {
				t.Errorf("buttons %v and %v overlap", a, b)
			}
		})
	}
}

func TestLayoutStickerGrid_EveryStickerIsAFingerSizedTargetInsideThePanelBelowTheHeader(t *testing.T) {
	cases := []struct {
		name       string
		cssW, cssH float64
		unit       float64
		stickers   int
	}{
		{"smallest screen at unit 1", 320, 180, 1, 5},
		{"smallest screen at unit 2", 320, 180, 2, 5},
		{"phone at unit 1", 568, 320, 1, 5},
		{"phone at unit 2", 568, 320, 2, 5},
		{"tablet at unit 1", 1024, 768, 1, 5},
		{"tablet at unit 2", 1024, 768, 2, 5},
		// The fifteen shipped critter species, one sticker each.
		{"all 15 shipped stickers on a phone at unit 1", 568, 320, 1, 15},
		{"all 15 shipped stickers on a phone at unit 2", 568, 320, 2, 15},
		{"all 15 shipped stickers on a tablet at unit 1", 1024, 768, 1, 15},
		{"all 15 shipped stickers on a tablet at unit 2", 1024, 768, 2, 15},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			screenW, screenH := tc.cssW*tc.unit, tc.cssH*tc.unit
			least := 64 * tc.unit
			l := ui.LayoutTabbedBackpack(screenW, screenH, tc.unit, 0)

			cells := ui.LayoutStickerGrid(screenW, screenH, tc.unit, tc.stickers)

			if len(cells) != tc.stickers {
				t.Fatalf("got %d cells, want %d", len(cells), tc.stickers)
			}
			for i, r := range cells {
				if w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y; w < least || h < least {
					t.Errorf("cell %d is %.0fx%.0f screen px, want at least %.0f each way", i, w, h, least)
				}
				if r.Min.X < l.Panel.Min.X || r.Max.X > l.Panel.Max.X || r.Max.Y > l.Panel.Max.Y {
					t.Errorf("cell %d at %v is outside the panel %v", i, r, l.Panel)
				}
				if r.Min.Y < l.Title.Max.Y {
					t.Errorf("cell %d at %v reaches into the header, which ends at y %.0f", i, r, l.Title.Max.Y)
				}
				for j, o := range cells[:i] {
					if r.Min.X < o.Max.X && o.Min.X < r.Max.X && r.Min.Y < o.Max.Y && o.Min.Y < r.Max.Y {
						t.Errorf("cells %d %v and %d %v overlap", j, o, i, r)
					}
				}
			}
		})
	}
}

func TestLayoutTabbedBackpack_TheStickerProgressFitsBesideTheTabsAndTheTitleNeverOverlapsIt(t *testing.T) {
	cases := []struct {
		name       string
		cssW, cssH float64
		unit       float64
	}{
		{"smallest screen at unit 1", 320, 180, 1},
		{"smallest screen at unit 2", 320, 180, 2},
		{"phone at unit 1", 568, 320, 1},
		{"tablet at unit 2", 1024, 768, 2},
	}
	src, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			l := ui.LayoutTabbedBackpack(tc.cssW*tc.unit, tc.cssH*tc.unit, tc.unit, 0)
			// The page title's face: 32 CSS px, bold.
			face := engine.NewFace(src, 32*tc.unit, 700)
			header := func(r geom.Rect) bool {
				return r.Min.X >= l.Panel.Min.X && r.Max.X <= l.Tabs[0].Min.X &&
					r.Min.Y >= l.Title.Min.Y && r.Max.Y <= l.Title.Max.Y
			}

			if w := text.Advance("5/5", face); l.Progress.Max.X-l.Progress.Min.X < w {
				t.Errorf("progress slot %v is narrower than \"5/5\" at the title size (%.0f px)", l.Progress, w)
			}
			if !header(l.Progress) {
				t.Errorf("progress slot %v is not in the header left of the tabs %v", l.Progress, l.Tabs)
			}
			if !header(l.StickerTitle) {
				t.Errorf("sticker title slot %v is not in the header left of the tabs %v", l.StickerTitle, l.Tabs)
			}
			if l.StickerTitle.Max.X > l.Progress.Min.X {
				t.Errorf("sticker title slot %v runs into the progress slot %v", l.StickerTitle, l.Progress)
			}
		})
	}
}

func TestLayoutPresetPicker_ButtonsAreBigOnScreenAndApartWithLittleExplorerOnTheLeft(t *testing.T) {
	cases := []struct {
		name             string
		screenW, screenH float64
		unit             float64
	}{
		{"tablet", 1024, 768, 1},
		{"phone", 667, 375, 1},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			least := 96 * tc.unit

			l := ui.LayoutPresetPicker(tc.screenW, tc.screenH, tc.unit)

			for name, r := range map[string]geom.Rect{"Little Explorer": l.LittleExplorer, "Explorer": l.Explorer} {
				if w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y; w < least || h < least {
					t.Errorf("%s button is %.0fx%.0f screen px, want at least %.0f each way", name, w, h, least)
				}
				if r.Min.X < 0 || r.Min.Y < 0 || r.Max.X > tc.screenW || r.Max.Y > tc.screenH {
					t.Errorf("%s button at %v is off the %.0fx%.0f screen", name, r, tc.screenW, tc.screenH)
				}
			}
			if l.LittleExplorer.Max.X > l.Explorer.Min.X {
				t.Errorf("Little Explorer %v is not wholly left of Explorer %v", l.LittleExplorer, l.Explorer)
			}
		})
	}
}

func TestLayoutTabbedBackpack_TheThreeTabsAreFingerSizedApartFromTheCloseBackAndProgressInTheHeader(t *testing.T) {
	cases := []struct {
		name       string
		cssW, cssH float64
		unit       float64
	}{
		{"smallest screen at unit 1", 320, 180, 1},
		{"smallest screen at unit 2", 320, 180, 2},
		{"phone at unit 1", 568, 320, 1},
		{"tablet at unit 2", 1024, 768, 2},
	}
	overlap := func(a, b geom.Rect) bool {
		return a.Min.X < b.Max.X && b.Min.X < a.Max.X && a.Min.Y < b.Max.Y && b.Min.Y < a.Max.Y
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			screenW, screenH := tc.cssW*tc.unit, tc.cssH*tc.unit
			least := 64 * tc.unit

			l := ui.LayoutTabbedBackpack(screenW, screenH, tc.unit, 0)
			back := ui.LayoutStickerDetail(screenW, screenH, tc.unit).Back

			others := map[string]geom.Rect{"close button": l.Close, "progress slot": l.Progress, "back button": back}
			for i, r := range l.Tabs {
				if w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y; w < least || h < least {
					t.Errorf("tab %d is %.0fx%.0f screen px, want at least %.0f each way", i, w, h, least)
				}
				if r.Min.X < l.Panel.Min.X || r.Max.X > l.Panel.Max.X || r.Min.Y < l.Title.Min.Y || r.Max.Y > l.Title.Max.Y {
					t.Errorf("tab %d at %v is outside the header of the panel %v", i, r, l.Panel)
				}
				for name, o := range others {
					if overlap(r, o) {
						t.Errorf("tab %d %v overlaps the %s %v", i, r, name, o)
					}
				}
				for j, o := range l.Tabs[:i] {
					if overlap(r, o) {
						t.Errorf("tabs %d %v and %d %v overlap", j, o, i, r)
					}
				}
			}
			for name, r := range map[string]geom.Rect{"close button": l.Close, "back button": back} {
				if w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y; w < least || h < least {
					t.Errorf("%s is %.0fx%.0f screen px, want at least %.0f each way", name, w, h, least)
				}
				if r.Min.X < l.Panel.Min.X || r.Max.X > l.Panel.Max.X {
					t.Errorf("%s at %v is outside the panel %v", name, r, l.Panel)
				}
			}
		})
	}
}
