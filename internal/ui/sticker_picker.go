package ui

import (
	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/engine"
)

// StickerChoice is one sticker as the sticker picker offers it.
type StickerChoice struct {
	// ID is the sticker's id, such as "frog", which also keys its image.
	ID string
	// Unlocked is true when the player has earned the sticker; a locked
	// one is shown as a dark silhouette and cannot be chosen.
	Unlocked bool
}

// StickerPicker is the overlay that picks the sticker for a wall slot: a
// panel with a title and a grid of stickers, unlocked ones in colour and
// locked ones as dark silhouettes, as the Sticker Book shows them, the
// slot's current sticker marked. While the slot holds a sticker the header
// also has a take-down button.
//
// A tap on an unlocked sticker chooses it and a tap on the take-down button
// chooses "", which takes the slot's sticker down; either tells choose once
// and closes the picker. A tap on a locked sticker, or anywhere else inside
// the panel, does nothing. Menu, a tap on the close button or a tap outside
// the panel closes the picker without telling choose. Paw, Move and Pointing
// are ignored.
type StickerPicker struct {
	choices []StickerChoice
	images  map[string]*ebiten.Image
	// current is the slot's sticker id, or "" for an empty slot.
	current string
	choose  func(stickerID string)
	text    func(key string) string
	// titleFace draws the title and the take-down button's label; DrawUI
	// sizes it to the unit.
	titleFace *text.GoTextFace
	done      bool
}

// A StickerPicker is an overlay on the scene stack.
var _ engine.Overlay = (*StickerPicker)(nil)

// NewStickerPicker returns the picker for a slot holding the sticker
// current, or "" for an empty slot, offering choices first to last with
// their images by sticker id. choose is told the chosen sticker's id, or ""
// when the take-down button is tapped; a nil choose makes the picker close
// on those taps without telling anyone. text looks up the string-table keys
// "ui.wall.title" and "ui.wall.takedown" in the player's language. font is
// the game's font. choices is copied.
func NewStickerPicker(font *text.GoTextFaceSource, choices []StickerChoice, images map[string]*ebiten.Image, current string, choose func(stickerID string), text func(key string) string) *StickerPicker {
	return &StickerPicker{
		choices:   append([]StickerChoice(nil), choices...),
		images:    images,
		current:   current,
		choose:    choose,
		text:      text,
		titleFace: engine.NewFace(font, backpackTitleSize, backpackTitleWeight),
	}
}

// Title returns the title at the top of the panel.
func (p *StickerPicker) Title() string {
	return p.text("ui.wall.title")
}

// TakeDownButton returns the take-down button's label, the ui.wall.takedown
// string, and true while the slot holds a sticker; it returns false for an
// empty slot, which shows no button.
func (p *StickerPicker) TakeDownButton() (string, bool) {
	if p.current == "" {
		return "", false
	}
	return p.text("ui.wall.takedown"), true
}

// Done reports whether the picker has been closed.
func (p *StickerPicker) Done() bool {
	return p.done
}

// Update closes the picker on Menu, or on a tap on the close button or
// outside the panel; it chooses a tapped unlocked sticker, or "" on a tap on
// the shown take-down button, and closes. All are placed as
// LayoutStickerPicker gives for this frame's screen.
func (p *StickerPicker) Update(f engine.Frame) error {
	if p.done {
		return nil
	}
	in := f.Input
	if in.Menu {
		p.done = true
		return nil
	}
	if !in.Tap {
		return nil
	}
	l := LayoutStickerPicker(f.ScreenW, f.ScreenH, f.Unit, len(p.choices))
	if l.Close.Contains(in.TapAt) || !l.Panel.Contains(in.TapAt) {
		p.done = true
		return nil
	}
	if _, ok := p.TakeDownButton(); ok && l.TakeDown.Contains(in.TapAt) {
		p.pick("")
		return nil
	}
	for i, cell := range l.Stickers {
		if cell.Contains(in.TapAt) {
			if p.choices[i].Unlocked {
				p.pick(p.choices[i].ID)
			}
			return nil
		}
	}
	return nil
}

// pick tells choose id and closes the picker.
func (p *StickerPicker) pick(id string) {
	if p.choose != nil {
		p.choose(id)
	}
	p.done = true
}

// DrawWorld draws nothing; the picker is all interface.
func (p *StickerPicker) DrawWorld(engine.Canvas) {}
