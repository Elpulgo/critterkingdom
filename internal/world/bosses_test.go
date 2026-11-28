package world

import (
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

func TestMap_Bosses_GivesEachBossObjectsIDAndWorldPositionInLayerOrder(t *testing.T) {
	// An enemy sits between the two bosses to show that only boss objects are
	// returned, and that layer order is kept.
	m, err := LoadMap(markerMap(``, `
		{"id": 12, "type": "boss", "x": 640, "y": 320, "point": true,
			"properties": [{"name": "boss", "type": "string", "value": "grumbling_grub"}]},
		{"id": 13, "type": "enemy", "x": 128, "y": 128, "point": true,
			"properties": [{"name": "enemy", "type": "string", "value": "sulky_slime"}]},
		{"id": 14, "type": "boss", "x": 96, "y": 480, "point": true,
			"properties": [{"name": "boss", "type": "string", "value": "other_boss"}]}`))
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}

	// Tiled (640,320) / 8 = world (80,40); Tiled (96,480) / 8 = world (12,60).
	want := []BossMarker{
		{ObjectID: 12, BossID: "grumbling_grub", Pos: geom.Vec{X: 80, Y: 40}},
		{ObjectID: 14, BossID: "other_boss", Pos: geom.Vec{X: 12, Y: 60}},
	}
	got := m.Bosses()
	if len(got) != len(want) {
		t.Fatalf("Bosses() = %+v; want %+v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("Bosses()[%d] = %+v; want %+v", i, got[i], want[i])
		}
	}

	// The result is a copy: changing it leaves the map's bosses alone.
	got[0].BossID = "changed"
	if again := m.Bosses(); again[0].BossID != "grumbling_grub" {
		t.Errorf("after changing the returned slice, Bosses()[0].BossID = %q; want %q", again[0].BossID, "grumbling_grub")
	}
}

func TestLoadMap_RejectsABossObjectWithoutABossID(t *testing.T) {
	tests := []struct {
		name       string
		properties string
	}{
		{"no boss property", ``},
		{"empty boss property", `{"name": "boss", "type": "string", "value": ""}`},
		{"boss property is a number", `{"name": "boss", "type": "int", "value": 3}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := LoadMap(markerMap(``, `{"id": 31, "type": "boss", "x": 128, "y": 128, "point": true,
				"properties": [`+tt.properties+`]}`))
			if err == nil {
				t.Fatal("LoadMap succeeded; want error naming the objects layer and object 31")
			}
			if !strings.Contains(err.Error(), "objects object 31") {
				t.Errorf("LoadMap error = %q; want it to contain %q", err.Error(), "objects object 31")
			}
		})
	}
}
