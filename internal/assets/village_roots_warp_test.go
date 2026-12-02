package assets_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// TestVillage_TheRootsWarpBehindTheBrookNeedsTheSplashBootsFromEveryVillageSpawn
// confirms the hollow at the Big Tree's roots, reached only across the
// shallow-water brook, cannot be walked to from the village's spawns with an
// empty inventory, and can once the critter is wading, on the real village
// map.
func TestVillage_TheRootsWarpBehindTheBrookNeedsTheSplashBootsFromEveryVillageSpawn(t *testing.T) {
	m, err := assets.LoadMap("village")
	if err != nil {
		t.Fatalf("LoadMap(village): %v", err)
	}

	var warp world.Warp
	for _, w := range m.Warps() {
		if w.TargetMap == "tree_roots" {
			warp = w
		}
	}
	if warp.TargetMap == "" {
		t.Fatal("village has no warp to tree_roots")
	}
	to := cellAt(m, warp.Rect.Min.Add(warp.Rect.Max).Scale(0.5))

	for _, spawnName := range []string{"start", "from_house", "from_meadow"} {
		spawn, ok := m.Spawn(spawnName)
		if !ok {
			t.Fatalf("village has no player_spawn %s", spawnName)
		}
		from := cellAt(m, spawn)

		dry := world.NewBoard(m, world.BoardStart{})
		if _, ok := dry.Walls().FindPath(from, to); ok {
			t.Errorf("the Roots warp can be walked to from %s without the Splash Boots; want the brook in the way", spawnName)
		}

		wading := world.NewBoard(m, world.BoardStart{Wading: true})
		if _, ok := wading.Walls().FindPath(from, to); !ok {
			t.Errorf("the Roots warp cannot be walked to from %s with the Splash Boots; want the brook crossable", spawnName)
		}
	}
}
