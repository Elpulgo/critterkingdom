package anim_test

import (
	"math"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// foxLikePoses are a body and a head at rest, the head where the fox's down
// view has it: 18 by 15 world pixels from (-9, -23.5), turning about (0, -9.5).
func foxLikePoses() []anim.PartPose {
	return []anim.PartPose{
		{Part: anim.Part{Name: "body", Box: geom.Rect{Min: geom.Vec{X: -6, Y: -12}, Max: geom.Vec{X: 6, Y: 0}}, Pivot: geom.Vec{Y: -6}}, ScaleX: 1, ScaleY: 1},
		{Part: anim.Part{Name: "head", Box: geom.Rect{Min: geom.Vec{X: -9, Y: -23.5}, Max: geom.Vec{X: 9, Y: -8.5}}, Pivot: geom.Vec{Y: -9.5}}, ScaleX: 1, ScaleY: 1},
	}
}

var hatSize = geom.Vec{X: 16, Y: 16}

func TestHatPose_TheHatSitsCentredOnTopOfTheHeadWithItsBottomQuarterOverIt(t *testing.T) {
	hat, ok := anim.HatPose(foxLikePoses(), hatSize)
	if !ok {
		t.Fatal("HatPose found no head")
	}
	// Centred on the head's middle X 0; the bottom edge 16/4 = 4 below the
	// head's top -23.5, the top 16 above that.
	want := geom.Rect{Min: geom.Vec{X: -8, Y: -35.5}, Max: geom.Vec{X: 8, Y: -19.5}}
	if hat.Box != want {
		t.Errorf("hat box %v; want %v", hat.Box, want)
	}
	if hat.Pivot != (geom.Vec{Y: -9.5}) {
		t.Errorf("hat pivot %v; want the head's (0, -9.5)", hat.Pivot)
	}
}

func TestHatPose_TheHatMovesTurnsAndMirrorsWithTheHead(t *testing.T) {
	poses := foxLikePoses()
	head := &poses[1]
	head.Offset = geom.Vec{X: 1, Y: -1}
	head.Turn = math.Pi / 2
	head.ScaleX, head.ScaleY = 0.5, 2
	head.Mirrored = true

	hat, ok := anim.HatPose(poses, hatSize)
	if !ok {
		t.Fatal("HatPose found no head")
	}
	if hat.Offset != head.Offset || hat.Turn != head.Turn || hat.ScaleX != 0.5 || hat.ScaleY != 2 || !hat.Mirrored {
		t.Errorf("hat pose %+v; want the head's offset, turn, scale and mirroring", hat)
	}
	// The middle of the hat's bottom edge, (0, -19.5), is 10 above the
	// pivot. Stretched by 2 it is 20 above, a quarter turn clockwise puts it
	// 20 to the right, (20, -9.5); the offset moves it to (21, -10.5) and
	// mirroring to (-21, -10.5): still on the head, which turned with it.
	got := hat.Apply(geom.Vec{X: 0, Y: -19.5})
	if !near(got.X, -21) || !near(got.Y, -10.5) {
		t.Errorf("the hat's bottom middle is posed at %v; want (-21, -10.5)", got)
	}
}

func TestHatPose_ACharacterWithoutAHeadGetsNoHat(t *testing.T) {
	tests := []struct {
		name  string
		poses []anim.PartPose
	}{
		{"no parts", nil},
		{"a body only", foxLikePoses()[:1]},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if hat, ok := anim.HatPose(tt.poses, hatSize); ok {
				t.Errorf("HatPose = %+v, true; want no hat", hat)
			}
		})
	}
}
