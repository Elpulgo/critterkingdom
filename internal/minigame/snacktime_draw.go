package minigame

import (
	"image/color"
	"math"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
)

// Placeholder interface art drawn in code, in the Art Bible's colours from
// the Endesga 32 palette, the same as the dialogue box's, until the snack
// and heart art is exported.
var (
	backdrop    = color.NRGBA{0x18, 0x14, 0x25, 0x8c}
	panelCream  = color.NRGBA{0xea, 0xd4, 0xaa, 0xff}
	warmTaupe   = color.NRGBA{0xc2, 0x85, 0x69, 0xff}
	cocoa       = color.NRGBA{0x3e, 0x27, 0x31, 0xff}
	dropShadow  = color.NRGBA{0x18, 0x14, 0x25, 0x3c}
	white       = color.NRGBA{0xff, 0xff, 0xff, 0xff}
	sunnyYellow = color.NRGBA{0xfe, 0xe7, 0x61, 0xff}
	leafGreen   = color.NRGBA{0x3e, 0x89, 0x48, 0xff}
	poppyRed    = color.NRGBA{0xe4, 0x3b, 0x44, 0xff}
	heartPink   = color.NRGBA{0xf6, 0x75, 0x7a, 0xff}
	cookieTan   = color.NRGBA{0xe4, 0xa6, 0x72, 0xff}
	nutBrown    = color.NRGBA{0xb8, 0x6f, 0x50, 0xff}
	capBrown    = color.NRGBA{0x73, 0x3e, 0x39, 0xff}
	plainDisc   = color.NRGBA{0x8b, 0x9b, 0xb4, 0xff}
)

// Sizes of the drawing, in CSS pixels; they are multiplied by the unit.
const (
	// nameSize and nameWeight are the species name, as big and bold as a
	// villager's name in the dialogue box.
	nameSize   = 24
	nameWeight = 600

	panelRadius  = 16
	panelOutline = 3
	cardRadius   = 14
	cardOutline  = 3
	// highlightOutline is the outline of the highlighted snack's card.
	highlightOutline = 4
	// shadowDrop is how far the soft shadow under the panel and the cards
	// is offset downwards.
	shadowDrop = 4

	// pipRadius is a tries pip, pipGap the space between two pips.
	pipRadius = 7
	pipGap    = 10
	pipLine   = 2

	// wobbleSize is how far the giggled snack sways to each side at first,
	// and wobbleRate how many times a second it sways back and forth.
	wobbleSize = 6
	wobbleRate = 5

	// hearts is how many hearts rise from the right snack, heartSize their
	// half-width at full size and heartRise how far they rise.
	hearts    = 5
	heartSize = 12
	heartRise = 140
)

// DrawUI draws the overlay at the places LayoutSnackTime gives: a dimmed
// backdrop over the world, the panel with the species name, a pip for each
// try (filled while the try is left), and the three snack cards with the
// highlighted one yellow and outlined. A giggled snack sways, and hearts
// rise from the right snack. Once the round is done it draws nothing.
func (s *SnackTime) DrawUI(screen *ebiten.Image, ui engine.UI) {
	if s.done {
		return
	}
	u := ui.Unit
	if u <= 0 {
		u = 1
	}
	b := screen.Bounds()
	w, h := float64(b.Dx()), float64(b.Dy())
	l := LayoutSnackTime(w, h, u)

	vector.FillRect(screen, float32(b.Min.X), float32(b.Min.Y), float32(w), float32(h), backdrop, false)

	fillRoundRect(screen, offset(l.Panel, 0, shadowDrop*u), panelRadius*u, dropShadow)
	fillRoundRect(screen, l.Panel, panelRadius*u, panelCream)
	strokeRoundRect(screen, l.Panel, panelRadius*u, panelOutline*u, warmTaupe)

	if s.nameFace != nil {
		s.nameFace.Size = nameSize * u
		top := l.Name.Min.Y + (l.Name.Max.Y-l.Name.Min.Y-engine.LineHeight(s.nameFace))/2
		engine.DrawText(screen, speciesName(s.species), s.nameFace, (l.Name.Min.X+l.Name.Max.X)/2, top, text.AlignCenter, cocoa)
	}

	s.drawTries(screen, l.Tries, u)

	for i, r := range l.Icons {
		if i == s.giggled {
			r = offset(r, s.wobble()*u, 0)
		}
		s.drawCard(screen, r, i, u)
	}

	if s.phase == Hearts {
		s.drawHearts(screen, l.Icons[s.highlight], u)
	}
}

// DrawWorld draws nothing: Snack Time is all interface.
func (s *SnackTime) DrawWorld(engine.Canvas) {}

// speciesName returns the name of species sp in the player's language, or
// in English when it has none in that language.
func speciesName(sp *critter.Species) string {
	if n := sp.Name[string(i18n.Language())]; n != "" {
		return n
	}
	return sp.Name[string(i18n.English)]
}

// drawTries draws a row of critter.MaxTries pips centred in row: a filled
// green pip for each try left, and an empty ring for each try used.
func (s *SnackTime) drawTries(screen *ebiten.Image, row geom.Rect, u float64) {
	left := s.TriesLeft()
	width := (critter.MaxTries*2*pipRadius + (critter.MaxTries-1)*pipGap) * u
	x := (row.Min.X+row.Max.X-width)/2 + pipRadius*u
	y := (row.Min.Y + row.Max.Y) / 2
	for i := range critter.MaxTries {
		cx := x + float64(i)*(2*pipRadius+pipGap)*u
		if i < left {
			fillEllipse(screen, cx, y, pipRadius*u, pipRadius*u, leafGreen)
			continue
		}
		var p vector.Path
		p.Arc(float32(cx), float32(y), float32((pipRadius-pipLine/2)*u), 0, 2*math.Pi, vector.Clockwise)
		strokePath(screen, &p, pipLine*u, warmTaupe)
	}
}

// drawCard draws the card for snack i in r, with the snack's placeholder
// icon in the middle. The highlighted card is yellow with a thick cocoa
// outline.
func (s *SnackTime) drawCard(screen *ebiten.Image, r geom.Rect, i int, u float64) {
	fill, edge, width := panelCream, warmTaupe, cardOutline*u
	if i == s.highlight {
		fill, edge, width = sunnyYellow, cocoa, highlightOutline*u
	}
	fillRoundRect(screen, offset(r, 0, shadowDrop*u), cardRadius*u, dropShadow)
	fillRoundRect(screen, r, cardRadius*u, fill)
	strokeRoundRect(screen, r, cardRadius*u, width, edge)

	cx, cy := (r.Min.X+r.Max.X)/2, (r.Min.Y+r.Max.Y)/2
	drawSnack(screen, s.snacks[i].Icon, cx, cy, (r.Max.X-r.Min.X)*0.32)
}

// wobble returns how far, in CSS pixels, the giggled snack is swayed to the
// right now: a sway that dies down over the giggle or the hop-off, and none
// while the player is choosing or the critter is happy.
func (s *SnackTime) wobble() float64 {
	length := endTime
	switch s.phase {
	case Giggling:
		length = giggleTime
	case HoppingOff:
	default:
		return 0
	}
	fade := max(1-s.elapsed/length, 0)
	return wobbleSize * fade * math.Sin(2*math.Pi*wobbleRate*s.elapsed)
}

// drawHearts draws hearts rising from the snack card r, one after another,
// fading as they go up.
func (s *SnackTime) drawHearts(screen *ebiten.Image, r geom.Rect, u float64) {
	t := s.elapsed / endTime
	cx := (r.Min.X + r.Max.X) / 2
	side := r.Max.X - r.Min.X
	for i := range hearts {
		// Each heart starts a little after the one before and takes a bit
		// over half the reaction to rise.
		p := (t - float64(i)*0.1) / 0.6
		if p <= 0 || p >= 1 {
			continue
		}
		// Spread the hearts across the card, from left to right and back.
		spread := []float64{0, -0.3, 0.3, -0.15, 0.15}[i]
		x := cx + spread*side + math.Sin(p*2*math.Pi+float64(i))*side*0.06
		y := r.Min.Y + side*0.3 - p*heartRise*u
		size := heartSize * u * (0.6 + 0.4*p)
		c := heartPink
		c.A = uint8(255 * (1 - p*p))
		drawHeart(screen, x, y, size, c)
	}
}

// drawHeart fills a heart of half-width size centred on cx, cy.
func drawHeart(dst *ebiten.Image, cx, cy, size float64, clr color.Color) {
	x, y, k := float32(cx), float32(cy), float32(size)
	var p vector.Path
	p.MoveTo(x, y+0.9*k)
	p.CubicTo(x-1.4*k, y-0.1*k, x-0.6*k, y-1.1*k, x, y-0.4*k)
	p.CubicTo(x+0.6*k, y-1.1*k, x+1.4*k, y-0.1*k, x, y+0.9*k)
	p.Close()
	fillPath(dst, &p, clr)
}

// drawSnack draws the placeholder icon called name, about r from its centre
// cx, cy to its edge: "berry" is a red berry with a leaf, "cookie" a cookie
// with chocolate chips and "nut" an acorn. Any other name is a plain disc,
// so a snack without a drawing is still shown and can still be picked.
func drawSnack(dst *ebiten.Image, name string, cx, cy, r float64) {
	switch name {
	case "berry":
		fillEllipse(dst, cx+0.22*r, cy-0.82*r, 0.32*r, 0.16*r, leafGreen)
		fillEllipse(dst, cx, cy+0.08*r, 0.78*r, 0.78*r, poppyRed)
		fillEllipse(dst, cx-0.3*r, cy-0.22*r, 0.14*r, 0.14*r, white)
	case "cookie":
		fillEllipse(dst, cx, cy, r, r, cookieTan)
		for _, chip := range [][2]float64{{-0.4, -0.35}, {0.35, -0.3}, {0, 0.1}, {-0.35, 0.45}, {0.42, 0.4}} {
			fillEllipse(dst, cx+chip[0]*r, cy+chip[1]*r, 0.13*r, 0.13*r, cocoa)
		}
	case "nut":
		fillEllipse(dst, cx, cy+0.2*r, 0.62*r, 0.72*r, nutBrown)
		var stem vector.Path
		stem.MoveTo(float32(cx), float32(cy-0.5*r))
		stem.LineTo(float32(cx+0.12*r), float32(cy-0.9*r))
		strokePath(dst, &stem, 0.14*r, capBrown)
		fillEllipse(dst, cx, cy-0.22*r, 0.8*r, 0.36*r, capBrown)
	default:
		fillEllipse(dst, cx, cy, 0.8*r, 0.8*r, plainDisc)
	}
}

// offset returns r moved by dx, dy.
func offset(r geom.Rect, dx, dy float64) geom.Rect {
	d := geom.Vec{X: dx, Y: dy}
	return geom.Rect{Min: r.Min.Add(d), Max: r.Max.Add(d)}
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

// fillEllipse fills an ellipse centred on cx, cy with radii rx and ry.
func fillEllipse(dst *ebiten.Image, cx, cy, rx, ry float64, clr color.Color) {
	// k puts the control points of a cubic Bézier that follows a quarter
	// of a circle.
	const k = 0.5522847
	x, y, a, b := float32(cx), float32(cy), float32(rx), float32(ry)
	var p vector.Path
	p.MoveTo(x+a, y)
	p.CubicTo(x+a, y+k*b, x+k*a, y+b, x, y+b)
	p.CubicTo(x-k*a, y+b, x-a, y+k*b, x-a, y)
	p.CubicTo(x-a, y-k*b, x-k*a, y-b, x, y-b)
	p.CubicTo(x+k*a, y-b, x+a, y-k*b, x+a, y)
	p.Close()
	fillPath(dst, &p, clr)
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
