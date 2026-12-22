package world

import (
	"bytes"
	"encoding/json"
	"flag"
	"os"
	"testing"
)

var updateV2Village = flag.Bool("update", false, "rewrite testdata/v2_village.json from what LoadMap gives")

// v2Village is what v2's map model is compared with, in
// v2/tools/content/shippedMaps.test.ts.
type v2Village struct {
	Spawns []v2VillageSpawn `json:"spawns"`
	// Blocked holds one string per row, '#' for a solid cell and '.' for an
	// open one.
	Blocked []string `json:"blocked"`
}

// v2VillageSpawn is a spawn with its position in world pixels.
type v2VillageSpawn struct {
	Name string  `json:"name"`
	X    float64 `json:"x"`
	Y    float64 `json:"y"`
}

// This test keeps testdata/v2_village.json true: v2 has no Go in its tests, so
// it reads what v1 makes of the village from that file.
func TestV2VillageFile_ListsTheSpawnsAndSolidCellsLoadMapGives(t *testing.T) {
	const path = "testdata/v2_village.json"
	data, err := os.ReadFile("../../assets/maps/village.tmj")
	if err != nil {
		t.Fatalf("read the village: %v", err)
	}
	m, err := LoadMap(data)
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}

	var village v2Village
	for _, s := range m.spawns {
		village.Spawns = append(village.Spawns, v2VillageSpawn{Name: s.name, X: s.pos.X, Y: s.pos.Y})
	}
	for row := range m.Collision.Rows {
		cells := make([]byte, m.Collision.Cols)
		for col := range cells {
			cells[col] = '.'
			if m.Collision.Solid(col, row) {
				cells[col] = '#'
			}
		}
		village.Blocked = append(village.Blocked, string(cells))
	}
	got, err := json.MarshalIndent(village, "", "  ")
	if err != nil {
		t.Fatalf("encode the village: %v", err)
	}
	got = append(got, '\n')

	if *updateV2Village {
		if err := os.WriteFile(path, got, 0o644); err != nil {
			t.Fatalf("write the village file: %v", err)
		}
		return
	}
	want, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read the village file: %v", err)
	}
	if !bytes.Equal(got, want) {
		t.Errorf("%s is not what LoadMap gives; if the village changed on purpose, run\n"+
			"go test ./internal/world -run TestV2VillageFile -update\n"+
			"LoadMap gives:\n%s\nthe file holds:\n%s", path, got, want)
	}
}
