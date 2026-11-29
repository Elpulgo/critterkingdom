package ui

import (
	"image/color"
	"math"
	"math/rand/v2"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"
)

// confettiPieces is how many pieces of confetti fall at once.
const confettiPieces = 48

// Confetti motion. Positions are fractions of the screen, so the rain looks
// the same on every screen size: x runs from 0 at the left edge to 1 at the
// right, y from 0 at the top to 1 at the bottom.
const (
	// confettiMinFall and confettiMaxFall are a piece's falling speed, in
	// screen heights per second.
	confettiMinFall = 0.22
	confettiMaxFall = 0.42
	// confettiSway is how far a piece drifts left and right of its line,
	// in screen widths, and confettiSwayRate how fast, in radians per
	// second.
	confettiSway     = 0.02
	confettiSwayRate = 3.0
	// confettiMaxSpin is a piece's fastest turn, in radians per second.
	confettiMaxSpin = 6.0
	// confettiTop is where a piece starts again once it has fallen past
	// confettiBottom, just out of sight above and below the screen.
	confettiTop    = -0.05
	confettiBottom = 1.05
)

// Sizes of a confetti piece, in CSS pixels; they are multiplied by the unit.
const (
	confettiWidth  = 8
	confettiHeight = 13
)

// confettiColours are the colours a piece can be.
var confettiColours = [...]color.NRGBA{sunnyYellow, poppyRed, leafGreen, hatBlue, stickerPink, sunsetOrange}

// piece is one piece of confetti.
type piece struct {
	// x and y are the centre of the piece's line, as fractions of the
	// screen; sway moves it off that line.
	x, y  float64
	fall  float64
	phase float64
	angle float64
	spin  float64
	// colour indexes confettiColours.
	colour int
}

// confetti is a rain of coloured paper pieces that fall, sway and spin, and
// start again at the top once they have fallen past the bottom. All of its
// randomness comes from the rng it is given and all of its motion from the
// tick lengths it is advanced by, so the same seed and the same ticks give
// the same pieces.
type confetti struct {
	rng    *rand.Rand
	pieces [confettiPieces]piece
	// path is reused to draw every piece, so drawing does not allocate a
	// new one per piece and frame.
	path vector.Path
}

// newConfetti returns confetti whose pieces are spread over the screen's
// width and up to one screen height above it, so they rain in from the top.
func newConfetti(rng *rand.Rand) *confetti {
	c := &confetti{rng: rng}
	for i := range c.pieces {
		c.pieces[i] = c.spawn(-rng.Float64())
	}
	return c
}

// spawn returns a new piece at height y with a random place, speed, sway,
// turn and colour.
func (c *confetti) spawn(y float64) piece {
	return piece{
		x:      c.rng.Float64(),
		y:      y,
		fall:   confettiMinFall + c.rng.Float64()*(confettiMaxFall-confettiMinFall),
		phase:  c.rng.Float64() * 2 * math.Pi,
		angle:  c.rng.Float64() * 2 * math.Pi,
		spin:   (2*c.rng.Float64() - 1) * confettiMaxSpin,
		colour: c.rng.IntN(len(confettiColours)),
	}
}

// update moves every piece on by dt seconds and starts the ones that have
// fallen past the bottom again at the top.
func (c *confetti) update(dt float64) {
	for i := range c.pieces {
		p := &c.pieces[i]
		p.y += p.fall * dt
		p.phase += confettiSwayRate * dt
		p.angle += p.spin * dt
		if p.y > confettiBottom {
			*p = c.spawn(confettiTop)
		}
	}
}

// draw draws every piece on screen as a small turned rectangle, with u
// screen pixels per CSS pixel.
func (c *confetti) draw(screen *ebiten.Image, u float64) {
	b := screen.Bounds()
	w, h := float64(b.Dx()), float64(b.Dy())
	hw, hh := confettiWidth*u/2, confettiHeight*u/2
	for i := range c.pieces {
		p := &c.pieces[i]
		cx := float64(b.Min.X) + (p.x+confettiSway*math.Sin(p.phase))*w
		cy := float64(b.Min.Y) + p.y*h
		// The height is squashed by the turn too, so a piece seems to
		// flutter as it spins.
		sin, cos := math.Sincos(p.angle)
		ry := hh * math.Abs(math.Cos(p.phase))
		c.path.Reset()
		for k, corner := range [4][2]float64{{-hw, -ry}, {hw, -ry}, {hw, ry}, {-hw, ry}} {
			x := float32(cx + corner[0]*cos - corner[1]*sin)
			y := float32(cy + corner[0]*sin + corner[1]*cos)
			if k == 0 {
				c.path.MoveTo(x, y)
			} else {
				c.path.LineTo(x, y)
			}
		}
		c.path.Close()
		fillPath(screen, &c.path, confettiColours[p.colour])
	}
}
