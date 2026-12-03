package world

import (
	"fmt"
	"image"
	"math"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/colorm"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/avatar"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// CritterImages readies the part images of a playable critter for drawing:
// images are the part images of layout as a CharacterImageLoader returns
// them, and the fur parts are drawn in the coat with the id coatID of
// species, recoloured once by avatar.RecolourParts. It returns the images
// keyed by image name, or an error naming the first image a part of the
// down, up or side view has none for. NewScene uses it for the player's
// critter, and the title for its critter previews.
func CritterImages(layout anim.Layout, images map[string]image.Image, species, coatID string) (map[string]*ebiten.Image, error) {
	images = avatar.RecolourParts(layout, images, species, coatID)
	ready := make(map[string]*ebiten.Image, len(images))
	for _, view := range []string{anim.ViewDown, anim.ViewUp, anim.ViewSide} {
		for _, part := range layout.View(view).Parts {
			if _, exists := ready[part.Image]; exists {
				continue
			}
			img, ok := images[part.Image]
			if !ok || img == nil || img.Bounds().Empty() {
				return nil, fmt.Errorf("missing image %q", part.Image)
			}
			ready[part.Image] = ebiten.NewImageFromImage(img)
		}
	}
	return ready, nil
}

// DrawCharacterPreview draws character on dst standing still and facing
// down, at the start of its idle animation, as large as fits centred in r,
// with images as CritterImages returns them. It draws the parts as the world
// draws the critter, without its shadow, so a preview matches the critter
// that plays.
func DrawCharacterPreview(dst *ebiten.Image, r geom.Rect, character anim.Character, images map[string]*ebiten.Image) {
	poses := character.Idle.Pose(character.Layout.View(anim.ViewDown), 0)
	box, ok := posedBounds(poses)
	w, h := box.Max.X-box.Min.X, box.Max.Y-box.Min.Y
	rw, rh := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y
	if !ok || w <= 0 || h <= 0 || rw <= 0 || rh <= 0 {
		return
	}
	scale := math.Min(rw/w, rh/h)
	// The feet are the world origin; the middle of the parts lands on the
	// middle of r.
	mid := box.Min.Add(box.Max).Scale(0.5)
	p := &pen{c: engine.Canvas{
		Image: dst,
		Scale: scale,
		OffX:  (r.Min.X+r.Max.X)/2 - mid.X*scale,
		OffY:  (r.Min.Y+r.Max.Y)/2 - mid.Y*scale,
	}}
	drawCharacterParts(p, geom.Vec{}, poses, images, faceDefault)
}

// posedBounds returns the box round the parts of poses that are drawn with
// the default face, measured from the feet, and false when none is.
func posedBounds(poses []anim.PartPose) (geom.Rect, bool) {
	hasClosed, hasHappyMouth := false, false
	for _, pp := range poses {
		hasClosed = hasClosed || pp.Name == "eyes_closed"
		hasHappyMouth = hasHappyMouth || pp.Name == "mouth_happy"
	}
	box, found := geom.Rect{}, false
	for _, pp := range poses {
		if !visiblePart(pp.Name, faceDefault, hasClosed, hasHappyMouth) {
			continue
		}
		for _, x := range []float64{pp.Box.Min.X, pp.Box.Max.X} {
			for _, y := range []float64{pp.Box.Min.Y, pp.Box.Max.Y} {
				q := pp.Apply(geom.Vec{X: x, Y: y})
				if !found {
					box, found = geom.Rect{Min: q, Max: q}, true
					continue
				}
				box.Min.X, box.Min.Y = math.Min(box.Min.X, q.X), math.Min(box.Min.Y, q.Y)
				box.Max.X, box.Max.Y = math.Max(box.Max.X, q.X), math.Max(box.Max.Y, q.Y)
			}
		}
	}
	return box, found
}

func posedCharacterTop(poses []anim.PartPose) float64 {
	return math.Min(-float64(critterHeight), posedPartsTop(poses))
}

func posedPartsTop(poses []anim.PartPose) float64 {
	top := 0.0
	for _, pp := range poses {
		if pp.Name == "eyes_closed" || pp.Name == "eyes_happy" {
			continue
		}
		for _, x := range [2]float64{pp.Box.Min.X, pp.Box.Max.X} {
			for _, y := range [2]float64{pp.Box.Min.Y, pp.Box.Max.Y} {
				top = math.Min(top, pp.Apply(geom.Vec{X: x, Y: y}).Y)
			}
		}
	}
	return top
}

// partImageTransform maps image pixels through the part's pose, then from
// world coordinates onto the canvas.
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

// hatSize is how large a hat is drawn, in world pixels: its 128 by 128 px
// drawing at 8 px per world pixel, as docs/ART-BIBLE.md sizes hats.
var hatSize = geom.Vec{X: 16, Y: 16}

// SetHat makes the critter wear the hat with the item id id, drawn on its
// head from the WithHatImages image of that id; "" takes the hat off. The
// scene does not check the id: a hat it has no image for is not drawn, and
// the critter looks bare-headed.
func (s *Scene) SetHat(id string) {
	s.hat = id
}

// Hat returns the item id of the hat SetHat last put on the critter, or ""
// when it wears none.
func (s *Scene) Hat() string {
	return s.hat
}

// drawHat draws the hat the critter wears over its parts posed by poses,
// with its feet at feet: placed on the head by anim.HatPose, so it moves,
// turns, flashes and mirrors with the head. It draws nothing when no hat is
// worn, the scene has no image for it, or the critter has no head.
func (s *Scene) drawHat(feet geom.Vec, poses []anim.PartPose) {
	if s.hat == "" {
		return
	}
	img, ok := s.hatImages[s.hat]
	if !ok || img == nil {
		return
	}
	pp, ok := anim.HatPose(poses, hatSize)
	if !ok {
		return
	}
	drawPart(&s.pen, feet, pp, img)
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
		drawPart(p, feet, pp, images[pp.Image])
	}
}

// drawPart draws img as the part posed by pp, for a character with its feet
// at feet, blended toward white by the pose's flash.
func drawPart(p *pen, feet geom.Vec, pp anim.PartPose, img *ebiten.Image) {
	bounds := img.Bounds()
	g := partImageTransform(p, feet, pp, bounds.Dx(), bounds.Dy())
	flash := math.Max(0, math.Min(1, pp.Flash))
	if flash == 0 {
		p.c.Image.DrawImage(img, &ebiten.DrawImageOptions{GeoM: g, Filter: ebiten.FilterLinear})
		return
	}
	var color colorm.ColorM
	color.Scale(1-flash, 1-flash, 1-flash, 1)
	color.Translate(flash, flash, flash, 0)
	colorm.DrawImage(p.c.Image, img, color, &colorm.DrawImageOptions{GeoM: g, Filter: ebiten.FilterLinear})
}
