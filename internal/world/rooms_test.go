package world

import (
	"reflect"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

func rect(minX, minY, maxX, maxY float64) geom.Rect {
	return geom.Rect{Min: geom.Vec{X: minX, Y: minY}, Max: geom.Vec{X: maxX, Y: maxY}}
}

func TestMap_RoomsCarryTheirDoorsAndCheckpointsTheirAreas(t *testing.T) {
	// A Tiled pixel is an eighth of a world pixel, so Tiled (128,0)..(512,384) is
	// world (16,0)..(64,48). The west door comes before its room in the layer.
	m, err := LoadMap(markerMap(``, `
		{"id": 3, "type": "room_door", "x": 128, "y": 128, "width": 128, "height": 128,
			"properties": [{"name": "room", "type": "string", "value": "bramble_hall"}]},
		{"id": 4, "name": "bramble_hall", "type": "room", "x": 128, "y": 0, "width": 384, "height": 384,
			"properties": [{"name": "locks_doors", "type": "bool", "value": true}]},
		{"id": 5, "name": "meadow_patch", "type": "room", "x": 512, "y": 0, "width": 256, "height": 256},
		{"id": 6, "type": "room_door", "x": 384, "y": 256, "width": 128, "height": 128,
			"properties": [{"name": "room", "type": "string", "value": "bramble_hall"}]},
		{"id": 7, "type": "checkpoint", "x": 0, "y": 256, "width": 128, "height": 256}`))
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}

	wantRooms := []Room{
		{
			ID:         "bramble_hall",
			Rect:       rect(16, 0, 64, 48),
			LocksDoors: true,
			Doors:      []geom.Rect{rect(16, 16, 32, 32), rect(48, 32, 64, 48)},
		},
		{ID: "meadow_patch", Rect: rect(64, 0, 96, 32)},
	}
	rooms := m.Rooms()
	if !reflect.DeepEqual(rooms, wantRooms) {
		t.Errorf("Rooms() = %+v; want %+v", rooms, wantRooms)
	}
	wantCheckpoints := []geom.Rect{rect(0, 32, 16, 64)}
	checkpoints := m.Checkpoints()
	if !reflect.DeepEqual(checkpoints, wantCheckpoints) {
		t.Errorf("Checkpoints() = %+v; want %+v", checkpoints, wantCheckpoints)
	}

	// The scene will lock doors per visit; what it is handed must not change
	// the map that the next visit loads from.
	rooms[0].Doors[0] = geom.Rect{}
	checkpoints[0] = geom.Rect{}
	if got := m.Rooms(); !reflect.DeepEqual(got, wantRooms) {
		t.Errorf("Rooms() after changing an earlier result = %+v; want %+v", got, wantRooms)
	}
	if got := m.Checkpoints(); !reflect.DeepEqual(got, wantCheckpoints) {
		t.Errorf("Checkpoints() after changing an earlier result = %+v; want %+v", got, wantCheckpoints)
	}
}

func TestLoadMap_RejectsRoomsDoorsAndCheckpointsThatCannotBeUsed(t *testing.T) {
	const locks = `"properties": [{"name": "locks_doors", "type": "bool", "value": true}]`
	const hall = `{"id": 1, "name": "hall", "type": "room", "x": 0, "y": 0, "width": 256, "height": 256, ` + locks + `}`
	tests := []struct {
		name    string
		objects string
		wantErr string
	}{
		{
			name:    "room without a name",
			objects: `{"id": 31, "type": "room", "x": 0, "y": 0, "width": 256, "height": 256}`,
			wantErr: "object 31",
		},
		{
			name: "room with a name already used",
			objects: hall + `,
				{"id": 32, "name": "hall", "type": "room", "x": 256, "y": 0, "width": 256, "height": 256}`,
			wantErr: "object 32",
		},
		{
			name:    "room with zero width",
			objects: `{"id": 33, "name": "hall", "type": "room", "x": 0, "y": 0, "width": 0, "height": 256}`,
			wantErr: "object 33",
		},
		{
			name:    "room with zero height",
			objects: `{"id": 34, "name": "hall", "type": "room", "x": 0, "y": 0, "width": 256, "height": 0}`,
			wantErr: "object 34",
		},
		{
			name: "door with zero size",
			objects: hall + `,
				{"id": 35, "type": "room_door", "x": 0, "y": 0, "width": 0, "height": 0,
					"properties": [{"name": "room", "type": "string", "value": "hall"}]}`,
			wantErr: "object 35",
		},
		{
			name: "door without a room",
			objects: hall + `,
				{"id": 36, "type": "room_door", "x": 0, "y": 0, "width": 128, "height": 128}`,
			wantErr: "object 36",
		},
		{
			name: "door naming a room the map does not have",
			objects: hall + `,
				{"id": 37, "type": "room_door", "x": 0, "y": 0, "width": 128, "height": 128,
					"properties": [{"name": "room", "type": "string", "value": "cellar"}]}`,
			wantErr: "object 37",
		},
		{
			name: "door before a room that does not lock its doors",
			objects: `{"id": 38, "type": "room_door", "x": 0, "y": 0, "width": 128, "height": 128,
					"properties": [{"name": "room", "type": "string", "value": "patch"}]},
				{"id": 2, "name": "patch", "type": "room", "x": 0, "y": 0, "width": 256, "height": 256}`,
			wantErr: "object 38",
		},
		{
			name: "door of a room with locks_doors false",
			objects: `{"id": 2, "name": "patch", "type": "room", "x": 0, "y": 0, "width": 256, "height": 256,
					"properties": [{"name": "locks_doors", "type": "bool", "value": false}]},
				{"id": 39, "type": "room_door", "x": 0, "y": 0, "width": 128, "height": 128,
					"properties": [{"name": "room", "type": "string", "value": "patch"}]}`,
			wantErr: "object 39",
		},
		{
			name:    "checkpoint with zero size",
			objects: `{"id": 40, "type": "checkpoint", "x": 0, "y": 0, "width": 0, "height": 0}`,
			wantErr: "object 40",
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
