package world

import (
	"image/color"
	"math"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// swingStickTransform puts the ends of the stick drawing at the same
// distances from the swing origin as the original stick.
func swingStickTransform(p *pen, img *ebiten.Image, origin, dir geom.Vec, progress float64) ebiten.GeoM {
	b := img.Bounds()
	v := stickDir(dir, progress)
	size := (stickTo - stickFrom) / math.Hypot(70, 76)
	var g ebiten.GeoM
	g.Scale(128/float64(b.Dx()), 128/float64(b.Dy()))
	g.Translate(-28, -102)
	g.Scale(size, size)
	g.Rotate(math.Atan2(v.Y, v.X) - math.Atan2(-76, 70))
	start := origin.Add(v.Scale(stickFrom))
	g.Translate(start.X-p.camera.X, start.Y-p.camera.Y)
	g.Scale(p.c.Scale, p.c.Scale)
	g.Translate(p.c.OffX, p.c.OffY)
	return g
}

// drawSwing draws a swing along dir from origin, progress from 0 to 1 of the
// way through it: the fading swoosh and, in the critter's hand, the wand
// (icons/wand_64) when the swing shot a sparkle and the stick
// (icons/stick_64) otherwise.
func (s *Scene) drawSwing(origin, dir geom.Vec, progress float64) {
	v := stickDir(dir, progress)
	if progress > 0 {
		img := engine.RequireImage(s.scenery, "effects/swoosh_arc")
		b := img.Bounds()
		center := origin.Add(v.Scale(8))
		var op ebiten.DrawImageOptions
		op.GeoM.Translate(-float64(b.Dx())/2, -float64(b.Dy())/2)
		op.GeoM.Scale(32/float64(b.Dx()), 32/float64(b.Dy()))
		op.GeoM.Rotate(math.Atan2(v.Y, v.X))
		op.GeoM.Translate(center.X-s.pen.camera.X, center.Y-s.pen.camera.Y)
		op.GeoM.Scale(s.pen.c.Scale, s.pen.c.Scale)
		op.GeoM.Translate(s.pen.c.OffX, s.pen.c.OffY)
		op.ColorScale.ScaleAlpha(float32(swooshAlpha * (1 - progress)))
		op.Filter = ebiten.FilterLinear
		s.pen.c.Image.DrawImage(img, &op)
	}
	held := "icons/stick_64"
	if s.swingShot {
		held = "icons/wand_64"
	}
	img := engine.RequireImage(s.uiImages, held)
	op := ebiten.DrawImageOptions{GeoM: swingStickTransform(&s.pen, img, origin, dir, progress), Filter: ebiten.FilterLinear}
	s.pen.c.Image.DrawImage(img, &op)
}

// drawSparkleShot draws a sparkle in flight centred on pos: the hit spark,
// about sparkleSize wide, pulsing.
func (s *Scene) drawSparkleShot(pos geom.Vec) {
	w := sparkleSize * (0.85 + 0.15*math.Sin(2*sparklePace*s.elapsed))
	s.drawWorldImage("effects/hit_spark", pos.X-w/2, pos.Y-w/2, w, w)
}

func (s *Scene) drawSparkle(x, y, t, phase float64) {
	for i := range sparkleCount {
		a := 2 * math.Pi * float64(i) / sparkleCount
		size := math.Sin(sparklePace*t + phase + a)
		if size <= 0 {
			continue
		}
		sx := x + 7*math.Cos(a-math.Pi/2)
		sy := y + 6*math.Sin(a-math.Pi/2)
		w := 6 * size
		s.drawWorldImage("effects/hit_spark", sx-w/2, sy-w/2, w, w)
	}
}

// drawFriendFlowers draws the ring of flowers around a befriended boss,
// centred on x, y.
func (s *Scene) drawFriendFlowers(x, y float64) {
	for i := 0; i < 6; i++ {
		a := math.Pi * float64(i) / 3
		s.drawWorldImage("effects/flower", x+9*math.Cos(a)-3, y+7*math.Sin(a)-3, 6, 6)
	}
}

// The sizes of the particles of the bursts, in world pixels.
const (
	// dotRadius is the radius of a pop's white dot.
	dotRadius = 1.0
	// fxFlowerSize is the width and height of a poof's flower.
	fxFlowerSize = 6.0
	// fxHeartWidth is the width of a poof's heart.
	fxHeartWidth = 5.0
	// fxSparkleSize is the width and height of a sparkle burst's star.
	fxSparkleSize = 6.0
	// fxReach is how far a particle's drawing extends from its position.
	fxReach = fxFlowerSize / 2
)

// drawEffects draws the particles of the bursts under way that are near
// view: a pop's dots in white, flowers with the flower image, hearts in
// petalPink and a sparkle burst's stars with the hit spark image, each faded
// by its particle's alpha.
func (s *Scene) drawEffects(view geom.Rect) {
	near := view.Inset(-fxReach)
	s.particles = s.fx.appendParticles(s.particles[:0])
	for _, pt := range s.particles {
		if !near.Contains(pt.pos) {
			continue
		}
		switch pt.kind {
		case particleDot:
			s.pen.circle(pt.pos.X, pt.pos.Y, dotRadius, fade(white, pt.alpha))
		case particleFlower:
			img := engine.RequireImage(s.scenery, "effects/flower")
			h := fxFlowerSize / 2
			drawWorldImageFaded(&s.pen, img, pt.pos.X-h, pt.pos.Y-h, fxFlowerSize, fxFlowerSize, pt.alpha)
		case particleHeart:
			drawHeart(&s.pen, pt.pos, fxHeartWidth, fade(petalPink, pt.alpha))
		case particleSparkle:
			img := engine.RequireImage(s.scenery, "effects/hit_spark")
			h := fxSparkleSize / 2
			drawWorldImageFaded(&s.pen, img, pt.pos.X-h, pt.pos.Y-h, fxSparkleSize, fxSparkleSize, pt.alpha)
		}
	}
}

// drawHeart draws a heart w world pixels wide centred on c: two round lobes
// on top and a point below.
func drawHeart(p *pen, c geom.Vec, w float64, clr color.Color) {
	r := w / 4
	top := c.Y - w/4
	p.circle(c.X-r, top, r, clr)
	p.circle(c.X+r, top, r, clr)
	p.polygon(clr, c.X-2*r, top+r*0.3, c.X+2*r, top+r*0.3, c.X, c.Y+w/2)
}
