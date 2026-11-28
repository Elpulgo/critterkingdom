package title

import (
	"image"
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
	"github.com/Elpulgo/critterkingdom/internal/ui"
)

// Placeholder title art drawn in code, in Endesga 32 colours, until the
// logo, button, flag and critter art is exported.
var (
	sky         = color.NRGBA{0x2c, 0xe8, 0xf5, 0xff}
	meadow      = color.NRGBA{0x63, 0xc7, 0x4d, 0xff}
	panelCream  = color.NRGBA{0xea, 0xd4, 0xaa, 0xff}
	warmTaupe   = color.NRGBA{0xc2, 0x85, 0x69, 0xff}
	cocoa       = color.NRGBA{0x3e, 0x27, 0x31, 0xff}
	ink         = color.NRGBA{0x18, 0x14, 0x25, 0xff}
	white       = color.NRGBA{0xff, 0xff, 0xff, 0xff}
	dropShadow  = color.NRGBA{0x18, 0x14, 0x25, 0x3c}
	sunnyYellow = color.NRGBA{0xfe, 0xe7, 0x61, 0xff}
	leafGreen   = color.NRGBA{0x3e, 0x89, 0x48, 0xff}
	slateGrey   = color.NRGBA{0x8b, 0x9b, 0xb4, 0xff}
	slateDark   = color.NRGBA{0x5a, 0x69, 0x88, 0xff}
	cheekPink   = color.NRGBA{0xf6, 0x75, 0x7a, 0x90}
	nosePink    = color.NRGBA{0xf6, 0x75, 0x7a, 0xff}
	swedenBlue  = color.NRGBA{0x00, 0x99, 0xdb, 0xff}
	navyBlue    = color.NRGBA{0x12, 0x4e, 0x89, 0xff}
	poppyRed    = color.NRGBA{0xe4, 0x3b, 0x44, 0xff}
	// fadeCream lies over the flag of a language that is not chosen.
	fadeCream = color.NRGBA{0xea, 0xd4, 0xaa, 0xa0}
)

// Drawing sizes, in CSS pixels; they are multiplied by the unit.
const (
	logoSize      = 44
	logoWeight    = 700
	headingSize   = 32
	headingWeight = 650
	// labelSize is a button's word, such as a species' name.
	labelSize   = 26
	labelWeight = 600
	// nameSize is a critter's name on Continue and on a name button.
	nameSize   = 34
	nameWeight = 700

	buttonRadius     = 16
	buttonOutline    = 3
	highlightOutline = 5
	shadowDrop       = 4
	// inset is the gap between a button's edge and what is drawn in it.
	inset = 8
)

// DrawWorld draws nothing: the title is all interface.
func (s *Scene) DrawWorld(engine.Canvas) {}

// DrawUI draws the current screen over the whole screen: a sky and meadow
// backdrop, the logo or the screen's heading in the top bar, and every
// button at the place Layout gives, the highlighted one yellow.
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

// drawHeading draws the game's name on Home and Slots, and the question of
// the step on the new critter screens, centred in r.
func (s *Scene) drawHeading(screen *ebiten.Image, r geom.Rect, u float64) {
	face, size, key := s.headingFace, headingSize*u, ""
	switch s.model.Screen() {
	case Home, Slots:
		face, size, key = s.logoFace, logoSize*u, "ui.title"
	case Species:
		key = "ui.title.pick_species"
	case Colour:
		key = "ui.title.pick_colour"
	case Name:
		key = "ui.title.pick_name"
	}
	txt := s.text(key)
	drawLabel(screen, txt, face, size, offset(r, 3*u), dropShadow)
	drawLabel(screen, txt, face, size, r, white)
}

// drawButton draws one button: a rounded cream card, yellow with a thick
// outline when highlighted, with what the button stands for inside.
func (s *Scene) drawButton(screen *ebiten.Image, b Button, highlighted bool, u float64) {
	fill, edge, width := panelCream, warmTaupe, buttonOutline*u
	switch {
	case b.Kind == ButtonTypeName && s.typing:
		fill, edge, width = white, cocoa, highlightOutline*u
	case highlighted:
		fill, edge, width = sunnyYellow, cocoa, highlightOutline*u
	case b.Kind == ButtonSlot && s.model.Slots()[b.Index].State == save.SlotUnreadable:
		fill, edge = slateGrey, slateDark
	}
	r := b.Rect
	ui.FillRoundRect(screen, offset(r, shadowDrop*u), buttonRadius*u, dropShadow)
	ui.FillRoundRect(screen, r, buttonRadius*u, fill)
	ui.StrokeRoundRect(screen, r, buttonRadius*u, width, edge)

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
		pic, label := splitBottom(in, labelSize*u*1.3)
		drawCritter(screen, pic, id, avatar.Coat(id, ""))
		drawLabel(screen, s.text("ui.title.species."+id), s.labelFace, labelSize*u, label, cocoa)
	case ButtonCoat:
		id := s.model.ChosenSpecies()
		drawCritter(screen, in, id, avatar.Coats(id)[b.Index])
	case ButtonName:
		drawLabel(screen, avatar.PresetNames()[b.Index], s.nameFace, nameSize*u, in, cocoa)
	case ButtonTypeName:
		if s.typing {
			drawLabel(screen, string(s.typed)+"|", s.nameFace, nameSize*u, in, cocoa)
		} else {
			drawLabel(screen, s.text("ui.title.type_name"), s.labelFace, labelSize*u, in, cocoa)
		}
	case ButtonBack:
		drawBackArrow(screen, in, u)
	case ButtonFlag:
		drawFlag(screen, in, flagLangs[b.Index], u)
	}
}

// drawContinue draws the critter to continue with on the left of r, and its
// name over a play arrow and the word for play on the right.
func (s *Scene) drawContinue(screen *ebiten.Image, r geom.Rect, c save.Critter, u float64) {
	w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y
	side := math.Min(h, w*0.45)
	pic := geom.Rect{Min: r.Min, Max: geom.Vec{X: r.Min.X + side, Y: r.Max.Y}}
	drawCritter(screen, pic, c.Species, avatar.Coat(c.Species, c.Colour))

	col := geom.Rect{Min: geom.Vec{X: pic.Max.X + inset*u, Y: r.Min.Y}, Max: r.Max}
	name, play := splitBottom(col, h/2)
	drawLabel(screen, c.Name, s.nameFace, math.Max(nameSize*u, h*0.28), name, cocoa)

	// The play arrow sits left of the word, the pair centred in play.
	word := s.text("ui.title.continue")
	s.labelFace.Size = math.Max(labelSize*u, h*0.2)
	pw := play.Max.X - play.Min.X
	tri := engine.LineHeight(s.labelFace) * 0.8
	if tw := text.Advance(word, s.labelFace); tw+tri*1.4 > pw {
		s.labelFace.Size *= pw / (tw + tri*1.4)
		tri = engine.LineHeight(s.labelFace) * 0.8
	}
	tw := text.Advance(word, s.labelFace)
	left := (play.Min.X+play.Max.X)/2 - (tw+tri*1.4)/2
	cy := (play.Min.Y + play.Max.Y) / 2
	var p vector.Path
	p.MoveTo(float32(left), float32(cy-tri/2))
	p.LineTo(float32(left+tri*0.9), float32(cy))
	p.LineTo(float32(left), float32(cy+tri/2))
	p.Close()
	ui.FillPath(screen, &p, leafGreen)
	top := cy - engine.LineHeight(s.labelFace)/2
	engine.DrawText(screen, word, s.labelFace, left+tri*1.4, top, text.AlignStart, cocoa)
}

// drawSlot draws what a slot holds in r: its critter and name, a plus for
// an empty slot, or a crossed-out circle for a slot that cannot be read. A
// wide slot puts the name right of the critter, a tall one under it.
func (s *Scene) drawSlot(screen *ebiten.Image, r geom.Rect, slot save.Slot, u float64) {
	w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y
	cx, cy := (r.Min.X+r.Max.X)/2, (r.Min.Y+r.Max.Y)/2
	side := math.Min(w, h)
	switch slot.State {
	case save.SlotEmpty:
		arm, line := side*0.22, side*0.1
		var p vector.Path
		p.MoveTo(float32(cx-arm), float32(cy))
		p.LineTo(float32(cx+arm), float32(cy))
		p.MoveTo(float32(cx), float32(cy-arm))
		p.LineTo(float32(cx), float32(cy+arm))
		ui.StrokePath(screen, &p, line, warmTaupe)
	case save.SlotUnreadable:
		rad, line := side*0.25, side*0.07
		var p vector.Path
		p.Arc(float32(cx), float32(cy), float32(rad), 0, 2*math.Pi, vector.Clockwise)
		d := rad * math.Sqrt2 / 2
		p.MoveTo(float32(cx-d), float32(cy+d))
		p.LineTo(float32(cx+d), float32(cy-d))
		ui.StrokePath(screen, &p, line, slateDark)
	case save.SlotFilled:
		c := slot.Critter
		var pic, label geom.Rect
		if w > 1.3*h {
			pic = geom.Rect{Min: r.Min, Max: geom.Vec{X: r.Min.X + h, Y: r.Max.Y}}
			label = geom.Rect{Min: geom.Vec{X: pic.Max.X, Y: r.Min.Y}, Max: r.Max}
		} else {
			pic, label = splitBottom(r, labelSize*u*1.3)
		}
		drawCritter(screen, pic, c.Species, avatar.Coat(c.Species, c.Colour))
		drawLabel(screen, c.Name, s.labelFace, labelSize*u, label, cocoa)
	}
}

// drawCritter draws the head of a critter of species in coat, as big as
// fits centred in r: ears, the head in fur with an outline, eyes, nose and
// cheeks. The fox has pointed ears and a cream muzzle, the bunny long ears
// with a pink inside, and the hedgehog a crown of spines and a cream face.
func drawCritter(screen *ebiten.Image, r geom.Rect, species string, coat avatar.Swatch) {
	side := math.Min(r.Max.X-r.Min.X, r.Max.Y-r.Min.Y)
	if side <= 0 {
		return
	}
	cx := (r.Min.X + r.Max.X) / 2
	rad := side * 0.28
	cy := (r.Min.Y+r.Max.Y)/2 + side*0.12
	line := rad * 0.1
	fur, edge := coat.Fur, coat.Outline

	switch species {
	case avatar.Bunny:
		for _, sx := range []float64{-1, 1} {
			ex, ey := cx+sx*rad*0.4, cy-rad*1.3
			ui.FillEllipse(screen, ex, ey, rad*0.28+line, rad*0.72+line, edge)
			ui.FillEllipse(screen, ex, ey, rad*0.28, rad*0.72, fur)
			ui.FillEllipse(screen, ex, ey+rad*0.08, rad*0.13, rad*0.5, nosePink)
		}
	case avatar.Hedgehog:
		drawSpines(screen, cx, cy-rad*0.1, rad*1.05, rad*1.45, edge)
		for _, sx := range []float64{-1, 1} {
			ex, ey := cx+sx*rad*0.62, cy-rad*0.78
			ui.FillEllipse(screen, ex, ey, rad*0.24+line, rad*0.24+line, edge)
			ui.FillEllipse(screen, ex, ey, rad*0.24, rad*0.24, fur)
		}
	default:
		for _, sx := range []float64{-1, 1} {
			bx, tipY, half := cx+sx*rad*0.6, cy-rad*1.55, rad*0.42
			fillTriangle(screen, bx-half-line, cy-rad*0.4, bx+half+line, cy-rad*0.4, bx+sx*rad*0.08, tipY-line, edge)
			fillTriangle(screen, bx-half, cy-rad*0.4, bx+half, cy-rad*0.4, bx+sx*rad*0.08, tipY, fur)
			fillTriangle(screen, bx-half*0.5, cy-rad*0.5, bx+half*0.5, cy-rad*0.5, bx+sx*rad*0.06, tipY+rad*0.35, panelCream)
		}
	}

	ui.FillEllipse(screen, cx, cy, rad+line, rad+line, edge)
	ui.FillEllipse(screen, cx, cy, rad, rad, fur)
	nose := cocoa
	switch species {
	case avatar.Bunny:
		nose = nosePink
	case avatar.Hedgehog:
		ui.FillEllipse(screen, cx, cy+rad*0.22, rad*0.72, rad*0.62, panelCream)
	default:
		ui.FillEllipse(screen, cx, cy+rad*0.38, rad*0.55, rad*0.4, panelCream)
	}

	eyeY := cy - rad*0.1
	for _, sx := range []float64{-1, 1} {
		ex := cx + sx*rad*0.36
		ui.FillEllipse(screen, ex, eyeY, rad*0.11, rad*0.16, ink)
		ui.FillEllipse(screen, ex-rad*0.03, eyeY-rad*0.06, rad*0.04, rad*0.04, white)
		ui.FillEllipse(screen, cx+sx*rad*0.6, cy+rad*0.3, rad*0.14, rad*0.09, cheekPink)
	}
	ui.FillEllipse(screen, cx, cy+rad*0.24, rad*0.12, rad*0.08, nose)
}

// drawSpines draws a hedgehog's crown of spines: spikes between radius
// inner and outer round cx, cy, over the top and the sides of the head.
func drawSpines(screen *ebiten.Image, cx, cy, inner, outer float64, clr color.Color) {
	const spikes = 9
	from, to := 0.8*math.Pi, 2.2*math.Pi
	var p vector.Path
	p.MoveTo(float32(cx), float32(cy))
	for i := 0; i <= 2*spikes; i++ {
		a := from + (to-from)*float64(i)/(2*spikes)
		rr := inner
		if i%2 == 1 {
			rr = outer
		}
		p.LineTo(float32(cx+rr*math.Cos(a)), float32(cy+rr*math.Sin(a)))
	}
	p.Close()
	ui.FillPath(screen, &p, clr)
}

// drawBackArrow draws a cocoa arrow pointing left, centred in r.
func drawBackArrow(screen *ebiten.Image, r geom.Rect, u float64) {
	cx, cy := (r.Min.X+r.Max.X)/2, (r.Min.Y+r.Max.Y)/2
	k := math.Min(r.Max.X-r.Min.X, r.Max.Y-r.Min.Y) * 0.32
	var p vector.Path
	p.MoveTo(float32(cx+k), float32(cy))
	p.LineTo(float32(cx-k), float32(cy))
	p.MoveTo(float32(cx-k*0.2), float32(cy-k*0.8))
	p.LineTo(float32(cx-k), float32(cy))
	p.LineTo(float32(cx-k*0.2), float32(cy+k*0.8))
	ui.StrokePath(screen, &p, 6*u, cocoa)
}

// drawFlag draws the flag of lang, 16 by 10, as big as fits centred in r:
// a yellow cross on blue for Swedish and a red and white cross over
// diagonals on navy for English. The flag of a language that is not the
// current one is faded.
func drawFlag(screen *ebiten.Image, r geom.Rect, lang i18n.Lang, u float64) {
	w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y
	fw := math.Min(w, h*1.6)
	fh := fw / 1.6
	x, y := r.Min.X+(w-fw)/2, r.Min.Y+(h-fh)/2
	area := image.Rect(int(math.Floor(x)), int(math.Floor(y)), int(math.Ceil(x+fw)), int(math.Ceil(y+fh)))
	// Drawing on the flag's own sub-image keeps the stripes inside it.
	dst, ok := screen.SubImage(area).(*ebiten.Image)
	if !ok || area.Empty() {
		return
	}
	rect := func(rx, ry, rw, rh float64, clr color.Color) {
		vector.FillRect(dst, float32(rx), float32(ry), float32(rw), float32(rh), clr, true)
	}
	switch lang {
	case i18n.Swedish:
		rect(x, y, fw, fh, swedenBlue)
		rect(x+fw*5/16, y, fw*2/16, fh, sunnyYellow)
		rect(x, y+fh*4/10, fw, fh*2/10, sunnyYellow)
	default:
		rect(x, y, fw, fh, navyBlue)
		var d vector.Path
		d.MoveTo(float32(x), float32(y))
		d.LineTo(float32(x+fw), float32(y+fh))
		d.MoveTo(float32(x+fw), float32(y))
		d.LineTo(float32(x), float32(y+fh))
		ui.StrokePath(dst, &d, fh*0.2, white)
		ui.StrokePath(dst, &d, fh*0.07, poppyRed)
		rect(x+fw/2-fh*0.17, y, fh*0.34, fh, white)
		rect(x, y+fh*0.33, fw, fh*0.34, white)
		rect(x+fw/2-fh*0.1, y, fh*0.2, fh, poppyRed)
		rect(x, y+fh*0.4, fw, fh*0.2, poppyRed)
	}
	cur := i18n.Language()
	if cur == "" {
		cur = i18n.Swedish
	}
	if lang != cur {
		rect(x, y, fw, fh, fadeCream)
	}
	vector.StrokeRect(dst, float32(x), float32(y), float32(fw), float32(fh), float32(2*u), cocoa, true)
}

// drawLabel draws s centred in r in face at size screen pixels, made
// smaller when it is too wide or too tall for r.
func drawLabel(screen *ebiten.Image, s string, face *text.GoTextFace, size float64, r geom.Rect, clr color.Color) {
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
	top := (r.Min.Y+r.Max.Y)/2 - engine.LineHeight(face)/2
	engine.DrawText(screen, s, face, (r.Min.X+r.Max.X)/2, top, text.AlignCenter, clr)
}

// fillTriangle fills the triangle with corners x1,y1, x2,y2 and x3,y3.
func fillTriangle(screen *ebiten.Image, x1, y1, x2, y2, x3, y3 float64, clr color.Color) {
	var p vector.Path
	p.MoveTo(float32(x1), float32(y1))
	p.LineTo(float32(x2), float32(y2))
	p.LineTo(float32(x3), float32(y3))
	p.Close()
	ui.FillPath(screen, &p, clr)
}

// splitBottom splits r into the part above a strip h high at its bottom,
// and the strip.
func splitBottom(r geom.Rect, h float64) (top, bottom geom.Rect) {
	h = math.Min(h, (r.Max.Y-r.Min.Y)/2)
	y := r.Max.Y - h
	return geom.Rect{Min: r.Min, Max: geom.Vec{X: r.Max.X, Y: y}},
		geom.Rect{Min: geom.Vec{X: r.Min.X, Y: y}, Max: r.Max}
}

// offset returns r moved down by dy.
func offset(r geom.Rect, dy float64) geom.Rect {
	d := geom.Vec{Y: dy}
	return geom.Rect{Min: r.Min.Add(d), Max: r.Max.Add(d)}
}
