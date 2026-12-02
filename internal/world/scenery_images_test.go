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
