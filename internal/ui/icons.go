package ui

import (
	"image/color"
	"math"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// More placeholder colours from the Endesga 32 palette, for the icons.
var (
	berryWine    = color.NRGBA{0xa2, 0x26, 0x33, 0xff}
	hatBlue      = color.NRGBA{0x12, 0x4e, 0x89, 0xff}
	clay         = color.NRGBA{0xb8, 0x6f, 0x50, 0xff}
	cookieTan    = color.NRGBA{0xe4, 0xa6, 0x72, 0xff}
	chocolate    = color.NRGBA{0x73, 0x3e, 0x39, 0xff}
	stickerPink  = color.NRGBA{0xb5, 0x50, 0x88, 0xff}
	backpackRust = color.NRGBA{0xd7, 0x76, 0x43, 0xff}
	sunsetOrange = color.NRGBA{0xf7, 0x76, 0x22, 0xff}
	grassGreen   = color.NRGBA{0x63, 0xc7, 0x4d, 0xff}
	pondBlue     = color.NRGBA{0x00, 0x99, 0xdb, 0xff}
	pondDeep     = color.NRGBA{0x12, 0x4e, 0x89, 0xff}
	paleSky      = color.NRGBA{0x2c, 0xe8, 0xf5, 0xff}
	pineGreen    = color.NRGBA{0x26, 0x5c, 0x42, 0xff}
	caveDark     = color.NRGBA{0x26, 0x2b, 0x44, 0xff}
)

// DrawIcon draws the icon called name to fit a circle of radius r centred
// on cx, cy, with unit screen pixels per CSS pixel. It knows the step, item
// and interface icons "berry", "hat", "footsteps", "speech", "cookie",
// "sticker", "backpack", "back" and "heart", the habitat icons "meadow",
// "pond", "woods", "beach" and "cave", and the choice icons "check" and "cross"; any other name, the empty one
// included, draws a yellow star.
func DrawIcon(screen *ebiten.Image, name string, cx, cy, r, unit float64) {
	if !drawIcon(screen, name, cx, cy, r, unit) {
		drawStar(screen, cx, cy, r)
	}
}

// drawIcon draws the icon called name to fit a circle of radius r centred
// on cx, cy, and reports whether it knows the name. The choice icons are
// discs: "check" is a white tick on green and "cross" a white cross on red.
// It draws nothing for an unknown name, so a dialogue choice without a
// known icon keeps its button free of one.
func drawIcon(screen *ebiten.Image, name string, cx, cy, r, u float64) bool {
	switch name {
	case "check", "cross":
		drawChoiceIcon(screen, name == "check", cx, cy, r, u)
	case "berry":
		drawBerry(screen, cx, cy, r)
	case "hat":
		drawHat(screen, cx, cy, r)
	case "footsteps":
		drawFootsteps(screen, cx, cy, r)
	case "speech":
		drawSpeech(screen, cx, cy, r)
	case "cookie":
		drawCookie(screen, cx, cy, r)
	case "sticker":
		drawSticker(screen, cx, cy, r)
	case "backpack":
		drawBackpack(screen, cx, cy, r)
	case "back":
		drawBack(screen, cx, cy, r)
	case "meadow":
		drawMeadow(screen, cx, cy, r)
	case "pond":
		drawPond(screen, cx, cy, r)
	case "woods":
		drawWoods(screen, cx, cy, r)
	case "beach":
		drawBeach(screen, cx, cy, r)
	case "cave":
		drawCave(screen, cx, cy, r)
	case "heart":
		drawHeart(screen, cx, cy, r)
	default:
		return false
	}
	return true
}

// drawChoiceIcon draws a white tick on a green disc when check is true, and
// a white cross on a red disc otherwise.
func drawChoiceIcon(screen *ebiten.Image, check bool, cx, cy, r, u float64) {
	var p vector.Path
	if check {
		vector.FillCircle(screen, float32(cx), float32(cy), float32(r), leafGreen, true)
		p.MoveTo(float32(cx-0.45*r), float32(cy+0.02*r))
		p.LineTo(float32(cx-0.12*r), float32(cy+0.35*r))
		p.LineTo(float32(cx+0.48*r), float32(cy-0.3*r))
	} else {
		vector.FillCircle(screen, float32(cx), float32(cy), float32(r), poppyRed, true)
		k := 0.36 * r
		p.MoveTo(float32(cx-k), float32(cy-k))
		p.LineTo(float32(cx+k), float32(cy+k))
		p.MoveTo(float32(cx+k), float32(cy-k))
		p.LineTo(float32(cx-k), float32(cy+k))
	}
	strokePath(screen, &p, 5*u, white)
}

// drawBerry draws a round red berry with a shine, a stem and two leaves.
func drawBerry(screen *ebiten.Image, cx, cy, r float64) {
	by, br := cy+0.12*r, 0.72*r
	fillEllipse(screen, cx, by, br+0.08*r, br+0.08*r, berryWine)
	fillEllipse(screen, cx, by, br, br, poppyRed)
	fillEllipse(screen, cx-0.28*r, by-0.25*r, 0.14*r, 0.1*r, white)

	var stem vector.Path
	stem.MoveTo(float32(cx), float32(cy-0.5*r))
	stem.LineTo(float32(cx+0.1*r), float32(cy-0.88*r))
	strokePath(screen, &stem, 0.1*r, cocoa)
	for _, s := range []float64{-1, 1} {
		fillEllipse(screen, cx+s*0.24*r, cy-0.62*r, 0.26*r, 0.12*r, leafGreen)
	}
}

// drawHat draws a blue hat seen from the front: a wide brim, a rounded
// crown, a red band and a yellow flower.
func drawHat(screen *ebiten.Image, cx, cy, r float64) {
	fillEllipse(screen, cx, cy+0.45*r, 0.95*r, 0.24*r, hatBlue)
	crown := geom.Rect{Min: geom.Vec{X: cx - 0.55*r, Y: cy - 0.6*r}, Max: geom.Vec{X: cx + 0.55*r, Y: cy + 0.45*r}}
	fillRoundRect(screen, crown, 0.32*r, hatBlue)
	band := geom.Rect{Min: geom.Vec{X: cx - 0.55*r, Y: cy + 0.1*r}, Max: geom.Vec{X: cx + 0.55*r, Y: cy + 0.32*r}}
	fillRoundRect(screen, band, 0.04*r, poppyRed)
	fillEllipse(screen, cx+0.28*r, cy+0.21*r, 0.16*r, 0.16*r, sunnyYellow)
}

// drawFootsteps draws two paw prints walking up and to the right.
func drawFootsteps(screen *ebiten.Image, cx, cy, r float64) {
	s := 0.48 * r
	for _, p := range []geom.Vec{{X: cx - 0.38*r, Y: cy + 0.32*r}, {X: cx + 0.38*r, Y: cy - 0.32*r}} {
		fillEllipse(screen, p.X, p.Y+0.25*s, 0.5*s, 0.42*s, clay)
		for _, toe := range []geom.Vec{{X: -0.55, Y: -0.4}, {X: 0, Y: -0.65}, {X: 0.55, Y: -0.4}} {
			fillEllipse(screen, p.X+toe.X*s, p.Y+toe.Y*s, 0.22*s, 0.24*s, clay)
		}
	}
}

// drawSpeech draws a white speech bubble with a cocoa outline, a tail at
// the bottom left and three dots.
func drawSpeech(screen *ebiten.Image, cx, cy, r float64) {
	line := 0.1 * r
	bx, by, rx, ry := cx, cy-0.12*r, 0.9*r, 0.68*r
	var tail vector.Path
	tail.MoveTo(float32(cx-0.5*r), float32(cy+0.3*r))
	tail.LineTo(float32(cx-0.05*r), float32(cy+0.45*r))
	tail.LineTo(float32(cx-0.65*r), float32(cy+0.88*r))
	tail.Close()

	strokePath(screen, &tail, 2*line, cocoa)
	fillEllipse(screen, bx, by, rx+line, ry+line, cocoa)
	fillPath(screen, &tail, white)
	fillEllipse(screen, bx, by, rx, ry, white)
	for _, dx := range []float64{-0.4, 0, 0.4} {
		fillEllipse(screen, cx+dx*r, by, 0.11*r, 0.11*r, cocoa)
	}
}

// drawCookie draws a round biscuit with chocolate chips.
func drawCookie(screen *ebiten.Image, cx, cy, r float64) {
	fillEllipse(screen, cx, cy, 0.92*r, 0.92*r, clay)
	fillEllipse(screen, cx, cy, 0.82*r, 0.82*r, cookieTan)
	for _, c := range []geom.Vec{{X: -0.35, Y: -0.3}, {X: 0.3, Y: -0.38}, {X: 0, Y: 0.05}, {X: -0.32, Y: 0.4}, {X: 0.4, Y: 0.3}} {
		fillEllipse(screen, cx+c.X*r, cy+c.Y*r, 0.12*r, 0.11*r, chocolate)
	}
}

// drawSticker draws a white square sticker with a pink heart on it.
func drawSticker(screen *ebiten.Image, cx, cy, r float64) {
	edge := geom.Rect{Min: geom.Vec{X: cx - 0.8*r, Y: cy - 0.8*r}, Max: geom.Vec{X: cx + 0.8*r, Y: cy + 0.8*r}}
	fillRoundRect(screen, edge, 0.28*r, headGrey)
	fillRoundRect(screen, edge.Inset(0.08*r), 0.22*r, white)

	for _, s := range []float64{-1, 1} {
		fillEllipse(screen, cx+s*0.22*r, cy-0.14*r, 0.26*r, 0.26*r, stickerPink)
	}
	var p vector.Path
	p.MoveTo(float32(cx-0.47*r), float32(cy-0.06*r))
	p.LineTo(float32(cx+0.47*r), float32(cy-0.06*r))
	p.LineTo(float32(cx), float32(cy+0.5*r))
	p.Close()
	fillPath(screen, &p, stickerPink)
}

// drawBackpack draws an orange backpack with a handle, a flap with a
// yellow buckle and a front pocket.
func drawBackpack(screen *ebiten.Image, cx, cy, r float64) {
	var handle vector.Path
	handle.Arc(float32(cx), float32(cy-0.55*r), float32(0.3*r), math.Pi, 2*math.Pi, vector.Clockwise)
	strokePath(screen, &handle, 0.14*r, clay)

	body := geom.Rect{Min: geom.Vec{X: cx - 0.65*r, Y: cy - 0.58*r}, Max: geom.Vec{X: cx + 0.65*r, Y: cy + 0.88*r}}
	fillRoundRect(screen, body, 0.3*r, backpackRust)
	flap := geom.Rect{Min: body.Min, Max: geom.Vec{X: body.Max.X, Y: cy + 0.05*r}}
	fillRoundRect(screen, flap, 0.3*r, clay)
	pocket := geom.Rect{Min: geom.Vec{X: cx - 0.4*r, Y: cy + 0.28*r}, Max: geom.Vec{X: cx + 0.4*r, Y: cy + 0.72*r}}
	fillRoundRect(screen, pocket, 0.12*r, clay)
	fillEllipse(screen, cx, cy+0.05*r, 0.12*r, 0.12*r, sunnyYellow)
}

// drawBack draws a cocoa arrow pointing left, for going back.
func drawBack(screen *ebiten.Image, cx, cy, r float64) {
	var p vector.Path
	p.MoveTo(float32(cx+0.6*r), float32(cy))
	p.LineTo(float32(cx-0.55*r), float32(cy))
	p.MoveTo(float32(cx-0.1*r), float32(cy-0.48*r))
	p.LineTo(float32(cx-0.6*r), float32(cy))
	p.LineTo(float32(cx-0.1*r), float32(cy+0.48*r))
	strokePath(screen, &p, 0.2*r, cocoa)
}

// drawMeadow draws a placeholder meadow: a green hill under a yellow sun,
// with two red flowers in the grass.
func drawMeadow(screen *ebiten.Image, cx, cy, r float64) {
	fillEllipse(screen, cx+0.4*r, cy-0.45*r, 0.28*r, 0.28*r, sunnyYellow)
	fillEllipse(screen, cx, cy+0.5*r, 0.95*r, 0.55*r, grassGreen)
	fillEllipse(screen, cx-0.35*r, cy+0.75*r, 0.65*r, 0.3*r, leafGreen)
	for _, f := range []geom.Vec{{X: -0.4, Y: 0.25}, {X: 0.3, Y: 0.4}} {
		fillEllipse(screen, cx+f.X*r, cy+f.Y*r, 0.13*r, 0.13*r, poppyRed)
		fillEllipse(screen, cx+f.X*r, cy+f.Y*r, 0.05*r, 0.05*r, sunnyYellow)
	}
}

// drawPond draws a placeholder pond: blue water with a light ripple and a
// green lily pad with a pink flower.
func drawPond(screen *ebiten.Image, cx, cy, r float64) {
	fillEllipse(screen, cx, cy+0.1*r, 0.95*r, 0.7*r, pondDeep)
	fillEllipse(screen, cx, cy+0.08*r, 0.86*r, 0.62*r, pondBlue)
	fillEllipse(screen, cx-0.3*r, cy-0.2*r, 0.3*r, 0.08*r, paleSky)
	fillEllipse(screen, cx+0.3*r, cy+0.3*r, 0.34*r, 0.2*r, leafGreen)
	fillEllipse(screen, cx+0.24*r, cy+0.22*r, 0.1*r, 0.1*r, stickerPink)
}

// drawWoods draws a placeholder wood: a round green tree with a brown
// trunk, and a dark pine behind it.
func drawWoods(screen *ebiten.Image, cx, cy, r float64) {
	var pine vector.Path
	pine.MoveTo(float32(cx+0.45*r), float32(cy-0.85*r))
	pine.LineTo(float32(cx+0.9*r), float32(cy+0.55*r))
	pine.LineTo(float32(cx), float32(cy+0.55*r))
	pine.Close()
	fillPath(screen, &pine, pineGreen)
	trunk := geom.Rect{Min: geom.Vec{X: cx - 0.3*r, Y: cy + 0.05*r}, Max: geom.Vec{X: cx - 0.06*r, Y: cy + 0.9*r}}
	fillRoundRect(screen, trunk, 0.06*r, chocolate)
	fillEllipse(screen, cx-0.18*r, cy-0.2*r, 0.62*r, 0.55*r, leafGreen)
	fillEllipse(screen, cx-0.3*r, cy-0.35*r, 0.36*r, 0.3*r, grassGreen)
}

// drawBeach draws a placeholder beach: blue sea with a white wave above
// yellow sand with a red shell.
func drawBeach(screen *ebiten.Image, cx, cy, r float64) {
	fillEllipse(screen, cx, cy-0.15*r, 0.95*r, 0.65*r, pondBlue)
	var wave vector.Path
	wave.MoveTo(float32(cx-0.7*r), float32(cy-0.25*r))
	wave.QuadTo(float32(cx-0.35*r), float32(cy-0.5*r), float32(cx), float32(cy-0.25*r))
	wave.QuadTo(float32(cx+0.35*r), float32(cy), float32(cx+0.7*r), float32(cy-0.25*r))
	strokePath(screen, &wave, 0.1*r, white)
	fillEllipse(screen, cx, cy+0.5*r, 0.95*r, 0.45*r, cookieTan)
	fillEllipse(screen, cx+0.35*r, cy+0.55*r, 0.15*r, 0.11*r, poppyRed)
}

// drawCave draws a placeholder cave: a grey rock with a dark arched
// opening.
func drawCave(screen *ebiten.Image, cx, cy, r float64) {
	fillEllipse(screen, cx, cy+0.15*r, 0.95*r, 0.8*r, headOutline)
	fillEllipse(screen, cx-0.25*r, cy-0.2*r, 0.4*r, 0.3*r, headGrey)
	fillEllipse(screen, cx, cy+0.4*r, 0.42*r, 0.5*r, caveDark)
	fillEllipse(screen, cx, cy+0.85*r, 0.6*r, 0.12*r, headOutline)
}

// drawHeart draws a pink heart with a white outline, so it reads on a
// sticker as well as on a card.
func drawHeart(screen *ebiten.Image, cx, cy, r float64) {
	heart := func(k float64, c color.Color) {
		for _, s := range []float64{-1, 1} {
			fillEllipse(screen, cx+s*0.36*k, cy-0.28*k, 0.42*k, 0.42*k, c)
		}
		var p vector.Path
		p.MoveTo(float32(cx-0.76*k), float32(cy-0.14*k))
		p.LineTo(float32(cx+0.76*k), float32(cy-0.14*k))
		p.LineTo(float32(cx), float32(cy+0.8*k))
		p.Close()
		fillPath(screen, &p, c)
	}
	heart(r, white)
	heart(0.8*r, stickerPink)
}

// drawStar draws a yellow five-pointed star with an orange outline, the
// fallback for an icon name nothing else draws.
func drawStar(screen *ebiten.Image, cx, cy, r float64) {
	outer, inner := 0.9*r, 0.4*r
	cy += 0.06 * r
	var p vector.Path
	for i := range 10 {
		rad := outer
		if i%2 == 1 {
			rad = inner
		}
		a := -math.Pi/2 + float64(i)*math.Pi/5
		x, y := float32(cx+rad*math.Cos(a)), float32(cy+rad*math.Sin(a))
		if i == 0 {
			p.MoveTo(x, y)
		} else {
			p.LineTo(x, y)
		}
	}
	p.Close()
	strokePath(screen, &p, 0.16*r, sunsetOrange)
	fillPath(screen, &p, sunnyYellow)
}
