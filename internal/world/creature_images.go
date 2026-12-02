package world

import (
	"fmt"
	"math"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// scalePoses scales the whole drawing about the feet, not individual pivots.
func scalePoses(poses []anim.PartPose, sx, sy float64) {
	for i := range poses {
		p := &poses[i]
		p.Box.Min.X *= sx
		p.Box.Max.X *= sx
		p.Pivot.X *= sx
		p.Offset.X *= sx
		p.Box.Min.Y *= sy
		p.Box.Max.Y *= sy
		p.Pivot.Y *= sy
		p.Offset.Y *= sy
	}
}

func rotatePoses(poses []anim.PartPose, center geom.Vec, angle float64) {
	sin, cos := math.Sincos(angle)
	for i := range poses {
		p := &poses[i]
		d := p.Pivot.Add(p.Offset).Sub(center)
		rotated := geom.Vec{X: d.X*cos - d.Y*sin, Y: d.X*sin + d.Y*cos}
		p.Offset = center.Add(rotated).Sub(p.Pivot)
		p.Turn += angle
	}
}

// drawEnemy draws e on its feet with its shadow: its body and face posed for
// its phase and whitened by e.Flash() after a swing hits it, with a closed-eyed
// face and a sleep mark while it sleeps and a happy face once defeated, as it
// runs off. The poof of flowers and hearts at the spot it was defeated is an
// effect of the scene (see drawEffects), not part of the enemy.
func (s *Scene) drawEnemy(e *entity.Enemy) {
	art, ok := s.creatureArt[e.Def().Sprite]
	if !ok {
		panic(fmt.Sprintf("missing enemy artwork %q", e.Def().Sprite))
	}
	s.poses = art.character.Idle.AppendPose(s.poses[:0], art.character.Layout.View(anim.ViewDown), s.elapsed)
	poses := s.poses
	feet, face := enemyImagePose(poses, e.Pos, e.Def().ID, e.Phase(), e.Defeated(), e.Asleep(), s.elapsed)
	flashPoses(poses, e.Flash())
	s.pen.ellipse(e.Pos.X, e.Pos.Y, 6, 2, shadow)
	drawCharacterParts(&s.pen, feet, poses, art.images, face)
	if e.Asleep() {
		s.drawSleepMark(e.Pos.X+5, e.Pos.Y+posedPartsTop(poses)-1)
	}
}

// flashPoses whitens every part in poses at least by flash, from 0 to 1, so a
// hit enemy's body and face flash white together.
func flashPoses(poses []anim.PartPose, flash float64) {
	for i := range poses {
		poses[i].Flash = math.Max(poses[i].Flash, flash)
	}
}

func enemyImagePose(poses []anim.PartPose, feet geom.Vec, id string, phase combat.Phase, defeated, asleep bool, elapsed float64) (geom.Vec, characterFace) {
	face := faceDefault
	if defeated {
		face = faceHappy
	} else if asleep {
		face = faceClosed
	}
	switch id {
	case "sulky_slime":
		switch phase {
		case combat.Telegraph:
			scalePoses(poses, 1.15, 0.75)
		case combat.Attack:
			scalePoses(poses, 0.9, 1.1)
			feet.Y -= 3
		}
	case "thistle_beast":
		if phase == combat.Telegraph {
			feet.X += shakeWidth * math.Sin(2*math.Pi*shakeRate*elapsed)
		}
	case "grumpy_mushroom":
		if phase == combat.Telegraph {
			for i := range poses {
				if poses[i].Name == "cap" {
					poses[i].ScaleX, poses[i].ScaleY = 1.25, 1.25
				}
			}
		}
	}
	return feet, face
}

// drawBoss draws b with the draw function its bossKind registered.
func (s *Scene) drawBoss(b boss) {
	bossKinds[b.id].draw(s, b.actor)
}

func (s *Scene) drawGrub(g *entity.Grub) {
	art, ok := s.creatureArt["enemies/grumbling_grub"]
	if !ok {
		panic("missing boss artwork enemies/grumbling_grub")
	}
	s.poses = art.character.Idle.AppendPose(s.poses[:0], art.character.Layout.View(anim.ViewDown), s.elapsed)
	poses := s.poses
	feet, face := grubImagePose(poses, g.Pos, g.Stage(), g.Hungry() || g.Friend(), s.elapsed)
	stage := g.Stage()
	s.pen.ellipse(g.Pos.X, g.Pos.Y, 14, 3, shadow)
	drawCharacterParts(&s.pen, feet, poses, art.images, face)
	if stage == combat.GrubSulk {
		s.drawWorldImage("emotes/sweat", feet.X-14, feet.Y-22, 8, 8)
		s.drawSleepMark(feet.X+8, feet.Y+posedPartsTop(poses)-1)
	}
	if stage == combat.GrubSpit {
		s.pen.ellipse(feet.X, feet.Y-8, 1.4, 1.7, ink)
	}
	if g.Friend() {
		s.drawFriendFlowers(feet.X, feet.Y-12)
	}
}

func grubImagePose(poses []anim.PartPose, feet geom.Vec, stage combat.GrubStage, happy bool, elapsed float64) (geom.Vec, characterFace) {
	face := faceDefault
	if happy {
		face = faceHappy
	}
	switch stage {
	case combat.GrubRollWindUp:
		feet.X += grubShakeWidth * math.Sin(2*math.Pi*shakeRate*elapsed)
	case combat.GrubRoll:
		scalePoses(poses, 0.8, 0.85)
		rotatePoses(poses, geom.Vec{Y: -16}, elapsed*8)
	case combat.GrubSulk:
		scalePoses(poses, 1.05, 0.7)
		face = faceClosed
	case combat.GrubSpitWindUp:
		for i := range poses {
			if poses[i].Name == "cheeks" {
				poses[i].ScaleX, poses[i].ScaleY = 1.2, 1.5
			}
		}
	}
	return feet, face
}

func (s *Scene) drawBristlecone(b *entity.Bristlecone) {
	art, ok := s.creatureArt["enemies/bristlecone"]
	if !ok {
		panic("missing boss artwork enemies/bristlecone")
	}
	poses := art.character.Idle.Pose(art.character.Layout.View(anim.ViewDown), s.elapsed)
	feet, face := bristleconeImagePose(poses, b.Pos, b.Stage(), b.Hungry() || b.Friend(), s.elapsed)
	stage := b.Stage()
	s.pen.ellipse(b.Pos.X, b.Pos.Y, 20, 4, shadow)
	drawCharacterParts(&s.pen, feet, poses, art.images, face)
	if stage == combat.BristleconeDizzy {
		s.drawWorldImage("emotes/sweat", feet.X-14, feet.Y-22, 8, 8)
		s.drawSleepMark(feet.X+8, feet.Y+posedPartsTop(poses)-1)
	}
	if b.Friend() {
		s.drawFriendFlowers(feet.X, feet.Y-12)
	}
}

func bristleconeImagePose(poses []anim.PartPose, feet geom.Vec, stage combat.BristleconeStage, happy bool, elapsed float64) (geom.Vec, characterFace) {
	face := faceDefault
	if happy {
		face = faceHappy
	}
	switch stage {
	case combat.BristleconeRollWindUp:
		feet.X += bristleconeShakeWidth * math.Sin(2*math.Pi*shakeRate*elapsed)
	case combat.BristleconeRoll:
		scalePoses(poses, 0.8, 0.85)
		rotatePoses(poses, geom.Vec{Y: -24}, elapsed*8)
	case combat.BristleconeDizzy:
		scalePoses(poses, 1.05, 0.7)
		face = faceClosed
	}
	return feet, face
}

func (s *Scene) drawCrankyCrab(c *entity.CrankyCrab) {
	art, ok := s.creatureArt["enemies/cranky_crab"]
	if !ok {
		panic("missing boss artwork enemies/cranky_crab")
	}
	poses := art.character.Idle.Pose(art.character.Layout.View(anim.ViewDown), s.elapsed)
	feet, face := crankyCrabImagePose(poses, c.Pos, c.Stage(), c.Hungry() || c.Friend(), s.elapsed)
	stage := c.Stage()
	s.pen.ellipse(c.Pos.X, c.Pos.Y, 20, 4, shadow)
	drawCharacterParts(&s.pen, feet, poses, art.images, face)
	if stage == combat.CrabTired {
		s.drawWorldImage("emotes/sweat", feet.X-14, feet.Y-22, 8, 8)
		s.drawSleepMark(feet.X+8, feet.Y+posedPartsTop(poses)-1)
	}
	if stage == combat.CrabBubbleSpit {
		s.pen.ellipse(feet.X, feet.Y-8, 1.4, 1.7, ink)
	}
	if c.Friend() {
		s.drawFriendFlowers(feet.X, feet.Y-12)
	}
}

func crankyCrabImagePose(poses []anim.PartPose, feet geom.Vec, stage combat.CrabStage, happy bool, elapsed float64) (geom.Vec, characterFace) {
	face := faceDefault
	if happy {
		face = faceHappy
	}
	switch stage {
	case combat.CrabScuttleWindUp:
		feet.X += crabShakeWidth * math.Sin(2*math.Pi*shakeRate*elapsed)
	case combat.CrabScuttle:
		scalePoses(poses, 0.8, 0.85)
	case combat.CrabTired:
		scalePoses(poses, 1.05, 0.7)
		face = faceClosed
	case combat.CrabBubbleWindUp:
		for i := range poses {
			if poses[i].Name == "cheeks" {
				poses[i].ScaleX, poses[i].ScaleY = 1.2, 1.5
			}
		}
	}
	return feet, face
}

func (s *Scene) drawQueenGrumblebee(q *entity.QueenGrumblebee) {
	art, ok := s.creatureArt["enemies/queen_grumblebee"]
	if !ok {
		panic("missing boss artwork enemies/queen_grumblebee")
	}
	poses := art.character.Idle.Pose(art.character.Layout.View(anim.ViewDown), s.elapsed)
	feet, face := queenGrumblebeeImagePose(poses, q.Pos, q.Stage(), q.Hungry() || q.Friend(), s.elapsed)
	stage := q.Stage()
	s.pen.ellipse(q.Pos.X, q.Pos.Y, 14, 3, shadow)
	drawCharacterParts(&s.pen, feet, poses, art.images, face)
	if stage == combat.QueenRest {
		s.drawWorldImage("emotes/sweat", feet.X-14, feet.Y-22, 8, 8)
		s.drawSleepMark(feet.X+8, feet.Y+posedPartsTop(poses)-1)
	}
	if stage == combat.QueenSpit {
		s.pen.ellipse(feet.X, feet.Y-8, 1.4, 1.7, ink)
	}
	if q.Friend() {
		s.drawFriendFlowers(feet.X, feet.Y-12)
	}
}

func queenGrumblebeeImagePose(poses []anim.PartPose, feet geom.Vec, stage combat.QueenStage, happy bool, elapsed float64) (geom.Vec, characterFace) {
	face := faceDefault
	if happy {
		face = faceHappy
	}
	switch stage {
	case combat.QueenFlyWindUp:
		feet.X += queenShakeWidth * math.Sin(2*math.Pi*shakeRate*elapsed)
	case combat.QueenFly:
		scalePoses(poses, 0.95, 1.05)
	case combat.QueenRest:
		scalePoses(poses, 1.05, 0.7)
		face = faceClosed
	case combat.QueenSpitWindUp:
		for i := range poses {
			if poses[i].Name == "cheeks" {
				poses[i].ScaleX, poses[i].ScaleY = 1.2, 1.5
			}
		}
	}
	return feet, face
}

func (s *Scene) drawWorldImage(name string, x, y, w, h float64) {
	img := engine.RequireImage(s.scenery, name)
	drawWorldImage(&s.pen, img, x, y, w, h)
}

func (s *Scene) drawSleepMark(x, y float64) {
	s.drawWorldImage("emotes/zzz", x, y-8, 8, 8)
}

func drawWorldImage(p *pen, img *ebiten.Image, x, y, w, h float64) {
	drawWorldImageFaded(p, img, x, y, w, h, 1)
}

// drawWorldImageFaded draws img stretched over the world box at x, y, w
// wide and h high, with its opacity multiplied by alpha, from 0 to 1.
func drawWorldImageFaded(p *pen, img *ebiten.Image, x, y, w, h, alpha float64) {
	b := img.Bounds()
	op := ebiten.DrawImageOptions{Filter: ebiten.FilterLinear}
	op.GeoM.Scale(w/float64(b.Dx()), h/float64(b.Dy()))
	op.GeoM.Translate(x-p.camera.X, y-p.camera.Y)
	op.GeoM.Scale(p.c.Scale, p.c.Scale)
	op.GeoM.Translate(p.c.OffX, p.c.OffY)
	op.ColorScale.ScaleAlpha(float32(alpha))
	p.c.Image.DrawImage(img, &op)
}

// drawItem draws the item itemID lying with its feet at pos: a known item
// with its icon, a Big Petal with petal_full, a heart drop with
// icons/heart_64, and any other item as a pulsing star.
func (s *Scene) drawItem(itemID string, pos geom.Vec) {
	key := ""
	switch itemID {
	case "berry":
		key = "icons/berry_64"
	case "grandmas_hat":
		key = "icons/hat_64"
	case "key":
		key = "icons/key_64"
	case "big_petal":
		key = "petal_full"
	case heartDrop:
		key = "icons/heart_64"
	}
	size := 12.0
	if key == "" {
		key = "icons/star_64"
		size = 8 * (0.75 + 0.25*math.Sin(sparklePace*s.elapsed))
	}
	img := engine.RequireImage(s.uiImages, key)
	s.pen.ellipse(pos.X, pos.Y+1, 4, 1.5, shadow)
	if key == "icons/star_64" {
		drawWorldImage(&s.pen, img, pos.X-size/2, pos.Y-3-size/2, size, size)
	} else {
		drawWorldImage(&s.pen, img, pos.X-6, pos.Y-11, size, size)
	}
}

func (s *Scene) drawBossStars(screen *ebiten.Image, ui engine.UI, left, total int, alpha float64) {
	s.hudRow = appendBossStarRow(s.hudRow[:0], float64(ui.View.W), total)
	for i, r := range s.hudRow {
		name := "star_empty"
		if i < left {
			name = "star_full"
		}
		x, y := ui.View.ViewToScreen(r.Min)
		size := (r.Max.X - r.Min.X) * float64(ui.View.Scale)
		engine.DrawImageRect(screen, engine.RequireImage(s.uiImages, name), x, y, size, size, alpha)
	}
}

// drawPetals draws the HUD's petal row (see petalRow): petal_full for each
// petal the critter has and petal_empty for the rest up to its maximum.
func (s *Scene) drawPetals(screen *ebiten.Image, ui engine.UI) {
	petals, maxPetals := s.Petals()
	s.hudRow = appendPetalRow(s.hudRow[:0], maxPetals)
	for i, r := range s.hudRow {
		name := "petal_empty"
		if i < petals {
			name = "petal_full"
		}
		x, y := ui.View.ViewToScreen(r.Min)
		size := (r.Max.X - r.Min.X) * float64(ui.View.Scale)
		engine.DrawImageRect(screen, engine.RequireImage(s.uiImages, name), x, y, size, size, 1)
	}
}
