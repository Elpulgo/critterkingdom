package world

import (
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/entity"
)

// boardMap loads a map of 128 px tiles whose collision layer is drawn by
// picture, one string per row with '#' for a solid cell and '.' for an open
// one, and whose objects layer holds objs.
func boardMap(t *testing.T, picture []string, objs ...string) *Map {
	t.Helper()
	rows, cols := len(picture), len(picture[0])
	data := make([]string, 0, rows*cols)
	for _, line := range picture {
		for _, ch := range line {
			if ch == '#' {
				data = append(data, "1")
			} else {
				data = append(data, "0")
			}
		}
	}
	tmj := fmt.Sprintf(`{
		"orientation": "orthogonal", "infinite": false,
		"width": %d, "height": %d, "tilewidth": 128, "tileheight": 128,
		"tilesets": [{"firstgid": 1, "name": "solid", "tilecount": 1}],
		"layers": [
			{"name": "collision", "type": "tilelayer", "width": %d, "height": %d, "data": [%s]},
			{"name": "objects", "type": "objectgroup", "objects": [%s]}
		]
	}`, cols, rows, cols, rows, strings.Join(data, ","), objects(objs...))
	m, err := LoadMap([]byte(tmj))
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}
	return m
}

// wallsPicture draws g like boardMap's picture: '#' for solid, '.' for open.
func wallsPicture(g *Grid) []string {
	lines := make([]string, g.Rows)
	for row := range lines {
		var sb strings.Builder
		for col := 0; col < g.Cols; col++ {
			if g.Solid(col, row) {
				sb.WriteByte('#')
			} else {
				sb.WriteByte('.')
			}
		}
		lines[row] = sb.String()
	}
	return lines
}

// checkWalls fails t when g does not look like want.
func checkWalls(t *testing.T, g *Grid, want ...string) {
	t.Helper()
	if got := wallsPicture(g); !slices.Equal(got, want) {
		t.Errorf("Walls() =\n%s\nwant\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

// checkBlock fails t when the block objectID does not stand on want.
func checkBlock(t *testing.T, b *Board, objectID int, want Cell) {
	t.Helper()
	if got, ok := b.BlockCell(objectID); !ok || got != want {
		t.Errorf("BlockCell(%d) = %v, %v; want %v, true", objectID, got, ok, want)
	}
}

func TestBoard_ABlockCannotBePushedIntoAWallOffTheMapIntoAnotherBlockOrIntoAClosedDoor(t *testing.T) {
	// Blocks 1 (1,0), 2 (1,1), 3 (2,1), 4 (3,2) and 7 (5,0); the door 5 on
	// (4,2) stays closed because its switch 6 on (5,3) carries no block.
	m := boardMap(t, []string{
		"#.....",
		"......",
		"......",
		"......",
	},
		cellObject(1, "push_block", 1, 0),
		cellObject(2, "push_block", 1, 1),
		cellObject(3, "push_block", 2, 1),
		cellObject(4, "push_block", 3, 2),
		cellObject(5, "door", 4, 2, strProp("puzzle", "gate")),
		cellObject(6, "flower_switch", 5, 3, strProp("puzzle", "gate")),
		cellObject(7, "push_block", 5, 0),
	)
	startCells := map[int]Cell{1: {1, 0}, 2: {1, 1}, 3: {2, 1}, 4: {3, 2}, 7: {5, 0}}

	tests := []struct {
		name string
		from Cell
		dir  entity.Facing
	}{
		{"into a wall of the map", Cell{1, 0}, entity.FacingLeft},
		{"off the top of the map", Cell{1, 0}, entity.FacingUp},
		{"off the right of the map", Cell{5, 0}, entity.FacingRight},
		{"into another block", Cell{1, 1}, entity.FacingRight},
		{"into a closed door", Cell{3, 2}, entity.FacingRight},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b := NewBoard(m, BoardStart{})
			if b.Push(tc.from, tc.dir) {
				t.Errorf("Push(%v, %v) = true; want false", tc.from, tc.dir)
			}
			for id, c := range startCells {
				checkBlock(t, b, id, c)
			}
			checkWalls(t, b.Walls(),
				"##...#",
				".##...",
				"...##.",
				"......",
			)
		})
	}
}

func TestBoard_PushingBlocksOntoEverySwitchSolvesThePuzzleAndOpensItsDoorWhichStayOpenAfterABlockIsPushedOff(t *testing.T) {
	// Blocks 1 (0,1) and 2 (0,2), switches 3 (1,1) and 4 (1,2); the door 5
	// covers (4,1) and (4,2).
	m := boardMap(t, []string{
		"......",
		"......",
		"......",
		"......",
	},
		cellObject(1, "push_block", 0, 1, strProp("puzzle", "gate")),
		cellObject(2, "push_block", 0, 2, strProp("puzzle", "gate")),
		cellObject(3, "flower_switch", 1, 1, strProp("puzzle", "gate")),
		cellObject(4, "flower_switch", 1, 2, strProp("puzzle", "gate")),
		`{"id": 5, "type": "door", "x": 512, "y": 128, "width": 128, "height": 256,
			"properties": [{"name": "puzzle", "type": "string", "value": "gate"}]}`,
	)
	b := NewBoard(m, BoardStart{})

	if !b.Push(Cell{0, 1}, entity.FacingRight) {
		t.Fatal("Push((0,1), right) = false; want true")
	}
	if b.Solved("gate") || b.DoorOpen(5) {
		t.Errorf("with one of two switches pressed: Solved = %v, DoorOpen = %v; want false, false", b.Solved("gate"), b.DoorOpen(5))
	}
	if got := b.TakeSolved(); len(got) != 0 {
		t.Errorf("TakeSolved() = %v with one of two switches pressed; want none", got)
	}
	checkWalls(t, b.Walls(),
		"......",
		".#..#.",
		"#...#.",
		"......",
	)

	if !b.Push(Cell{0, 2}, entity.FacingRight) {
		t.Fatal("Push((0,2), right) = false; want true")
	}
	if !b.Solved("gate") || !b.DoorOpen(5) {
		t.Errorf("with both switches pressed: Solved = %v, DoorOpen = %v; want true, true", b.Solved("gate"), b.DoorOpen(5))
	}
	if got := b.TakeSolved(); !slices.Equal(got, []string{"gate"}) {
		t.Errorf("TakeSolved() = %v; want [gate]", got)
	}
	if got := b.TakeSolved(); len(got) != 0 {
		t.Errorf("second TakeSolved() = %v; want none", got)
	}
	checkWalls(t, b.Walls(),
		"......",
		".#....",
		".#....",
		"......",
	)

	if !b.Push(Cell{1, 1}, entity.FacingRight) {
		t.Fatal("Push((1,1), right) = false; want true")
	}
	checkBlock(t, b, 1, Cell{2, 1})
	if !b.Solved("gate") || !b.DoorOpen(5) {
		t.Errorf("after pushing a block off: Solved = %v, DoorOpen = %v; want true, true", b.Solved("gate"), b.DoorOpen(5))
	}
	if got := b.TakeSolved(); len(got) != 0 {
		t.Errorf("TakeSolved() = %v after pushing a block off; want none", got)
	}
	checkWalls(t, b.Walls(),
		"......",
		"..#...",
		".#....",
		"......",
	)
}

func TestBoard_APuzzleRememberedAsSolvedStartsWithItsDoorOpenAndItsBlocksOnItsSwitchesAndIsNotAnnouncedAgain(t *testing.T) {
	// Blocks 1 (0,1) and 2 (0,2) carry the puzzle and go onto switches 3
	// (1,1) and 4 (1,2); block 6 (3,3) carries no puzzle and stays. The door
	// 5 on (4,1) stands on a wall of the map, which stays solid when it opens.
	m := boardMap(t, []string{
		"......",
		"....#.",
		"......",
		"......",
	},
		cellObject(1, "push_block", 0, 1, strProp("puzzle", "gate")),
		cellObject(2, "push_block", 0, 2, strProp("puzzle", "gate")),
		cellObject(3, "flower_switch", 1, 1, strProp("puzzle", "gate")),
		cellObject(4, "flower_switch", 1, 2, strProp("puzzle", "gate")),
		`{"id": 5, "type": "door", "x": 512, "y": 128, "width": 128, "height": 256,
			"properties": [{"name": "puzzle", "type": "string", "value": "gate"}]}`,
		cellObject(6, "push_block", 3, 3),
	)
	b := NewBoard(m, BoardStart{Solved: []string{"gate"}})

	if !b.Solved("gate") || !b.DoorOpen(5) {
		t.Errorf("Solved = %v, DoorOpen = %v; want true, true", b.Solved("gate"), b.DoorOpen(5))
	}
	checkBlock(t, b, 1, Cell{1, 1})
	checkBlock(t, b, 2, Cell{1, 2})
	checkBlock(t, b, 6, Cell{3, 3})
	checkWalls(t, b.Walls(),
		"......",
		".#..#.",
		".#....",
		"...#..",
	)
	if got := b.TakeSolved(); len(got) != 0 {
		t.Errorf("TakeSolved() = %v; want none for a remembered puzzle", got)
	}
}
