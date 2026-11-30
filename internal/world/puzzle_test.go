package world

import (
	"fmt"
	"strings"
	"testing"
)

// cellObject returns a Tiled rectangle object that covers the cell col, row
// of a markerMap exactly, with the given properties as a JSON array body.
func cellObject(id int, typ string, col, row int, props ...string) string {
	return fmt.Sprintf(`{"id": %d, "type": %q, "x": %d, "y": %d, "width": 128, "height": 128, "properties": [%s]}`,
		id, typ, col*128, row*128, strings.Join(props, ", "))
}

// strProp, numProp and boolProp return one Tiled property as JSON.
func strProp(name, value string) string {
	return fmt.Sprintf(`{"name": %q, "type": "string", "value": %q}`, name, value)
}

func numProp(name string, value float64) string {
	return fmt.Sprintf(`{"name": %q, "type": "float", "value": %v}`, name, value)
}

func boolProp(name string, value bool) string {
	return fmt.Sprintf(`{"name": %q, "type": "bool", "value": %v}`, name, value)
}

func objects(objs ...string) string { return strings.Join(objs, ",\n") }

func TestMap_Puzzles_ReadsEveryPieceWithItsCellsPuzzleOrderColourHoldsAndKeyInLayerOrder(t *testing.T) {
	// The pot 7 is a point at Tiled (192,192), world (24,24), so cell (1,1).
	// The door 8 covers Tiled (256,128)..(512,256), cells (2,1) and (3,1).
	// The pot 10 straddles cells: Tiled (480,140)..(608,268) has its centre
	// at world (68,25.5), cell (4,1). The npc is not a puzzle piece.
	m, err := LoadMap(markerMap(``, objects(
		cellObject(1, "push_block", 0, 0, strProp("puzzle", "gate")),
		cellObject(2, "flower_switch", 1, 0, strProp("puzzle", "gate")),
		cellObject(3, "mushroom", 2, 0, strProp("puzzle", "shrooms"), numProp("order", 2), strProp("colour", "blue")),
		cellObject(4, "mushroom", 3, 0, strProp("puzzle", "shrooms"), numProp("order", 1), strProp("colour", "red")),
		cellObject(5, "painting", 4, 0, strProp("puzzle", "shrooms")),
		`{"id": 20, "type": "npc", "x": 640, "y": 0, "point": true,
			"properties": [{"name": "id", "type": "string", "value": "baker_badger"}]}`,
		cellObject(6, "step_tile", 0, 1, strProp("puzzle", "steps"), numProp("order", 1)),
		`{"id": 7, "type": "pot", "x": 192, "y": 192, "point": true,
			"properties": [{"name": "holds", "type": "string", "value": "key"}]}`,
		`{"id": 8, "type": "door", "x": 256, "y": 128, "width": 256, "height": 128,
			"properties": [{"name": "puzzle", "type": "string", "value": "gate"}]}`,
		cellObject(9, "door", 5, 3, boolProp("key", true)),
		`{"id": 10, "type": "pot", "x": 480, "y": 140, "width": 128, "height": 128}`,
	)))
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}

	want := []PuzzlePiece{
		{ObjectID: 1, Kind: PushBlock, Min: Cell{0, 0}, Max: Cell{0, 0}, Puzzle: "gate"},
		{ObjectID: 2, Kind: FlowerSwitch, Min: Cell{1, 0}, Max: Cell{1, 0}, Puzzle: "gate"},
		{ObjectID: 3, Kind: Mushroom, Min: Cell{2, 0}, Max: Cell{2, 0}, Puzzle: "shrooms", Order: 2, Colour: "blue"},
		{ObjectID: 4, Kind: Mushroom, Min: Cell{3, 0}, Max: Cell{3, 0}, Puzzle: "shrooms", Order: 1, Colour: "red"},
		{ObjectID: 5, Kind: Painting, Min: Cell{4, 0}, Max: Cell{4, 0}, Puzzle: "shrooms"},
		{ObjectID: 6, Kind: StepTile, Min: Cell{0, 1}, Max: Cell{0, 1}, Puzzle: "steps", Order: 1},
		{ObjectID: 7, Kind: Pot, Min: Cell{1, 1}, Max: Cell{1, 1}, Holds: "key"},
		{ObjectID: 8, Kind: Door, Min: Cell{2, 1}, Max: Cell{3, 1}, Puzzle: "gate"},
		{ObjectID: 9, Kind: Door, Min: Cell{5, 3}, Max: Cell{5, 3}, Key: true},
		{ObjectID: 10, Kind: Pot, Min: Cell{4, 1}, Max: Cell{4, 1}},
	}
	got := m.Puzzles()
	if len(got) != len(want) {
		t.Fatalf("Puzzles() = %+v; want %+v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("Puzzles()[%d] = %+v; want %+v", i, got[i], want[i])
		}
	}
}

func TestLoadMap_RejectsAPuzzleObjectThatCannotBePlayedNamingItsID(t *testing.T) {
	tests := []struct {
		name    string
		objects string
		badID   int
	}{
		{"flower_switch without puzzle", objects(
			cellObject(31, "flower_switch", 1, 1)), 31},
		{"mushroom without puzzle", objects(
			cellObject(31, "mushroom", 1, 1, numProp("order", 1), strProp("colour", "red"))), 31},
		{"painting without puzzle", objects(
			cellObject(31, "painting", 1, 1)), 31},
		{"step_tile without puzzle", objects(
			cellObject(31, "step_tile", 1, 1, numProp("order", 1))), 31},
		{"mushroom without order", objects(
			cellObject(31, "mushroom", 1, 1, strProp("puzzle", "p"), strProp("colour", "red"))), 31},
		{"step_tile with order 0", objects(
			cellObject(31, "step_tile", 1, 1, strProp("puzzle", "p"), numProp("order", 0))), 31},
		{"step_tile with order 1.5", objects(
			cellObject(31, "step_tile", 1, 1, strProp("puzzle", "p"), numProp("order", 1.5))), 31},
		{"step_tile with order as a string", objects(
			cellObject(31, "step_tile", 1, 1, strProp("puzzle", "p"), strProp("order", "1"))), 31},
		{"order repeated in one puzzle", objects(
			cellObject(31, "step_tile", 1, 1, strProp("puzzle", "p"), numProp("order", 1)),
			cellObject(32, "step_tile", 2, 1, strProp("puzzle", "p"), numProp("order", 1))), 32},
		{"order skipping a number", objects(
			cellObject(31, "step_tile", 1, 1, strProp("puzzle", "p"), numProp("order", 1)),
			cellObject(32, "step_tile", 2, 1, strProp("puzzle", "p"), numProp("order", 3))), 32},
		{"mushroom without colour", objects(
			cellObject(31, "mushroom", 1, 1, strProp("puzzle", "p"), numProp("order", 1))), 31},
		{"mushroom with an unknown colour", objects(
			cellObject(31, "mushroom", 1, 1, strProp("puzzle", "p"), numProp("order", 1), strProp("colour", "pink"))), 31},
		{"mushroom colour used twice in one puzzle", objects(
			cellObject(31, "mushroom", 1, 1, strProp("puzzle", "p"), numProp("order", 1), strProp("colour", "red")),
			cellObject(32, "mushroom", 2, 1, strProp("puzzle", "p"), numProp("order", 2), strProp("colour", "red"))), 32},
		{"puzzle mixing a switch and a step tile", objects(
			cellObject(31, "flower_switch", 1, 1, strProp("puzzle", "p")),
			cellObject(32, "step_tile", 2, 1, strProp("puzzle", "p"), numProp("order", 1))), 32},
		{"puzzle mixing a mushroom and a switch", objects(
			cellObject(31, "mushroom", 1, 1, strProp("puzzle", "p"), numProp("order", 1), strProp("colour", "red")),
			cellObject(32, "flower_switch", 2, 1, strProp("puzzle", "p"))), 32},
		{"push_block whose puzzle has no switches", objects(
			cellObject(31, "step_tile", 1, 1, strProp("puzzle", "p"), numProp("order", 1)),
			cellObject(32, "push_block", 2, 1, strProp("puzzle", "p"))), 32},
		{"push_block whose puzzle has no pieces at all", objects(
			cellObject(31, "push_block", 1, 1, strProp("puzzle", "nowhere"))), 31},
		{"painting whose puzzle has no mushrooms", objects(
			cellObject(31, "step_tile", 1, 1, strProp("puzzle", "p"), numProp("order", 1)),
			cellObject(32, "painting", 2, 1, strProp("puzzle", "p"))), 32},
		{"door without area", objects(
			`{"id": 31, "type": "door", "x": 128, "y": 128, "point": true,
				"properties": [{"name": "key", "type": "bool", "value": true}]}`), 31},
		{"door with both key and puzzle", objects(
			cellObject(31, "flower_switch", 1, 1, strProp("puzzle", "p")),
			cellObject(32, "door", 2, 1, boolProp("key", true), strProp("puzzle", "p"))), 32},
		{"door with neither key nor puzzle", objects(
			cellObject(31, "door", 2, 1)), 31},
		{"door with key false and no puzzle", objects(
			cellObject(31, "door", 2, 1, boolProp("key", false))), 31},
		{"door whose puzzle no solving piece has", objects(
			cellObject(31, "push_block", 1, 1),
			cellObject(32, "door", 2, 1, strProp("puzzle", "p"))), 32},
		{"block and pot on one cell", objects(
			cellObject(31, "push_block", 1, 1),
			cellObject(32, "pot", 1, 1)), 32},
		{"door covering a mushroom", objects(
			cellObject(31, "mushroom", 3, 2, strProp("puzzle", "p"), numProp("order", 1), strProp("colour", "red")),
			`{"id": 32, "type": "door", "x": 256, "y": 256, "width": 256, "height": 128,
				"properties": [{"name": "puzzle", "type": "string", "value": "p"}]}`), 32},
		{"pot right of the map", objects(
			cellObject(31, "pot", 6, 1)), 31},
		{"step_tile above the map", objects(
			cellObject(31, "step_tile", 1, -1, strProp("puzzle", "p"), numProp("order", 1))), 31},
		{"door reaching past the bottom of the map", objects(
			`{"id": 31, "type": "door", "x": 128, "y": 384, "width": 128, "height": 256,
				"properties": [{"name": "key", "type": "bool", "value": true}]}`), 31},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			want := fmt.Sprintf("object %d:", tt.badID)
			_, err := LoadMap(markerMap(``, tt.objects))
			if err == nil {
				t.Fatalf("LoadMap succeeded; want error containing %q", want)
			}
			if !strings.Contains(err.Error(), want) {
				t.Errorf("LoadMap error = %q; want it to contain %q", err.Error(), want)
			}
		})
	}
}

func TestLoadMap_RejectsABrambleOrShallowWaterThatCannotBePlayedNamingItsID(t *testing.T) {
	tests := []struct {
		name    string
		objects string
		badID   int
	}{
		{"shallow_water without area", objects(
			`{"id": 31, "type": "shallow_water", "x": 128, "y": 128, "point": true}`), 31},
		{"shallow_water without width", objects(
			`{"id": 31, "type": "shallow_water", "x": 128, "y": 128, "width": 0, "height": 128}`), 31},
		{"bramble right of the map", objects(
			cellObject(31, "bramble", 6, 1)), 31},
		{"shallow_water reaching past the bottom of the map", objects(
			`{"id": 31, "type": "shallow_water", "x": 128, "y": 384, "width": 128, "height": 256}`), 31},
		{"bramble on a push block", objects(
			cellObject(31, "push_block", 1, 1),
			cellObject(32, "bramble", 1, 1)), 32},
		{"shallow_water covering a pot", objects(
			cellObject(31, "pot", 2, 1),
			`{"id": 32, "type": "shallow_water", "x": 128, "y": 128, "width": 256, "height": 128}`), 32},
		{"bramble in shallow water", objects(
			`{"id": 31, "type": "shallow_water", "x": 128, "y": 128, "width": 256, "height": 128}`,
			cellObject(32, "bramble", 2, 1)), 32},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			want := fmt.Sprintf("object %d:", tt.badID)
			_, err := LoadMap(markerMap(``, tt.objects))
			if err == nil {
				t.Fatalf("LoadMap succeeded; want error containing %q", want)
			}
			if !strings.Contains(err.Error(), want) {
				t.Errorf("LoadMap error = %q; want it to contain %q", err.Error(), want)
			}
		})
	}
}
