package ui

import (
	"fmt"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
)

// PresetPicker is the overlay that asks which age preset to play with: a
// panel with a title and two big buttons, Little Explorer (5 to 6) on the
// left and Explorer (7 to 9) on the right, each with a picture so a child
// who cannot read yet can still tell them apart.
//
// A tap on a button picks its preset. Move left or right highlights a
// button and paw picks the highlighted one. The picker cannot be closed
// without a pick: Menu, Pointing and taps outside the buttons do nothing.
type PresetPicker struct {
	text func(key string) string
	// titleFace and buttonFace draw the title and the buttons' names;
	// DrawUI sizes them to the unit.
	titleFace  *text.GoTextFace
	buttonFace *text.GoTextFace

	highlight combat.Preset
	picked    bool
	pick      combat.Preset

	panels map[string]panelImage
}

// A PresetPicker is an overlay on the scene stack.
var _ engine.Overlay = (*PresetPicker)(nil)

// NewPresetPicker returns the preset picker with current's button
// highlighted, or Little Explorer's when current is nil because no preset
// has been picked yet. text looks up the string-table keys
// "ui.preset.title", "ui.preset.little_explorer" and "ui.preset.explorer"
// in the player's language. font is the game's font.
func NewPresetPicker(font *text.GoTextFaceSource, current *combat.Preset, text func(key string) string) *PresetPicker {
	highlight := combat.PresetLittleExplorer
	if current != nil {
		highlight = *current
	}
	return &PresetPicker{
		text:       text,
		titleFace:  engine.NewFace(font, pickerTitleSize, pickerTitleWeight),
		buttonFace: engine.NewFace(font, pickerNameSize, pickerNameWeight),
		highlight:  highlight,
	}
}

// SetImages supplies the artwork for the panel and the buttons: "panel",
// "button" and "button_pressed", the images the dialogue box uses.
func (p *PresetPicker) SetImages(images map[string]*ebiten.Image) error {
	names := []string{"panel", "button", "button_pressed"}
	if err := engine.ValidateImages(images, names...); err != nil {
		return err
	}
	panels := make(map[string]panelImage, len(names))
	for _, name := range names {
		bounds := images[name].Bounds()
		if bounds.Dx() < 4 || bounds.Dy() < 4 {
			return fmt.Errorf("image %q too small for nine-slicing: %v", name, bounds)
		}
		panels[name] = slicePanelImage(images[name])
	}
	p.panels = panels
	return nil
}

// Title returns the question at the top of the panel.
func (p *PresetPicker) Title() string {
	return p.text("ui.preset.title")
}

// Done reports whether a preset has been picked.
func (p *PresetPicker) Done() bool {
	return p.picked
}

// Picked returns the preset picked and true, or PresetExplorer and false
// while none has been.
func (p *PresetPicker) Picked() (combat.Preset, bool) {
	if !p.picked {
		return combat.PresetExplorer, false
	}
	return p.pick, true
}

// Update picks a preset on a tap on its button, placed as
// LayoutPresetPicker gives for this frame's screen, or on paw with the
// highlighted button. Move left or right highlights Little Explorer or
// Explorer first.
func (p *PresetPicker) Update(f engine.Frame) error {
	if p.picked {
		return nil
	}
	in := f.Input
	switch {
	case in.Move.X < 0:
		p.highlight = combat.PresetLittleExplorer
	case in.Move.X > 0:
		p.highlight = combat.PresetExplorer
	}

	if in.Tap {
		l := LayoutPresetPicker(f.ScreenW, f.ScreenH, f.Unit)
		switch {
		case l.LittleExplorer.Contains(in.TapAt):
			p.choose(combat.PresetLittleExplorer)
			return nil
		case l.Explorer.Contains(in.TapAt):
			p.choose(combat.PresetExplorer)
			return nil
		}
	}
	if in.Paw {
		p.choose(p.highlight)
	}
	return nil
}

// choose picks preset, which closes the picker.
func (p *PresetPicker) choose(preset combat.Preset) {
	p.pick = preset
	p.highlight = preset
	p.picked = true
}

// DrawWorld draws nothing; the picker is all interface.
func (p *PresetPicker) DrawWorld(engine.Canvas) {}
