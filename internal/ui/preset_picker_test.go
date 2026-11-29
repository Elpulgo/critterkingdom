package ui_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/ui"
)

// newPicker returns a preset picker with current highlighted (nil for no
// preset picked yet), showing string-table keys as themselves.
func newPicker(t *testing.T, current *combat.Preset) *ui.PresetPicker {
	t.Helper()
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	return ui.NewPresetPicker(font, current, keys)
}

// stepPicker runs one tick of p on the phone screen with the input in.
func stepPicker(t *testing.T, p *ui.PresetPicker, in engine.Input) {
	t.Helper()
	f := engine.Frame{Input: in, DT: 1.0 / 60, ScreenW: screenW, ScreenH: screenH, Unit: unit}
	if err := p.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

func centre(r geom.Rect) geom.Vec { return r.Min.Add(r.Max).Scale(0.5) }

// wantPick fails the test unless p is done with want picked.
func wantPick(t *testing.T, p *ui.PresetPicker, want combat.Preset) {
	t.Helper()
	got, ok := p.Picked()
	if !p.Done() || !ok || got != want {
		t.Errorf("Done = %v, Picked = %v, %v; want done with %v picked", p.Done(), got, ok, want)
	}
}

func TestPresetPicker_TappingAButtonPicksItsPresetAndCloses(t *testing.T) {
	l := ui.LayoutPresetPicker(screenW, screenH, unit)
	explorer := combat.PresetExplorer
	tests := []struct {
		name    string
		current *combat.Preset
		button  geom.Rect
		want    combat.Preset
	}{
		{"Little Explorer's button", &explorer, l.LittleExplorer, combat.PresetLittleExplorer},
		{"Explorer's button", nil, l.Explorer, combat.PresetExplorer},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			// The highlight starts on the other button, so only the tap
			// can have picked this one.
			p := newPicker(t, tc.current)

			stepPicker(t, p, tapAt(centre(tc.button)))

			wantPick(t, p, tc.want)
		})
	}
}

func TestPresetPicker_PawPicksTheHighlightedPreset(t *testing.T) {
	explorer, little := combat.PresetExplorer, combat.PresetLittleExplorer
	left, right := engine.Input{Move: geom.Vec{X: -1}}, engine.Input{Move: geom.Vec{X: 1}}
	tests := []struct {
		name    string
		current *combat.Preset
		moves   []engine.Input
		want    combat.Preset
	}{
		{"with no preset yet Little Explorer starts highlighted", nil, nil, combat.PresetLittleExplorer},
		{"the current preset Explorer starts highlighted", &explorer, nil, combat.PresetExplorer},
		{"the current preset Little Explorer starts highlighted", &little, nil, combat.PresetLittleExplorer},
		{"right highlights Explorer", nil, []engine.Input{right}, combat.PresetExplorer},
		{"left highlights Little Explorer", &explorer, []engine.Input{left}, combat.PresetLittleExplorer},
		{"the last move wins", nil, []engine.Input{right, left, right}, combat.PresetExplorer},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			p := newPicker(t, tc.current)
			for _, in := range tc.moves {
				stepPicker(t, p, in)
				if p.Done() {
					t.Fatalf("a move alone closed the picker")
				}
			}

			stepPicker(t, p, engine.Input{Paw: true})

			wantPick(t, p, tc.want)
		})
	}
}

func TestPresetPicker_MenuOrATapOutsideTheButtonsNeitherPicksNorCloses(t *testing.T) {
	l := ui.LayoutPresetPicker(screenW, screenH, unit)
	between := geom.Vec{X: (l.LittleExplorer.Max.X + l.Explorer.Min.X) / 2, Y: centre(l.Explorer).Y}
	tests := []struct {
		name string
		in   engine.Input
	}{
		{"a tick without input", engine.Input{}},
		{"menu", engine.Input{Menu: true}},
		{"a tap on the title", tapAt(centre(l.Title))},
		{"a tap between the buttons", tapAt(between)},
		{"a tap outside the panel", tapAt(geom.Vec{X: 1, Y: 1})},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			p := newPicker(t, nil)

			stepPicker(t, p, tc.in)

			if p.Done() {
				t.Errorf("Done after %s = true, want false", tc.name)
			}
			if got, ok := p.Picked(); ok {
				t.Errorf("Picked after %s = %v, true; want no pick", tc.name, got)
			}
		})
	}
}
