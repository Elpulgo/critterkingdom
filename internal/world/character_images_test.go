package world

import (
	"image"
	"math"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

func TestPartImageTransformMatchesPartPose(t *testing.T) {
	p := &pen{c: engine.Canvas{Scale: 3, OffX: 11, OffY: 7}, camera: geom.Vec{X: 8, Y: 4}}
	feet := geom.Vec{X: 50, Y: 40}
	pose := anim.PartPose{
		Part: anim.Part{
			Box:   geom.Rect{Min: geom.Vec{X: -4, Y: -12}, Max: geom.Vec{X: 6, Y: -2}},
			Pivot: geom.Vec{X: 2, Y: -5},
		},
		Offset: geom.Vec{X: 1, Y: -2}, Turn: 0.6, ScaleX: 1.2, ScaleY: 0.7,
	}

	for _, mirrored := range []bool{false, true} {
		pose.Mirrored = mirrored
		transform := partImageTransform(p, feet, pose, 80, 40)
		for _, pixel := range []geom.Vec{{}, {X: 80, Y: 40}, {X: 24, Y: 30}} {
			rest := geom.Vec{X: pose.Box.Min.X + pixel.X/80*10, Y: pose.Box.Min.Y + pixel.Y/40*10}
			world := feet.Add(pose.Apply(rest)).Sub(p.camera)
			wantX, wantY := world.X*p.c.Scale+p.c.OffX, world.Y*p.c.Scale+p.c.OffY
			gotX, gotY := transform.Apply(pixel.X, pixel.Y)
			if math.Abs(gotX-wantX) > 1e-8 || math.Abs(gotY-wantY) > 1e-8 {
				t.Errorf("mirrored %v, pixel %v: got (%v, %v), want (%v, %v)", mirrored, pixel, gotX, gotY, wantX, wantY)
			}
		}

	}
}

func TestSceneRejectsMissingCharacterPartImage(t *testing.T) {
	layout, err := anim.ParseLayout([]byte(`{"views":{"down":{"parts":[{"name":"head","image":"down_head.png"}]}}}`))
	if err != nil {
		t.Fatal(err)
	}
	_, err = NewScene(nil, sceneLoader("house", "from_village"), "village",
		WithCharacters(func(string) (anim.Character, error) {
			return anim.Character{Layout: layout}, nil
		}),
		WithCharacterImages(func(anim.Character) (map[string]image.Image, error) {
			return map[string]image.Image{}, nil
		}),
	)
	if err == nil || !strings.Contains(err.Error(), "down_head.png") {
		t.Fatalf("NewScene error = %v; want missing image name", err)
	}
}
