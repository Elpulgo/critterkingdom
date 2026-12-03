package world

import (
	"strings"
	"testing"
)

// A wall slot holds one sticker drawn in one tile, so a slot of another size
// or off the map's cells is a map mistake that must stop the map loading.
func TestLoadMap_RejectsWallSlotsThatAreNotOneTileOnACellNamingTheObject(t *testing.T) {
	tests := []struct {
		name    string
		objects string
	}{
		{"two tiles wide", `{"id": 51, "type": "wall_slot", "x": 128, "y": 128, "width": 256, "height": 128}`},
		{"a point", `{"id": 51, "type": "wall_slot", "x": 128, "y": 128, "width": 0, "height": 0, "point": true}`},
		{"half a tile off the grid", `{"id": 51, "type": "wall_slot", "x": 192, "y": 128, "width": 128, "height": 128}`},
		{"past the map's right edge", `{"id": 51, "type": "wall_slot", "x": 768, "y": 128, "width": 128, "height": 128}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := LoadMap(markerMap(``, tt.objects))
			if err == nil {
				t.Fatal("LoadMap succeeded; want an error naming object 51")
			}
			if !strings.Contains(err.Error(), "object 51") {
				t.Errorf("LoadMap error = %q; want it to name object 51", err.Error())
			}
		})
	}
}
