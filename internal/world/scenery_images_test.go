package world

import (
	"image"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/anim"
)

func TestSceneryKeyMapsAnimationAndBiomes(t *testing.T) {
	for _, tc := range []struct {
		biome, kind, want string
	}{
		{"village", "water_1", "tile/outdoor/6"},
		{"village", "water_2", "tile/outdoor/7"},
		{"village", "water_3", "tile/outdoor/8"},
		{"cave", "path", "tile/cave/0"},
		{"grotto", "path", "tile/cave/0"},
		{"roots", "path", "tile/roots/0"},
		{"cave", "wall", "tile/cave/3"},
		{"test", "wall", "tile/cave/3"},
		{"house", "wall", "tile/indoor/2"},
		{"village", "wall", "tile/outdoor/59"},
		{"grotto", "wall", "tile/outdoor/59"},
		{"roots", "wall", "tile/roots/3"},
		{"house", "floor", "tile/indoor/0"},
		{"village", "tree", "tree_bottom"},
		{"village", "tree_top", "tree_top"},
		{"house", "bed", "props/bed"},
		{"village", "big_tree_sleepy", "props/big_tree_sleepy"},
		{"village", "big_tree_awake", "props/big_tree_awake"},
		{"village", "unknown", ""},
	} {
		if got := sceneryKey(tc.biome, tc.kind, 0, 0); got != tc.want {
			t.Errorf("%s %s: got %q, want %q", tc.biome, tc.kind, got, tc.want)
		}
	}
}

// Grass, cave paths, floors and flowers vary with the cell they sit on.
func TestSceneryKeyVariesPatternedTilesByCell(t *testing.T) {
	for _, tc := range []struct {
		biome, kind string
		col, row    int
		want        string
	}{
		{"village", "grass", 0, 0, "tile/outdoor/0"},
		{"village", "grass", 3, 0, "tile/outdoor/3"},
		{"village", "grass", 2, 1, "tile/outdoor/1"},
		{"village", "path", 2, 1, "tile/outdoor/4"},
		{"cave", "path", 2, 0, "tile/cave/2"},
		{"cave", "path", 1, 1, "tile/cave/1"},
		{"house", "floor", 1, 0, "tile/indoor/1"},
		{"village", "flower", 0, 1, "decor/flower_pink"},
	} {
		if got := sceneryKey(tc.biome, tc.kind, tc.col, tc.row); got != tc.want {
			t.Errorf("%s %s at (%d,%d): got %q, want %q", tc.biome, tc.kind, tc.col, tc.row, got, tc.want)
		}
	}
}

// sceneryKey runs for every visible tile every frame, so it must not
// allocate.
func TestLookingUpATileImageAllocatesNothing(t *testing.T) {
	for _, tc := range []struct{ biome, kind string }{
		{"village", "grass"},
		{"cave", "path"},
		{"village", "path"},
		{"village", "water_2"},
		{"house", "floor"},
		{"house", "wall"},
		{"cave", "wall"},
		{"village", "wall"},
		{"village", "flower"},
		{"house", "bed"},
	} {
		t.Run(tc.biome+"/"+tc.kind, func(t *testing.T) {
			col := 0
			allocs := testing.AllocsPerRun(100, func() {
				col++
				if sceneryKey(tc.biome, tc.kind, col, 7) == "" {
					t.Fatal("no key")
				}
			})
			if allocs != 0 {
				t.Errorf("got %v allocations per lookup, want 0", allocs)
			}
		})
	}
}

func TestWorldArtRejectsMissingVillagerPart(t *testing.T) {
	layout, err := anim.ParseLayout([]byte(`{"views":{"down":{"parts":[{"name":"head","image":"head.png"}]}}}`))
	if err != nil {
		t.Fatal(err)
	}
	_, err = NewScene(nil, sceneLoader("house", "from_village"), "village",
		WithWorldArt(WorldArt{
			Images:    map[string]image.Image{},
			Villagers: map[string]anim.Character{"grandma": {Layout: layout}},
		}))
	if err == nil || !strings.Contains(err.Error(), "head.png") {
		t.Fatalf("got %v, want missing part image", err)
	}
}
