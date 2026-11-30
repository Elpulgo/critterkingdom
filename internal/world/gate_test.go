package world

import (
	"reflect"
	"strings"
	"testing"
)

func TestMap_GatesCarryTheirObjectIDAreaNeedsAndQuest(t *testing.T) {
	// A Tiled pixel is an eighth of a world pixel, so Tiled (128,256)..(256,384)
	// is world (16,32)..(32,48).
	m, err := LoadMap(markerMap(``, `
		{"id": 7, "type": "gate", "x": 128, "y": 256, "width": 128, "height": 128,
			"properties": [{"name": "needs", "type": "string", "value": "light"}]},
		{"id": 9, "type": "gate", "x": 512, "y": 0, "width": 128, "height": 256,
			"properties": [{"name": "needs", "type": "string", "value": "quest"},
				{"name": "quest", "type": "string", "value": "fix_bridge"}]}`))
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}
	want := []Gate{
		{ObjectID: 7, Rect: rect(16, 32, 32, 48), Needs: GateNeedsLight},
		{ObjectID: 9, Rect: rect(64, 0, 80, 32), Needs: GateNeedsQuest, Quest: "fix_bridge"},
	}
	if got := m.Gates(); !reflect.DeepEqual(got, want) {
		t.Errorf("Gates() = %+v; want %+v", got, want)
	}
}

func TestLoadMap_RejectsGatesThatCannotBeOpenedNamingTheObject(t *testing.T) {
	const light = `"properties": [{"name": "needs", "type": "string", "value": "light"}]`
	tests := []struct {
		name    string
		objects string
		wantErr string
	}{
		{
			name:    "gate with zero width",
			objects: `{"id": 41, "type": "gate", "x": 0, "y": 0, "width": 0, "height": 128, ` + light + `}`,
			wantErr: "object 41",
		},
		{
			name:    "gate with zero height",
			objects: `{"id": 42, "type": "gate", "x": 0, "y": 0, "width": 128, "height": 0, ` + light + `}`,
			wantErr: "object 42",
		},
		{
			name:    "gate without needs",
			objects: `{"id": 43, "type": "gate", "x": 0, "y": 0, "width": 128, "height": 128}`,
			wantErr: "object 43",
		},
		{
			name: "gate needing something no gate opens for",
			objects: `{"id": 44, "type": "gate", "x": 0, "y": 0, "width": 128, "height": 128,
				"properties": [{"name": "needs", "type": "string", "value": "key"}]}`,
			wantErr: "object 44",
		},
		{
			name: "quest gate naming no quest",
			objects: `{"id": 45, "type": "gate", "x": 0, "y": 0, "width": 128, "height": 128,
				"properties": [{"name": "needs", "type": "string", "value": "quest"}]}`,
			wantErr: "object 45",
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
