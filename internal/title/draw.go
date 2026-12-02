package title

import (
	"image/color"
	"math"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/avatar"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// The title draws the exported interface PNGs and the critters' part
// images. Only the backdrop, the plus on an empty slot, the warning mark on
// a slot that cannot be read and the coat swatches are drawn in code, in
// Endesga 32 colours, as no PNG exists for them.
var (
	sky       = color.NRGBA{0x2c, 0xe8, 0xf5, 0xff}
	meadow    = color.NRGBA{0x63, 0xc7, 0x4d, 0xff}
	warmTaupe = color.NRGBA{0xc2, 0x85, 0x69, 0xff}
	cocoa     = color.NRGBA{0x3e, 0x27, 0x31, 0xff}
	slateDark = color.NRGBA{0x5a, 0x69, 0x88, 0xff}
)

// Images the title draws, as assets.LoadUIImages names them. NewScene
// refuses a set that lacks one.
const (
	panelImage         = "panel"
	buttonImage        = "button"
	buttonPressedImage = "button_pressed"
	logoImage          = "logo"
	flagSwedishImage   = "icons/flag_sv_64"
	flagEnglishImage   = "icons/flag_en_64"
	arrowImage         = "arrow_next"
)

// titleImages are every image the title draws.
var titleImages = []string{panelImage, buttonImage, buttonPressedImage, logoImage, flagSwedishImage, flagEnglishImage, arrowImage}

// flagImages are the flags' images, in the order of flagLangs.
var flagImages = [FlagCount]string{flagSwedishImage, flagEnglishImage}

// Drawing sizes, in CSS pixels; they are multiplied by the unit.
const (
	logoSize      = 44
	logoWeight    = 700
	headingSize   = 32
	headingWeight = 650
	// labelSize is a button's word, such as a species' name.
	labelSize   = 26
	labelWeight = 600
	// minSpeciesLabelSize is the smallest a species' name is shrunk to so
	// that it fits its button; a test checks every name fits at this size.
	minSpeciesLabelSize = 16
	// nameSize is a critter's name on Continue and on a name button.
	nameSize   = 34
	nameWeight = 700

	// corner is the size of the rounded corners of the panel and button
	// images when they are stretched, as the dialogue draws them.
	corner = 16
	// headingPad is the gap between the heading panel's edge and the logo
	// or the words in it.
	headingPad = 16
	// inset is the gap between a button's edge and what is drawn in it.
	inset = 8
)

// Opacities of faded art: the button of a slot that cannot be read, and the
// flag of a language that is not the current one.
const (
	unreadableAlpha = 0.55
	otherFlagAlpha  = 0.45
)

// DrawWorld draws nothing: the title is all interface.
func (s *Scene) DrawWorld(engine.Canvas) {}

// DrawUI draws the current screen over the whole screen: a sky and meadow
// backdrop, the logo or the screen's heading on a panel in the top bar, and
// every button at the place Layout gives, the highlighted one pressed.
func (s *Scene) DrawUI(screen *ebiten.Image, view engine.UI) {
	u := view.Unit
	if u <= 0 {
		u = 1
	}
	b := screen.Bounds()
	w, h := float64(b.Dx()), float64(b.Dy())
	screen.Fill(sky)
	vector.FillRect(screen, 0, float32(h*0.62), float32(w), float32(h*0.38), meadow, false)

	page := s.page(w, h, u)
	s.drawHeading(screen, page.Heading, u)
	for i, btn := range page.Buttons {
		s.drawButton(screen, btn, i == s.highlight, u)
	}
}

// drawHeading draws, on a panel centred in r, the logo and the game's name
// on Home and Slots, and the question of the step on the new critter
// screens.
func (s *Scene) drawHeading(screen *ebiten.Image, r geom.Rect, u float64) {
	face, size, key, logo := s.headingFace, headingSize*u, "", false
	switch s.model.Screen() {
	case Home, Slots:
		face, size, key, logo = s.logoFace, logoSize*u, "ui.title", true
	case Species:
		key = "ui.title.pick_species"
	case Colour:
		key = "ui.title.pick_colour"
	case Name:
		key = "ui.title.pick_name"
	}
	txt := s.text(key)
	w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y
	if w <= 0 || h <= 0 {
		return
	}
	pad, side := headingPad*u, 0.0
	if logo {
		side = h
	}
	face.Size = size
	words := math.Min(text.Advance(txt, face), math.Max(0, w-side-2*pad))
	bw := side + words + 2*pad
	banner := geom.Rect{
		Min: geom.Vec{X: (r.Min.X+r.Max.X)/2 - bw/2, Y: r.Min.Y},
		Max: geom.Vec{X: (r.Min.X+r.Max.X)/2 + bw/2, Y: r.Max.Y},
	}
	s.panel.Draw(screen, banner, corner*u, 1)
	left := banner.Min.X + pad
	if logo {
		engine.DrawImageRect(screen, s.images[logoImage], left, r.Min.Y, side, side, 1)
		left += side
	}
	drawLabel(screen, txt, face, size, geom.Rect{Min: geom.Vec{X: left, Y: r.Min.Y}, Max: geom.Vec{X: left + words, Y: r.Max.Y}}, cocoa)
}

// drawButton draws one button: the button image, pressed when highlighted,
// the panel image while a name is typed in it, and faded for a slot that
// cannot be read, with what the button stands for inside.
func (s *Scene) drawButton(screen *ebiten.Image, b Button, highlighted bool, u float64) {
	art, alpha := s.button, 1.0
	switch {
	case b.Kind == ButtonTypeName && s.typing:
		art = s.panel
	case highlighted:
		art = s.buttonPressed
	case b.Kind == ButtonSlot && s.model.Slots()[b.Index].State == save.SlotUnreadable:
		alpha = unreadableAlpha
	}
	r := b.Rect
	art.Draw(screen, r, corner*u, alpha)

	in := r.Inset(inset * u)
	switch b.Kind {
	case ButtonContinue:
		if slot, ok := s.model.ContinueSlot(); ok {
			s.drawContinue(screen, in, slot.Critter, u)
		}
	case ButtonSlot:
		s.drawSlot(screen, in, s.model.Slots()[b.Index], u)
	case ButtonSpecies:
		id := avatar.Species()[b.Index]
		pic, label := speciesSplit(in, u)
		s.drawPreview(screen, pic, id, "")
		drawLabelAtLeast(screen, s.text("ui.title.species."+id), s.labelFace, labelSize*u, minSpeciesLabelSize*u, label, cocoa)
	case ButtonCoat:
		drawSwatch(screen, in, avatar.Coats(s.model.ChosenSpecies())[b.Index])
	case ButtonName:
		drawLabel(screen, avatar.PresetNames()[b.Index], s.nameFace, nameSize*u, in, cocoa)
	case ButtonTypeName:
		if s.typing {
			drawLabel(screen, string(s.typed)+"|", s.nameFace, nameSize*u, in, cocoa)
		} else {
			drawLabel(screen, s.text("ui.title.type_name"), s.labelFace, labelSize*u, in, cocoa)
		}
	case ButtonBack:
		side := math.Min(in.Max.X-in.Min.X, in.Max.Y-in.Min.Y) * 0.8
		drawMirrored(screen, s.images[arrowImage], centred(in, side, side))
	case ButtonFlag:
		s.drawLanguageFlag(screen, in, b.Index)
	}
}

// drawContinue draws the critter to continue with on the left of r, and its
// name over a play arrow and the word for play on the right.
func (s *Scene) drawContinue(screen *ebiten.Image, r geom.Rect, c save.Critter, u float64) {
	w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y
	side := math.Min(h, w*0.45)
	pic := geom.Rect{Min: r.Min, Max: geom.Vec{X: r.Min.X + side, Y: r.Max.Y}}
	s.drawPreview(screen, pic, c.Species, c.Colour)

	col := geom.Rect{Min: geom.Vec{X: pic.Max.X + inset*u, Y: r.Min.Y}, Max: r.Max}
	name, play := splitBottom(col, h/2)
	drawLabel(screen, c.Name, s.nameFace, math.Max(nameSize*u, h*0.28), name, cocoa)

	// The play arrow sits left of the word, the pair centred in play.
	word := s.text("ui.title.continue")
	s.labelFace.Size = math.Max(labelSize*u, h*0.2)
	pw := play.Max.X - play.Min.X
	arrow := engine.LineHeight(s.labelFace)
	if tw := text.Advance(word, s.labelFace); tw+arrow*1.2 > pw {
		s.labelFace.Size *= pw / (tw + arrow*1.2)
		arrow = engine.LineHeight(s.labelFace)
	}
	tw := text.Advance(word, s.labelFace)
	left := (play.Min.X+play.Max.X)/2 - (tw+arrow*1.2)/2
	cy := (play.Min.Y + play.Max.Y) / 2
	engine.DrawImageRect(screen, s.images[arrowImage], left, cy-arrow/2, arrow, arrow, 1)
	top := cy - engine.LineHeight(s.labelFace)/2
	engine.DrawText(screen, word, s.labelFace, left+arrow*1.2, top, text.AlignStart, cocoa)
}

// drawSlot draws what a slot holds in r: its critter and name, a plus for
// an empty slot, or a warning mark, a crossed-out circle, for a slot that
// cannot be read. A wide slot puts the name right of the critter, a tall one
// under it.
func (s *Scene) drawSlot(screen *ebiten.Image, r geom.Rect, slot save.Slot, u float64) {
	w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y
	cx, cy := float32((r.Min.X+r.Max.X)/2), float32((r.Min.Y+r.Max.Y)/2)
	side := float32(math.Min(w, h))
	switch slot.State {
	case save.SlotEmpty:
		arm, line := side*0.22, side*0.1
		vector.StrokeLine(screen, cx-arm, cy, cx+arm, cy, line, warmTaupe, true)
		vector.StrokeLine(screen, cx, cy-arm, cx, cy+arm, line, warmTaupe, true)
	case save.SlotUnreadable:
		rad, line := side*0.25, side*0.07
		vector.StrokeCircle(screen, cx, cy, rad, line, slateDark, true)
		d := rad * math.Sqrt2 / 2
		vector.StrokeLine(screen, cx-d, cy+d, cx+d, cy-d, line, slateDark, true)
	case save.SlotFilled:
		c := slot.Critter
		var pic, label geom.Rect
		if w > 1.3*h {
			pic = geom.Rect{Min: r.Min, Max: geom.Vec{X: r.Min.X + h, Y: r.Max.Y}}
			label = geom.Rect{Min: geom.Vec{X: pic.Max.X, Y: r.Min.Y}, Max: r.Max}
		} else {
			pic, label = splitBottom(r, labelSize*u*1.3)
		}
		s.drawPreview(screen, pic, c.Species, c.Colour)
		drawLabel(screen, c.Name, s.labelFace, labelSize*u, label, cocoa)
	}
}

// drawPreview draws the critter of species in the coat coatID, standing
// still and facing down, as large as fits centred in r, through the world's
// own drawing of its part images. An unknown species is the fox and an
// unknown coat the species' first coat, as in the world.
func (s *Scene) drawPreview(screen *ebiten.Image, r geom.Rect, species, coatID string) {
	character, images := s.preview(species, coatID)
	if images == nil {
		return
	}
	world.DrawCharacterPreview(screen, r, character, images)
}

// drawSwatch draws a coat as a round swatch as big as fits centred in r:
// a disc in the coat's fur colour with a ring in its outline colour.
func drawSwatch(screen *ebiten.Image, r geom.Rect, coat avatar.Swatch) {
	rad := math.Min(r.Max.X-r.Min.X, r.Max.Y-r.Min.Y) * 0.4
	if rad <= 0 {
		return
	}
	cx, cy := float32((r.Min.X+r.Max.X)/2), float32((r.Min.Y+r.Max.Y)/2)
	vector.FillCircle(screen, cx, cy, float32(rad), coat.Outline, true)
	vector.FillCircle(screen, cx, cy, float32(rad*0.85), coat.Fur, true)
}

// drawLanguageFlag draws the flag of the language flagLangs[i], as big as fits
// centred in r, faded when that language is not the current one.
func (s *Scene) drawLanguageFlag(screen *ebiten.Image, r geom.Rect, i int) {
	cur := i18n.Language()
	if cur == "" {
		cur = i18n.Swedish
	}
	alpha := 1.0
	if flagLangs[i] != cur {
		alpha = otherFlagAlpha
	}
	img := s.images[flagImages[i]]
	b := img.Bounds()
	w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y
	k := math.Min(w/float64(b.Dx()), h/float64(b.Dy()))
	at := centred(r, float64(b.Dx())*k, float64(b.Dy())*k)
	engine.DrawImageRect(screen, img, at.Min.X, at.Min.Y, at.Max.X-at.Min.X, at.Max.Y-at.Min.Y, alpha)
}

// drawMirrored draws img mirrored left to right, stretched over r: the back
// arrow is the "next" arrow turned round.
func drawMirrored(screen, img *ebiten.Image, r geom.Rect) {
	b := img.Bounds()
	var op ebiten.DrawImageOptions
	op.GeoM.Scale(-(r.Max.X-r.Min.X)/float64(b.Dx()), (r.Max.Y-r.Min.Y)/float64(b.Dy()))
	op.GeoM.Translate(r.Max.X, r.Min.Y)
	op.Filter = ebiten.FilterLinear
	screen.DrawImage(img, &op)
}

// centred returns a rectangle w by h centred in r.
func centred(r geom.Rect, w, h float64) geom.Rect {
	cx, cy := (r.Min.X+r.Max.X)/2, (r.Min.Y+r.Max.Y)/2
	return geom.Rect{Min: geom.Vec{X: cx - w/2, Y: cy - h/2}, Max: geom.Vec{X: cx + w/2, Y: cy + h/2}}
}

// drawLabel draws s centred in r in face at size screen pixels, made
// smaller when it is too wide or too tall for r.
func drawLabel(screen *ebiten.Image, s string, face *text.GoTextFace, size float64, r geom.Rect, clr color.Color) {
	drawLabelAtLeast(screen, s, face, size, 0, r, clr)
}

// drawLabelAtLeast is drawLabel that never makes s smaller than minSize
// screen pixels, even when it then sticks out of r.
func drawLabelAtLeast(screen *ebiten.Image, s string, face *text.GoTextFace, size, minSize float64, r geom.Rect, clr color.Color) {
	w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y
	if s == "" || w <= 0 || h <= 0 {
		return
	}
	face.Size = size
	if tw := text.Advance(s, face); tw > w {
		face.Size *= w / tw
	}
	if lh := engine.LineHeight(face); lh > h {
		face.Size *= h / lh
	}
	face.Size = math.Max(face.Size, minSize)
	top := (r.Min.Y+r.Max.Y)/2 - engine.LineHeight(face)/2
	engine.DrawText(screen, s, face, (r.Min.X+r.Max.X)/2, top, text.AlignCenter, clr)
}

// speciesSplit splits in, the inside of a species button at unit u, into
// the critter's preview and the strip its name is drawn in below it.
func speciesSplit(in geom.Rect, u float64) (pic, label geom.Rect) {
	return splitBottom(in, labelSize*u*1.3)
}

// splitBottom splits r into the part above a strip h high at its bottom,
// and the strip.
func splitBottom(r geom.Rect, h float64) (top, bottom geom.Rect) {
	h = math.Min(h, (r.Max.Y-r.Min.Y)/2)
	y := r.Max.Y - h
	return geom.Rect{Min: r.Min, Max: geom.Vec{X: r.Max.X, Y: y}},
		geom.Rect{Min: geom.Vec{X: r.Min.X, Y: y}, Max: r.Max}
}
