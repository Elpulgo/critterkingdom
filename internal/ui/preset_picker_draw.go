package ui

import (
	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// Sizes of the preset picker's drawing, in CSS pixels; they are multiplied
// by the unit (and shrunk with the layout on a screen too small for it).
const (
	// pickerTitleSize and pickerTitleWeight are the question at the top.
	pickerTitleSize   = 32
	pickerTitleWeight = 700
	// pickerNameSize and pickerNameWeight are a button's preset name. A
	// name too wide for its button is drawn smaller to fit.
	pickerNameSize   = 28
	pickerNameWeight = 700
	// pickerNameHeight is the strip at the bottom of a button that holds
	// the name; the picture fills the rest.
	pickerNameHeight = 48
	// pickerStar is the radius of a star in a button's picture.
	pickerStar = 40
)

// DrawUI draws the picker at the places LayoutPresetPicker gives: the
// world dimmed, the panel with the title, and the two buttons. Each button
// shows its picture, one star for Little Explorer and two for Explorer,
// over its name; the highlighted one is pressed and has a thick outline.
func (p *PresetPicker) DrawUI(screen *ebiten.Image, ui engine.UI) {
	if p.picked {
		return
	}
	u := ui.Unit
	if u <= 0 {
		u = 1
	}
	sb := screen.Bounds()
	l := LayoutPresetPicker(float64(sb.Dx()), float64(sb.Dy()), u)
	// The layout may have shrunk to fit a small screen; draw at its scale.
	u = (l.Title.Max.Y - l.Title.Min.Y) / pickerTitle

	vector.FillRect(screen, float32(sb.Min.X), float32(sb.Min.Y), float32(sb.Dx()), float32(sb.Dy()), backdrop, false)
	if p.panels == nil {
		panic("ui: PresetPicker drawn before SetImages")
	}
	drawPanelImage(screen, p.panels["panel"], l.Panel, 16*u)

	p.titleFace.Size = pickerTitleSize * u
	fitText(p.Title(), p.titleFace, l.Title.Max.X-l.Title.Min.X)
	titleTop := l.Title.Min.Y + (l.Title.Max.Y-l.Title.Min.Y-engine.LineHeight(p.titleFace))/2
	engine.DrawText(screen, p.Title(), p.titleFace, (l.Title.Min.X+l.Title.Max.X)/2, titleTop, text.AlignCenter, cocoa)

	little := p.highlight == combat.PresetLittleExplorer
	p.drawButton(screen, l.LittleExplorer, p.text("ui.preset.little_explorer"), 1, little, u)
	p.drawButton(screen, l.Explorer, p.text("ui.preset.explorer"), 2, !little, u)
}

// drawButton draws one preset button in r: stars stars side by side in the
// picture area and name centred in the strip under it.
func (p *PresetPicker) drawButton(screen *ebiten.Image, r geom.Rect, name string, stars int, highlighted bool, u float64) {
	button := "button"
	if highlighted {
		button = "button_pressed"
	}
	drawPanelImage(screen, p.panels[button], r, 16*u)
	if highlighted {
		strokeRoundRect(screen, r, buttonRadius*u, highlightOutline*u, cocoa)
	}

	nameTop := r.Max.Y - pickerNameHeight*u
	cx := (r.Min.X + r.Max.X) / 2
	cy := (r.Min.Y + nameTop) / 2
	radius := pickerStar * u
	for i := range stars {
		x := cx + (float64(i)-float64(stars-1)/2)*2*radius
		drawStar(screen, x, cy, radius)
	}

	p.buttonFace.Size = pickerNameSize * u
	left, right := r.Min.X+buttonInset*u, r.Max.X-buttonInset*u
	fitText(name, p.buttonFace, right-left)
	top := nameTop + (pickerNameHeight*u-engine.LineHeight(p.buttonFace))/2
	engine.DrawText(screen, name, p.buttonFace, cx, top, text.AlignCenter, cocoa)
}

// fitText shrinks face so s is at most width wide.
func fitText(s string, face *text.GoTextFace, width float64) {
	if w := text.Advance(s, face); w > width && width > 0 {
		face.Size *= width / w
	}
}
