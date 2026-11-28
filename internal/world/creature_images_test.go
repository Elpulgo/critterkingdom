package world

import (
	"math"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

func TestCreatureFaceSelectsOneExpression(t *testing.T) {
	for _, tc := range []struct {
		name                string
		face                characterFace
		closed, happy, want bool
	}{
		{"mouth", faceDefault, true, true, true},
		{"mouth_happy", faceDefault, true, true, false},
		{"mouth", faceHappy, true, true, false},
		{"mouth_happy", faceHappy, true, true, true},
		{"brows", faceHappy, true, true, false},
		{"eyes", faceClosed, true, true, false},
		{"eyes_closed", faceClosed, true, true, true},
		{"eyes", faceClosed, false, true, true},
		{"mouth", faceHappy, false, false, true},
	} {
		if got := visiblePart(tc.name, tc.face, tc.closed, tc.happy); got != tc.want {
			t.Errorf("%s face %d: got %v, want %v", tc.name, tc.face, got, tc.want)
		}
	}
}

func TestRotatePosesRotatesTheWholeGrubAroundOneCenter(t *testing.T) {
	center := geom.Vec{Y: -16}
	p := anim.PartPose{
		Part:   anim.Part{Pivot: geom.Vec{X: 4, Y: -10}},
		ScaleX: 1, ScaleY: 1, Offset: geom.Vec{X: 2, Y: 1},
	}
	point := geom.Vec{X: 6, Y: -12}
	before := p.Apply(point).Sub(center)
	poses := []anim.PartPose{p}
	rotatePoses(poses, center, math.Pi/2)
	after := poses[0].Apply(point).Sub(center)
	if math.Abs(after.X+before.Y) > 1e-8 || math.Abs(after.Y-before.X) > 1e-8 {
		t.Fatalf("before %v, rotated %v", before, after)
	}
}

func TestEnemyAndGrubVisualStates(t *testing.T) {
	newPoses := func() []anim.PartPose {
		return []anim.PartPose{{Part: anim.Part{
			Name: "cap", Box: geom.Rect{Min: geom.Vec{X: -4, Y: -20}, Max: geom.Vec{X: 4}},
		}, ScaleX: 1, ScaleY: 1}}
	}
	poses := newPoses()
	feet, face := enemyImagePose(poses, geom.Vec{}, "sulky_slime", combat.Telegraph, false, false, 0)
	if feet != (geom.Vec{}) || face != faceDefault || poses[0].Box.Min.Y != -15 {
		t.Fatalf("slime wind-up: feet %v face %v box %v", feet, face, poses[0].Box)
	}
	poses = newPoses()
	feet, face = enemyImagePose(poses, geom.Vec{}, "sulky_slime", combat.Attack, false, false, 0)
	if feet.Y != -3 || face != faceDefault || poses[0].Box.Min.Y != -22 {
		t.Fatalf("slime attack: feet %v face %v box %v", feet, face, poses[0].Box)
	}
	poses = newPoses()
	_, face = enemyImagePose(poses, geom.Vec{}, "grumpy_mushroom", combat.Telegraph, false, false, 0)
	if face != faceDefault || poses[0].ScaleX != 1.25 {
		t.Fatalf("mushroom wind-up: face %v scale %v", face, poses[0].ScaleX)
	}
	_, face = enemyImagePose(newPoses(), geom.Vec{}, "", combat.Idle, true, false, 0)
	if face != faceHappy {
		t.Fatal("defeated enemy should smile")
	}
	poses = newPoses()
	_, face = grubImagePose(poses, geom.Vec{}, combat.GrubSulk, false, 0)
	if face != faceClosed || poses[0].Box.Min.Y != -14 {
		t.Fatalf("sulking grub: face %v box %v", face, poses[0].Box)
	}
	_, face = grubImagePose(newPoses(), geom.Vec{}, combat.GrubIdle, true, 0)
	if face != faceHappy {
		t.Fatal("hungry or friendly grub should smile")
	}
}
