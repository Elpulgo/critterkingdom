package world

import (
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

func TestMap_Items_APointItemLiesOnItsPointAndARectangleItemAtItsCentreInLayerOrder(t *testing.T) {
	// The hat is a point at Tiled (640,384), so world (80,48). The berry's
	// rectangle covers Tiled (256,128)..(512,256), so world (32,16)..(64,32)
	// with its centre at (48,24). The npc between them is not an item.
	m, err := LoadMap(markerMap(``, `
		{"id": 12, "type": "item", "x": 640, "y": 384, "point": true,
			"properties": [{"name": "item_id", "type": "string", "value": "grandmas_hat"},
				{"name": "quest", "type": "string", "value": "missing_hat"}]},
		{"id": 3, "type": "npc", "x": 128, "y": 128, "point": true,
			"properties": [{"name": "id", "type": "string", "value": "baker_badger"}]},
		{"id": 5, "type": "item", "x": 256, "y": 128, "width": 256, "height": 128,
			"properties": [{"name": "item_id", "type": "string", "value": "berry"}]}`))
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}

	want := []ItemSpawn{
		{ObjectID: 12, ItemID: "grandmas_hat", Quest: "missing_hat", Pos: geom.Vec{X: 80, Y: 48}},
		{ObjectID: 5, ItemID: "berry", Quest: "", Pos: geom.Vec{X: 48, Y: 24}},
	}
	got := m.Items()
	if len(got) != len(want) {
		t.Fatalf("Items() = %+v; want %+v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("Items()[%d] = %+v; want %+v", i, got[i], want[i])
		}
	}
}

func TestLoadMap_RejectsAnItemObjectWithoutAnItemID(t *testing.T) {
	tests := []struct {
		name    string
		objects string
		wantErr string
	}{
		{
			name: "no item_id property",
			objects: `{"id": 31, "type": "item", "x": 128, "y": 128, "point": true,
				"properties": [{"name": "quest", "type": "string", "value": "berry_pie"}]}`,
			wantErr: "object 31",
		},
		{
			name: "empty item_id",
			objects: `{"id": 32, "type": "item", "x": 128, "y": 128, "point": true,
				"properties": [{"name": "item_id", "type": "string", "value": ""}]}`,
			wantErr: "object 32",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := LoadMap(markerMap(``, tt.objects))
			if err == nil {
				t.Fatalf("LoadMap succeeded; want error containing %q", tt.wantErr)
			}
			if !strings.Contains(err.Error(), tt.wantErr) {
				t.Errorf("LoadMap error = %q; want it to contain %q", err.Error(), tt.wantErr)
			}
		})
	}
}
