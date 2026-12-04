package world

import (
	"image"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/anim"
)

// completeWorldArt returns the smallest world art PrepareWorldArt accepts:
// every required image, the tile sheets holding just enough 128-pixel tiles,
// the tree and the flower burst at their sizes, and a villager whose one part
// has its image.
func completeWorldArt(t *testing.T) WorldArt {
	t.Helper()
	sizes := map[string]image.Point{
		"tiles/outdoor":        {X: 1280, Y: 768}, // 10 by 6 tiles: 60
		"tiles/indoor":         {X: 384, Y: 128},
		"tiles/cave":           {X: 512, Y: 128},
		"tiles/roots":          {X: 512, Y: 128},
		"props/tree":           {X: 256, Y: 384},
		"effects/flower_burst": {X: 192, Y: 192},
	}
	images := make(map[string]image.Image)
	for _, name := range WorldImageNames() {
		size, ok := sizes[name]
		if !ok {
			size = image.Point{X: 4, Y: 4}
		}
		images[name] = image.NewNRGBA(image.Rectangle{Max: size})
	}
	layout, err := anim.ParseLayout([]byte(`{"views":{"down":{"parts":[{"name":"head","image":"head.png"}]}}}`))
	if err != nil {
		t.Fatal(err)
	}
	return WorldArt{
		Images:    images,
		Villagers: map[string]anim.Character{"grandma": {Layout: layout}},
		Parts:     map[string]map[string]image.Image{"grandma": {"head.png": image.NewNRGBA(image.Rect(0, 0, 4, 4))}},
	}
}

func TestPrepareWorldArt_ArtTheSceneCannotDrawIsAnErrorNamingWhatIsWrong(t *testing.T) {
	for _, tc := range []struct {
		name   string
		change func(*WorldArt)
		want   string // "" when the art is fine
	}{
		{"complete art", func(*WorldArt) {}, ""},
		{"a nil image", func(a *WorldArt) { a.Images["props/bush"] = nil }, `missing image "props/bush"`},
		{"an empty image", func(a *WorldArt) { a.Images["props/rock"] = image.NewNRGBA(image.Rectangle{}) }, `missing image "props/rock"`},
		{"a required image left out", func(a *WorldArt) { delete(a.Images, "props/sign") }, `missing required image "props/sign"`},
		{"a villager part without its image", func(a *WorldArt) { delete(a.Parts["grandma"], "head.png") }, `character "grandma": missing image "head.png"`},
		{"a tile sheet with too few tiles", func(a *WorldArt) { a.Images["tiles/outdoor"] = image.NewNRGBA(image.Rect(0, 0, 1280, 640)) }, "tiles/outdoor has invalid dimensions"},
		{"a tile sheet not cut into whole tiles", func(a *WorldArt) { a.Images["tiles/cave"] = image.NewNRGBA(image.Rect(0, 0, 520, 128)) }, "tiles/cave has invalid dimensions"},
		{"a tree of the wrong size", func(a *WorldArt) { a.Images["props/tree"] = image.NewNRGBA(image.Rect(0, 0, 256, 256)) }, "props/tree has invalid dimensions"},
		{"a flower burst of the wrong size", func(a *WorldArt) { a.Images["effects/flower_burst"] = image.NewNRGBA(image.Rect(0, 0, 128, 192)) }, "effects/flower_burst has invalid dimensions"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			art := completeWorldArt(t)
			tc.change(&art)

			prepared, err := PrepareWorldArt(art)

			if tc.want == "" {
				if err != nil || prepared == nil {
					t.Fatalf("PrepareWorldArt = %v, %v; want prepared art", prepared, err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), "world art: "+tc.want) {
				t.Fatalf("PrepareWorldArt error = %v; want it to say %q", err, "world art: "+tc.want)
			}
			if prepared != nil {
				t.Errorf("PrepareWorldArt returned art with its error")
			}
		})
	}
}
