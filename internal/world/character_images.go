package world

import (
	"math"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/colorm"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

func posedCharacterTop(poses []anim.PartPose) float64 {
	return math.Min(-float64(critterHeight), posedPartsTop(poses))
}

func posedPartsTop(poses []anim.PartPose) float64 {
	top := 0.0
	for _, pp := range poses {
		if pp.Name == "eyes_closed" || pp.Name == "eyes_happy" {
			continue
		}
		for _, x := range []float64{pp.Box.Min.X, pp.Box.Max.X} {
			for _, y := range []float64{pp.Box.Min.Y, pp.Box.Max.Y} {
				top = math.Min(top, pp.Apply(geom.Vec{X: x, Y: y}).Y)
			}
		}
	}
	return top
}

// partImageTransform maps image pixels through the same pose as placeholder
// parts, then from world coordinates onto the canvas.
func partImageTransform(p *pen, feet geom.Vec, pp anim.PartPose, width, height int) ebiten.GeoM {
	var g ebiten.GeoM
	g.Scale((pp.Box.Max.X-pp.Box.Min.X)/float64(width), (pp.Box.Max.Y-pp.Box.Min.Y)/float64(height))
	g.Translate(pp.Box.Min.X-pp.Pivot.X, pp.Box.Min.Y-pp.Pivot.Y)
	g.Scale(pp.ScaleX, pp.ScaleY)
	g.Rotate(pp.Turn)
	g.Translate(pp.Pivot.X+pp.Offset.X, pp.Pivot.Y+pp.Offset.Y)
	if pp.Mirrored {
		g.Scale(-1, 1)
	}
	g.Translate(feet.X-p.camera.X, feet.Y-p.camera.Y)
	g.Scale(p.c.Scale, p.c.Scale)
	g.Translate(p.c.OffX, p.c.OffY)
	return g
}

func drawCharacterImages(p *pen, feet geom.Vec, poses []anim.PartPose, images map[string]*ebiten.Image) {
	p.ellipse(feet.X, feet.Y, 5, 2, shadow)
	drawCharacterParts(p, feet, poses, images, faceDefault)
}

type characterFace int

const (
	faceDefault characterFace = iota
	faceHappy
	faceClosed
)

func visiblePart(name string, face characterFace, hasClosed, hasHappyMouth bool) bool {
	switch name {
	case "eyes_happy":
		return false
	case "eyes_closed":
		return face == faceClosed
	case "eyes":
		return face != faceClosed || !hasClosed
	case "mouth_happy":
		return face == faceHappy
	case "mouth":
		return face != faceHappy || !hasHappyMouth
	case "brows":
		return face == faceDefault
	}
	return true
}

func drawCharacterParts(p *pen, feet geom.Vec, poses []anim.PartPose, images map[string]*ebiten.Image, face characterFace) {
	hasClosed, hasHappyMouth := false, false
	for _, pp := range poses {
		hasClosed = hasClosed || pp.Name == "eyes_closed"
		hasHappyMouth = hasHappyMouth || pp.Name == "mouth_happy"
	}
	for _, pp := range poses {
		if !visiblePart(pp.Name, face, hasClosed, hasHappyMouth) {
			continue
		}
		if pp.Name == "eyes" && face == faceClosed && !hasClosed {
			pp.ScaleY *= 0.1
		}
		img := images[pp.Image]
		bounds := img.Bounds()
		g := partImageTransform(p, feet, pp, bounds.Dx(), bounds.Dy())
		flash := math.Max(0, math.Min(1, pp.Flash))
		if flash == 0 {
			p.c.Image.DrawImage(img, &ebiten.DrawImageOptions{GeoM: g, Filter: ebiten.FilterLinear})
			continue
		}
		var color colorm.ColorM
		color.Scale(1-flash, 1-flash, 1-flash, 1)
		color.Translate(flash, flash, flash, 0)
		colorm.DrawImage(p.c.Image, img, color, &colorm.DrawImageOptions{GeoM: g, Filter: ebiten.FilterLinear})
	}
}
