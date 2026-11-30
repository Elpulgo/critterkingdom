package assets_test

import (
	"reflect"
	"sort"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

func TestLoadMap_LoadsMeadowWithPlayerSpawnOnOpenGroundInsideMap(t *testing.T) {
	if _, err := assets.LoadMap("no_such_map"); err == nil {
		t.Fatal("LoadMap(no_such_map) succeeded; want error for unknown map name")
	}

	m, err := assets.LoadMap("meadow")
	if err != nil {
		t.Fatalf("LoadMap(meadow): %v", err)
	}

	if m.Cols != 40 || m.Rows != 30 || m.TileSize != 16 {
		t.Fatalf("meadow dimensions = %dx%d tileSize %v; want 40x30 tileSize 16", m.Cols, m.Rows, m.TileSize)
	}

	for _, name := range []string{"ground", "decor", "above", "collision"} {
		if m.TileLayer(name) == nil {
			t.Errorf("TileLayer(%q) = nil; want layer present", name)
		}
	}
	for _, name := range []string{"props", "objects"} {
		if m.ObjectLayer(name) == nil {
			t.Errorf("ObjectLayer(%q) = nil; want layer present", name)
		}
	}

	objects := m.ObjectLayer("objects")
	if objects == nil {
		t.Fatal("ObjectLayer(objects) = nil")
	}
	var spawns []world.Object
	for _, obj := range objects.Objects {
		if obj.Type == "player_spawn" {
			spawns = append(spawns, obj)
		}
	}
	// One spawn for the way in from the village, one for the way back out
	// of the Glow Cave and one for the way back over the bridge from the
	// Woods.
	var names []string
	for _, spawn := range spawns {
		names = append(names, spawn.Name)
	}
	sort.Strings(names)
	if want := []string{"from_cave", "from_village", "from_woods"}; !reflect.DeepEqual(names, want) {
		t.Fatalf("player_spawn names = %v; want %v", names, want)
	}
	size := m.Size()
	for _, spawn := range spawns {
		if !spawn.Point {
			t.Errorf("player_spawn %s Point = false; want true", spawn.Name)
		}
		if spawn.X <= 0 || spawn.X >= size.X || spawn.Y <= 0 || spawn.Y >= size.Y {
			t.Fatalf("player_spawn %s at (%v, %v) is outside map bounds (0,0)..(%v,%v)", spawn.Name, spawn.X, spawn.Y, size.X, size.Y)
		}
		col := int(spawn.X / m.TileSize)
		row := int(spawn.Y / m.TileSize)
		if m.Collision.Solid(col, row) {
			t.Errorf("player_spawn %s cell (%d, %d) is solid; want open ground", spawn.Name, col, row)
		}
	}

	// Every border cell around the meadow is solid.
	for c := 0; c < m.Cols; c++ {
		if !m.Collision.Solid(c, 0) {
			t.Errorf("top border cell (%d, 0) is not solid", c)
		}
		if !m.Collision.Solid(c, m.Rows-1) {
			t.Errorf("bottom border cell (%d, %d) is not solid", c, m.Rows-1)
		}
	}
	for r := 0; r < m.Rows; r++ {
		if !m.Collision.Solid(0, r) {
			t.Errorf("left border cell (0, %d) is not solid", r)
		}
		if !m.Collision.Solid(m.Cols-1, r) {
			t.Errorf("right border cell (%d, %d) is not solid", m.Cols-1, r)
		}
	}

	// Every non-zero GID used in tile layers and object layers resolves to a tile with a non-empty type.
	for _, name := range []string{"ground", "decor", "above", "collision"} {
		tl := m.TileLayer(name)
		if tl == nil {
			continue
		}
		for i, gid := range tl.GIDs {
			if gid == 0 {
				continue
			}
			tile, ok := m.Tile(gid)
			if !ok || tile.Type == "" {
				t.Errorf("layer %q cell %d gid %d has tile %+v (ok=%v); want non-empty tile type", name, i, gid, tile, ok)
			}
		}
	}
	for _, name := range []string{"props", "objects"} {
		ol := m.ObjectLayer(name)
		if ol == nil {
			continue
		}
		for _, obj := range ol.Objects {
			if obj.GID == 0 {
				continue
			}
			tile, ok := m.Tile(obj.GID)
			if !ok || tile.Type == "" {
				t.Errorf("layer %q object %d gid %d has tile %+v (ok=%v); want non-empty tile type", name, obj.ID, obj.GID, tile, ok)
			}
		}
	}
}

func TestLoadMap_MeadowWaterTilesAreAnimatedAndSolid(t *testing.T) {
	m, err := assets.LoadMap("meadow")
	if err != nil {
		t.Fatalf("LoadMap(meadow): %v", err)
	}

	ground := m.TileLayer("ground")
	if ground == nil {
		t.Fatal("TileLayer(ground) = nil")
	}

	waterCount := 0
	for row := 0; row < m.Rows; row++ {
		for col := 0; col < m.Cols; col++ {
			gid := ground.At(col, row)
			tile, ok := m.Tile(gid)
			if !ok {
				t.Fatalf("ground(%d, %d) gid %d not in tileset", col, row, gid)
			}
			if !strings.HasPrefix(tile.Type, "water") {
				continue
			}
			waterCount++
			if len(tile.Animation) == 0 {
				t.Errorf("water tile at (%d, %d) gid %d has no animation", col, row, gid)
			}
			if !m.Collision.Solid(col, row) {
				t.Errorf("water tile at (%d, %d) is not solid in Collision grid", col, row)
			}
		}
	}
	if waterCount == 0 {
		t.Fatal("meadow ground layer has no water tiles; want a pond of animated water")
	}
}

func TestDarkTestMap_StartsInTheDarkLitOnlyByTheLanternAtTheSpawn(t *testing.T) {
	m, err := assets.LoadMap("dark_test")
	if err != nil {
		t.Fatalf("LoadMap(dark_test): %v", err)
	}
	if !m.Dark || m.Biome != "cave" {
		t.Errorf("dark_test Dark = %v, Biome = %q; want true, \"cave\"", m.Dark, m.Biome)
	}
	if size := m.Size(); size != (geom.Vec{X: 320, Y: 240}) {
		t.Errorf("dark_test size = %v; want 320x240 world px", size)
	}
	spawn, ok := m.DefaultSpawn()
	if !ok {
		t.Fatal("dark_test has no player_spawn")
	}

	// Ground under every cell, and solid props to find in the dark that are
	// not next to the spawn.
	ground := m.TileLayer("ground")
	for row := 0; row < m.Rows; row++ {
		for col := 0; col < m.Cols; col++ {
			if ground.At(col, row) == 0 {
				t.Errorf("dark_test ground cell (%d, %d) is empty", col, row)
			}
		}
	}
	spawnCol, spawnRow := int(spawn.X/m.TileSize), int(spawn.Y/m.TileSize)
	farSolidProps := 0
	for _, p := range m.ObjectLayer("props").Objects {
		r := p.Rect()
		col, row := int(r.Min.X/m.TileSize), int(r.Min.Y/m.TileSize)
		near := col >= spawnCol-1 && col <= spawnCol+1 && row >= spawnRow-1 && row <= spawnRow+1
		if m.Collision.Solid(col, row) && !near {
			farSolidProps++
		}
	}
	if farSolidProps < 3 {
		t.Errorf("dark_test has %d solid props away from the spawn; want at least 3", farSolidProps)
	}

	s, err := world.NewScene(nil, assets.LoadMap, "dark_test")
	if err != nil {
		t.Fatalf("NewScene(dark_test): %v", err)
	}
	want := []world.Light{{Pos: geom.Vec{X: 160, Y: 112}, Radius: 56}}
	if got := s.Lights(); !reflect.DeepEqual(got, want) {
		t.Errorf("Lights() at the start of dark_test = %v; want the lantern %v", got, want)
	}
}
