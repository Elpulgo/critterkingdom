package anim

import "github.com/Elpulgo/critterkingdom/internal/geom"

// PartHead is the name of the part a hat sits on. Every playable character
// has one in each of its views.
const PartHead = "head"

// PartHat is the name HatPose gives the hat's pose.
const PartHat = "hat"

// HatPose returns where a hat size world pixels wide and tall sits on the
// character posed by poses: centred across the head part's box at rest, with
// its bottom edge a quarter of its height below the head's top edge, so it
// rests on the head. The hat moves with the head: it carries the head's
// pivot, offset, turn, scale, flash and mirroring, so it follows the idle bob,
// the walk and every action, and flips with the side view. It returns false
// when poses have no head part, as for a character without one.
func HatPose(poses []PartPose, size geom.Vec) (PartPose, bool) {
	for _, head := range poses {
		if head.Name != PartHead {
			continue
		}
		midX := (head.Box.Min.X + head.Box.Max.X) / 2
		bottom := head.Box.Min.Y + size.Y/4
		hat := head
		hat.Part = Part{
			Name: PartHat,
			Box: geom.Rect{
				Min: geom.Vec{X: midX - size.X/2, Y: bottom - size.Y},
				Max: geom.Vec{X: midX + size.X/2, Y: bottom},
			},
			Pivot: head.Pivot,
		}
		return hat, true
	}
	return PartPose{}, false
}
