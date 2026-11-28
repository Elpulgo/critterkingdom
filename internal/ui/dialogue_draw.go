package ui

import (
	"image"
	"image/color"
	"math"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// Colours for interface elements that are still drawn in code.
var (
	warmTaupe     = color.NRGBA{0xc2, 0x85, 0x69, 0xff}
	portraitPeach = color.NRGBA{0xe8, 0xb7, 0x96, 0xff}
	cocoa         = color.NRGBA{0x3e, 0x27, 0x31, 0xff}
	white         = color.NRGBA{0xff, 0xff, 0xff, 0xff}
	poppyRed      = color.NRGBA{0xe4, 0x3b, 0x44, 0xff}
)

// Sizes of the drawing, in CSS pixels; they are multiplied by the unit.
const (
	// nameSize and nameWeight are the villager's name: a little smaller
	// than the dialogue text, so it fits its row, and bolder.
	nameSize   = 24
	nameWeight = 600
	// choiceSize and choiceWeight are a choice button's text. Text too
	// wide for its button is drawn smaller to fit.
	choiceSize   = 24
	choiceWeight = 600

	cardRadius   = 12
	cardOutline  = 2
	buttonRadius = 14
	// highlightOutline is the outline of the highlighted choice button.
	highlightOutline = 4

	// iconSize is the round choice icon, buttonInset the gap between a
	// button's edge and its icon or text.
	iconSize    = 40
	buttonInset = 14

	// arrowWidth is the width of the "next" arrow, drawn in the panel's
	// bottom padding under the end of the text.
	arrowWidth = 14
)

// DrawUI draws the dialogue box at the places LayoutDialogue gives: the
// panel, the portrait card with the villager's face, the name, the part of
// the page typed so far and, on a question, the choice buttons. A small
// arrow shows that a tap goes on once the page is fully shown.
func (d *Dialogue) DrawUI(screen *ebiten.Image, ui engine.UI) {
	if d.runner.Done() {
		return
	}
	u := ui.Unit
	if u <= 0 {
		u = 1
	}
	b := screen.Bounds()
	choices := d.Choices()
	l := LayoutDialogue(float64(b.Dx()), float64(b.Dy()), u, len(choices))

	engine.RequireImage(d.images, "panel")
	drawPanelImage(screen, d.panels["panel"], l.Box, 16*u)

	fillRoundRect(screen, l.Portrait, cardRadius*u, portraitPeach)
	strokeRoundRect(screen, l.Portrait, cardRadius*u, cardOutline*u, warmTaupe)
	portrait := d.portraits[d.Face()]
	if portrait == nil {
		portrait = d.portraits["neutral"]
	}
	if portrait == nil {
		portrait = engine.RequireImage(d.portraits, "neutral")
	}
	bounds := portrait.Bounds()
	var g ebiten.GeoM
	g.Scale((l.Portrait.Max.X-l.Portrait.Min.X)/float64(bounds.Dx()), (l.Portrait.Max.Y-l.Portrait.Min.Y)/float64(bounds.Dy()))
	g.Translate(l.Portrait.Min.X, l.Portrait.Min.Y)
	screen.DrawImage(portrait, &ebiten.DrawImageOptions{GeoM: g, Filter: ebiten.FilterLinear})

	d.nameFace.Size = nameSize * u
	nameTop := l.Name.Min.Y + (l.Name.Max.Y-l.Name.Min.Y-engine.LineHeight(d.nameFace))/2
	engine.DrawText(screen, d.Name(), d.nameFace, l.Name.Min.X, nameTop, text.AlignStart, cocoa)

	// The face is sized to the unit by Update, which wraps the text with it.
	engine.DrawText(screen, d.Text(), d.face, l.Text.Min.X, l.Text.Min.Y, text.AlignStart, cocoa)

	if len(choices) == 0 {
		if d.typer != nil && d.typer.Done() {
			engine.DrawImageRect(screen, engine.RequireImage(d.images, "arrow_next"), l.Text.Max.X-arrowWidth*u, l.Box.Max.Y-(boxPadding+2)*u, arrowWidth*u, arrowWidth*u, 1)
		}
		return
	}
	hi := d.Highlighted()
	for i, c := range choices {
		d.drawChoice(screen, l.Choices[i], c, i == hi, u)
	}
}

// drawChoice draws one choice button in r: its icon on the left, if it has
// one, and its text centred in the rest. The highlighted button is yellow
// with a thick cocoa outline.
func (d *Dialogue) drawChoice(screen *ebiten.Image, r geom.Rect, c Choice, highlighted bool, u float64) {
	button := "button"
	if highlighted {
		button = "button_pressed"
	}
	engine.RequireImage(d.images, button)
	drawPanelImage(screen, d.panels[button], r, 16*u)
	if highlighted {
		strokeRoundRect(screen, r, buttonRadius*u, highlightOutline*u, cocoa)
	}

	left := r.Min.X + buttonInset*u
	cy := (r.Min.Y + r.Max.Y) / 2
	iconDrawn := false
	if c.Icon == "check" {
		engine.DrawImageRect(screen, engine.RequireImage(d.images, "checkmark"), left, cy-iconSize*u/2, iconSize*u, iconSize*u, 1)
		iconDrawn = true
	} else {
		iconDrawn = drawIcon(screen, c.Icon, left+iconSize*u/2, cy, iconSize*u/2, u)
	}
	if iconDrawn {
		left += iconSize*u + buttonInset*u/2
	}
	right := r.Max.X - buttonInset*u

	d.choiceFace.Size = choiceSize * u
	if w := text.Advance(c.Text, d.choiceFace); w > right-left {
		d.choiceFace.Size *= (right - left) / w
	}
	top := cy - engine.LineHeight(d.choiceFace)/2
	engine.DrawText(screen, c.Text, d.choiceFace, (left+right)/2, top, text.AlignCenter, cocoa)
}

type panelImage [3][3]*ebiten.Image

func slicePanelImage(img *ebiten.Image) panelImage {
	b := img.Bounds()
	source := min(b.Dx(), b.Dy()) / 4
	xs := []int{b.Min.X, b.Min.X + source, b.Max.X - source, b.Max.X}
	ys := []int{b.Min.Y, b.Min.Y + source, b.Max.Y - source, b.Max.Y}
	var result panelImage
	for row := 0; row < 3; row++ {
		for col := 0; col < 3; col++ {
			result[row][col] = img.SubImage(image.Rect(xs[col], ys[row], xs[col+1], ys[row+1])).(*ebiten.Image)
		}
	}
	return result
}

// drawPanelImage preserves the rounded corners when panels are stretched.
func drawPanelImage(dst *ebiten.Image, parts panelImage, r geom.Rect, corner float64) {
	corner = math.Min(corner, math.Min((r.Max.X-r.Min.X)/2, (r.Max.Y-r.Min.Y)/2))
	dx := []float64{r.Min.X, r.Min.X + corner, r.Max.X - corner, r.Max.X}
	dy := []float64{r.Min.Y, r.Min.Y + corner, r.Max.Y - corner, r.Max.Y}
	for row := 0; row < 3; row++ {
		for col := 0; col < 3; col++ {
			engine.DrawImageRect(dst, parts[row][col], dx[col], dy[row], dx[col+1]-dx[col], dy[row+1]-dy[row], 1)
		}
	}
}

// drawIcon draws the choice icon called name as a disc of radius r centred
// on cx, cy, and reports whether it knows the name. "cross" is a white
// cross on red.
func drawIcon(screen *ebiten.Image, name string, cx, cy, r, u float64) bool {
	var p vector.Path
	switch name {
	case "cross":
		vector.FillCircle(screen, float32(cx), float32(cy), float32(r), poppyRed, true)
		k := 0.36 * r
		p.MoveTo(float32(cx-k), float32(cy-k))
		p.LineTo(float32(cx+k), float32(cy+k))
		p.MoveTo(float32(cx+k), float32(cy-k))
		p.LineTo(float32(cx-k), float32(cy+k))
	default:
		return false
	}
	strokePath(screen, &p, 5*u, white)
	return true
}

// roundRect returns the outline of r with corners rounded to radius.
func roundRect(r geom.Rect, radius float64) *vector.Path {
	left, top := float32(r.Min.X), float32(r.Min.Y)
	right, bottom := float32(r.Max.X), float32(r.Max.Y)
	rad := float32(math.Min(radius, math.Min(r.Max.X-r.Min.X, r.Max.Y-r.Min.Y)/2))
	var p vector.Path
	p.MoveTo(left+rad, top)
	p.LineTo(right-rad, top)
	p.ArcTo(right, top, right, top+rad, rad)
	p.LineTo(right, bottom-rad)
	p.ArcTo(right, bottom, right-rad, bottom, rad)
	p.LineTo(left+rad, bottom)
	p.ArcTo(left, bottom, left, bottom-rad, rad)
	p.LineTo(left, top+rad)
	p.ArcTo(left, top, left+rad, top, rad)
	p.Close()
	return &p
}

func fillRoundRect(dst *ebiten.Image, r geom.Rect, radius float64, clr color.Color) {
	fillPath(dst, roundRect(r, radius), clr)
}

// strokeRoundRect outlines r, rounded to radius, with a line width wide
// that lies inside r, so the outline does not grow the shape.
func strokeRoundRect(dst *ebiten.Image, r geom.Rect, radius, width float64, clr color.Color) {
	strokePath(dst, roundRect(r.Inset(width/2), radius-width/2), width, clr)
}

func fillPath(dst *ebiten.Image, p *vector.Path, clr color.Color) {
	op := &vector.DrawPathOptions{AntiAlias: true}
	op.ColorScale.ScaleWithColor(clr)
	vector.FillPath(dst, p, nil, op)
}

// strokePath draws p with a line width wide, with round ends and corners.
func strokePath(dst *ebiten.Image, p *vector.Path, width float64, clr color.Color) {
	so := &vector.StrokeOptions{
		Width:    float32(width),
		LineCap:  vector.LineCapRound,
		LineJoin: vector.LineJoinRound,
	}
	op := &vector.DrawPathOptions{AntiAlias: true}
	op.ColorScale.ScaleWithColor(clr)
	vector.StrokePath(dst, p, so, op)
}
