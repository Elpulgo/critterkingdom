package minigame

import (
	"image/color"
	"math"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The flowers' placeholder art, drawn in code in colours from the Endesga 32
// palette, as Snack Time's snacks are.
var (
	// flowerColours are the flowers' petals, left to right: poppy red,
	// sunny yellow and pond blue.
	flowerColours = [BounceFlowers]color.NRGBA{poppyRed, sunnyYellow, pondBlue}
	// flowerBright are the petals of a bouncing flower: the next lighter
	// colour of the palette, where there is one.
	flowerBright = [BounceFlowers]color.NRGBA{heartPink, sunnyYellow, skyCyan}
	// flowerMiddles are the middles of the flowers: yellow in the red and
	// the blue flower, orange in the yellow one.
	flowerMiddles = [BounceFlowers]color.NRGBA{sunnyYellow, foxOrange, sunnyYellow}

	pondBlue  = color.NRGBA{0x00, 0x99, 0xdb, 0xff}
	skyCyan   = color.NRGBA{0x2c, 0xe8, 0xf5, 0xff}
	foxOrange = color.NRGBA{0xf7, 0x76, 0x22, 0xff}
)

// Sizes of the flowers, in CSS pixels where they are multiplied by the unit
// and as parts of the flower's side where they are not.
const (
	// flowerHead is the radius of a flower's head, petals and all, and
	// flowerHeadY how far down its flower its middle is at rest.
	flowerHead  = 0.3
	flowerHeadY = 0.36
	// flowerBase is how far up from the bottom of its flower the stem
	// starts, and flowerStem the stem's width.
	flowerBase = 0.08
	flowerStem = 0.08
	// petals is how many petals a flower has.
	petals = 5
	// brightGrow is how much bigger a bouncing flower's head is.
	brightGrow = 1.1
	// flowerWobble is how far the head of the wrong flower sways to each
	// side at first, in CSS pixels.
	flowerWobble = 10
)

// DrawUI draws the overlay at the places LayoutBounce gives: a dimmed
// backdrop over the world, the panel with the species name, and the three
// flowers on their stems. The flower being shown, or pressed right, bounces
// up into the row above the flowers and brightens; the wrong flower sways
// after a mistake; hearts rise from the flowers once the round is won. While
// the child repeats the sequence the highlighted flower is outlined. Once
// the round is done it draws nothing.
func (b *FollowTheBounce) DrawUI(screen *ebiten.Image, ui engine.UI) {
	if b.done {
		return
	}
	u := ui.Unit
	if u <= 0 {
		u = 1
	}
	bounds := screen.Bounds()
	w, h := float64(bounds.Dx()), float64(bounds.Dy())
	l := LayoutBounce(w, h, u)

	vector.FillRect(screen, float32(bounds.Min.X), float32(bounds.Min.Y), float32(w), float32(h), backdrop, false)

	fillRoundRect(screen, offset(l.Panel, 0, shadowDrop*u), panelRadius*u, dropShadow)
	fillRoundRect(screen, l.Panel, panelRadius*u, panelCream)
	strokeRoundRect(screen, l.Panel, panelRadius*u, panelOutline*u, warmTaupe)

	if b.nameFace != nil {
		b.nameFace.Size = nameSize * u
		top := l.Name.Min.Y + (l.Name.Max.Y-l.Name.Min.Y-engine.LineHeight(b.nameFace))/2
		engine.DrawText(screen, speciesName(b.species), b.nameFace, (l.Name.Min.X+l.Name.Max.X)/2, top, text.AlignCenter, cocoa)
	}

	if b.phase == BounceRepeating {
		r := l.Flowers[b.highlight]
		strokeRoundRect(screen, r, cardRadius*u, highlightOutline*u, cocoa)
	}

	for i, r := range l.Flowers {
		lift := b.lift(i)
		var sway float64
		if b.phase == BounceOops && i == b.wrong {
			sway = b.wobble() * u
		}
		drawFlower(screen, r, i, lift*bounceRoom*u, sway, lift > 0)
	}

	if b.phase == BounceCheering {
		b.drawHearts(screen, l, u)
	}
}

// lift returns how high flower i is bounced right now, from 0 at rest to 1
// at the top of the row above the flowers: the flower being shown, and the
// flower pressed right last, rise and fall once over their bounce.
func (b *FollowTheBounce) lift(i int) float64 {
	if flower, p := b.shown(); flower == i {
		return math.Sin(math.Pi * p)
	}
	if b.hopped == i {
		return math.Sin(math.Pi * min(b.hopTime/bounceHopTime, 1))
	}
	return 0
}

// wobble returns how far, in CSS pixels, the head of the wrong flower is
// swayed to the right now: a sway that dies down over the oops.
func (b *FollowTheBounce) wobble() float64 {
	fade := max(1-b.elapsed/giggleTime, 0)
	return flowerWobble * fade * math.Sin(2*math.Pi*wobbleRate*b.elapsed)
}

// drawFlower draws flower i in r: a soft shadow on the ground, a stem with
// a leaf, and a head of petals around a round middle. The head is raised by
// rise and moved right by sway, both in screen pixels, with the stem bending
// to follow it; a bright flower has lighter, bigger petals with a white glow
// behind them.
func drawFlower(dst *ebiten.Image, r geom.Rect, i int, rise, sway float64, bright bool) {
	side := r.Max.X - r.Min.X
	cx := (r.Min.X + r.Max.X) / 2
	baseY := r.Max.Y - flowerBase*side
	headX, headY := cx+sway, r.Min.Y+flowerHeadY*side-rise
	head := flowerHead * side

	fillEllipse(dst, cx, baseY, 0.3*side, 0.06*side, dropShadow)

	var stem vector.Path
	stem.MoveTo(float32(cx), float32(baseY))
	stem.QuadTo(float32(cx), float32((baseY+headY)/2), float32(headX), float32(headY))
	strokePath(dst, &stem, flowerStem*side, leafGreen)
	fillEllipse(dst, cx+0.12*side, baseY-0.2*side, 0.12*side, 0.05*side, leafGreen)

	petal := flowerColours[i]
	if bright {
		head *= brightGrow
		petal = flowerBright[i]
		fillEllipse(dst, headX, headY, 1.1*head, 1.1*head, white)
	}
	for k := range petals {
		a := 2*math.Pi*float64(k)/petals - math.Pi/2
		fillEllipse(dst, headX+0.58*head*math.Cos(a), headY+0.58*head*math.Sin(a), 0.42*head, 0.42*head, petal)
	}
	fillEllipse(dst, headX, headY, 0.38*head, 0.38*head, flowerMiddles[i])
	fillEllipse(dst, headX-0.12*head, headY-0.12*head, 0.1*head, 0.1*head, white)
}

// drawHearts draws hearts rising from the heads of the flowers, two from
// each, one after another from left to right, fading as they go up.
func (b *FollowTheBounce) drawHearts(screen *ebiten.Image, l BounceLayout, u float64) {
	t := b.elapsed / endTime
	for i, r := range l.Flowers {
		side := r.Max.X - r.Min.X
		cx := (r.Min.X + r.Max.X) / 2
		for k := range 2 {
			// Each heart starts a little after the one before and takes
			// half the cheer to rise.
			p := (t - float64(i)*0.12 - float64(k)*0.25) / 0.5
			if p <= 0 || p >= 1 {
				continue
			}
			x := cx + math.Sin(p*2*math.Pi+float64(i+k))*side*0.1
			y := r.Min.Y + flowerHeadY*side - p*heartRise*u
			c := heartPink
			c.A = uint8(255 * (1 - p*p))
			drawHeart(screen, x, y, heartSize*u*(0.6+0.4*p), c)
		}
	}
}
