package world

import (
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
	img := engine.RequireImage(s.uiImages, "icons/stick_64")
	op := ebiten.DrawImageOptions{GeoM: swingStickTransform(&s.pen, img, origin, dir, progress), Filter: ebiten.FilterLinear}
	s.pen.c.Image.DrawImage(img, &op)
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

func (s *Scene) drawPoofFlowers(x, y float64) {
	for i := 0; i < 6; i++ {
		a := math.Pi * float64(i) / 3
		s.drawWorldImage("effects/flower", x+9*math.Cos(a)-3, y+7*math.Sin(a)-3, 6, 6)
	}
}
