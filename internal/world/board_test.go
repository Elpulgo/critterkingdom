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
	m, err := LoadMap(pictureMap(picture, objs...))
	if err != nil {
		t.Fatalf("LoadMap: %v", err)
	}
	return m
}

// pictureMap returns the Tiled JSON of the map boardMap loads.
func pictureMap(picture []string, objs ...string) []byte {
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
	return fmt.Appendf(nil, `{
		"orientation": "orthogonal", "infinite": false,
		"width": %d, "height": %d, "tilewidth": 128, "tileheight": 128,
		"tilesets": [{"firstgid": 1, "name": "solid", "tilecount": 1}],
		"layers": [
			{"name": "collision", "type": "tilelayer", "width": %d, "height": %d, "data": [%s]},
			{"name": "objects", "type": "objectgroup", "objects": [%s]}
		]
	}`, cols, rows, cols, rows, strings.Join(data, ","), objects(objs...))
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

func TestBoard_ABlockCannotBePushedIntoAWallOffTheMapIntoAnotherBlockAMushroomAStandingPotOrAClosedDoor(t *testing.T) {
	// Blocks 1 (1,0), 2 (1,1), 3 (2,1), 4 (3,2), 7 (5,0) and 8 (1,3); the
	// door 5 on (4,2) stays closed because its switch 6 on (5,3) carries no
	// block. The mushroom 9 on (0,3) and the pot 11 on (4,0) are solid; the
	// step tile 10 on (2,3) and the switch are not.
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
		cellObject(8, "push_block", 1, 3),
		cellObject(9, "mushroom", 0, 3, strProp("puzzle", "shrooms"), numProp("order", 1), strProp("colour", "red")),
		cellObject(10, "step_tile", 2, 3, strProp("puzzle", "steps"), numProp("order", 1)),
		cellObject(11, "pot", 4, 0),
	)
	startCells := map[int]Cell{1: {1, 0}, 2: {1, 1}, 3: {2, 1}, 4: {3, 2}, 7: {5, 0}, 8: {1, 3}}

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
		{"into a mushroom", Cell{1, 3}, entity.FacingLeft},
		{"into a standing pot", Cell{5, 0}, entity.FacingLeft},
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
				"##..##",
				".##...",
				"...##.",
				"##....",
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

// mushroomRoom is a room with the painting 4 and three mushrooms of puzzle
// "shrooms" whose order is not their layer order: 1 blue (order 2) on (1,1),
// 2 red (order 1) on (3,1) and 3 yellow (order 3) on (5,1). The door 5 on
// (3,3) opens when the puzzle is solved.
func mushroomRoom(t *testing.T) *Map {
	t.Helper()
	return boardMap(t, []string{
		"......",
		"......",
		"......",
		"......",
	},
		cellObject(1, "mushroom", 1, 1, strProp("puzzle", "shrooms"), numProp("order", 2), strProp("colour", "blue")),
		cellObject(2, "mushroom", 3, 1, strProp("puzzle", "shrooms"), numProp("order", 1), strProp("colour", "red")),
		cellObject(3, "mushroom", 5, 1, strProp("puzzle", "shrooms"), numProp("order", 3), strProp("colour", "yellow")),
		cellObject(4, "painting", 0, 0, strProp("puzzle", "shrooms")),
		cellObject(5, "door", 3, 3, strProp("puzzle", "shrooms")),
	)
}

// checkLit fails t when the mushrooms 1, 2 and 3 are not lit as want says.
func checkLit(t *testing.T, b *Board, want [3]bool) {
	t.Helper()
	got := [3]bool{b.Lit(1), b.Lit(2), b.Lit(3)}
	if got != want {
		t.Errorf("Lit(1), Lit(2), Lit(3) = %v; want %v", got, want)
	}
}

func TestBoard_ThreeMushroomsLitInThePaintingsOrderSolveTheRoomAndOpenItsDoor(t *testing.T) {
	b := NewBoard(mushroomRoom(t), BoardStart{})

	for _, id := range []int{2, 1} {
		if !b.Light(id) {
			t.Fatalf("Light(%d) = false; want true", id)
		}
	}
	checkLit(t, b, [3]bool{true, true, false})
	if b.Solved("shrooms") || b.DoorOpen(5) {
		t.Errorf("with two of three lit: Solved = %v, DoorOpen = %v; want false, false", b.Solved("shrooms"), b.DoorOpen(5))
	}

	b.Light(3)
	checkLit(t, b, [3]bool{true, true, true})
	if !b.Solved("shrooms") || !b.DoorOpen(5) {
		t.Errorf("with all lit in order: Solved = %v, DoorOpen = %v; want true, true", b.Solved("shrooms"), b.DoorOpen(5))
	}
	if got := b.TakeSolved(); !slices.Equal(got, []string{"shrooms"}) {
		t.Errorf("TakeSolved() = %v; want [shrooms]", got)
	}
	checkWalls(t, b.Walls(),
		"......",
		".#.#.#",
		"......",
		"......",
	)
}

func TestBoard_AMushroomLitOutOfOrderLeavesNoneLitAndTheDoorClosed(t *testing.T) {
	b := NewBoard(mushroomRoom(t), BoardStart{})

	b.Light(2)
	b.Light(3)
	checkLit(t, b, [3]bool{false, false, false})
	if b.Solved("shrooms") || b.DoorOpen(5) {
		t.Errorf("after a wrong mushroom: Solved = %v, DoorOpen = %v; want false, false", b.Solved("shrooms"), b.DoorOpen(5))
	}
	if got := b.TakeSolved(); len(got) != 0 {
		t.Errorf("TakeSolved() = %v after a wrong mushroom; want none", got)
	}
	checkWalls(t, b.Walls(),
		"......",
		".#.#.#",
		"......",
		"...#..",
	)
}

// tileRoom is a room with the step tiles 1 (order 1) on (0,1), 2 (order 3)
// on (1,1) and 3 (order 2) on (2,1) of puzzle "steps"; the door 4 on (4,1)
// opens when the puzzle is solved.
func tileRoom(t *testing.T) *Map {
	t.Helper()
	return boardMap(t, []string{
		"......",
		"......",
		"......",
	},
		cellObject(1, "step_tile", 0, 1, strProp("puzzle", "steps"), numProp("order", 1)),
		cellObject(2, "step_tile", 1, 1, strProp("puzzle", "steps"), numProp("order", 3)),
		cellObject(3, "step_tile", 2, 1, strProp("puzzle", "steps"), numProp("order", 2)),
		cellObject(4, "door", 4, 1, strProp("puzzle", "steps")),
	)
}

// checkPressed fails t when the tiles 1, 2 and 3 are not pressed as want says.
func checkPressed(t *testing.T, b *Board, want [3]bool) {
	t.Helper()
	got := [3]bool{b.Pressed(1), b.Pressed(2), b.Pressed(3)}
	if got != want {
		t.Errorf("Pressed(1), Pressed(2), Pressed(3) = %v; want %v", got, want)
	}
}

func TestBoard_StepTilesSteppedOnInOrderSolveTheRoomAndOpenItsDoor(t *testing.T) {
	b := NewBoard(tileRoom(t), BoardStart{})

	for _, c := range []Cell{{0, 1}, {2, 1}} {
		if !b.Step(c) {
			t.Fatalf("Step(%v) = false; want true", c)
		}
	}
	checkPressed(t, b, [3]bool{true, false, true})
	if b.Solved("steps") || b.DoorOpen(4) {
		t.Errorf("with two of three pressed: Solved = %v, DoorOpen = %v; want false, false", b.Solved("steps"), b.DoorOpen(4))
	}

	b.Step(Cell{1, 1})
	checkPressed(t, b, [3]bool{true, true, true})
	if !b.Solved("steps") || !b.DoorOpen(4) {
		t.Errorf("with all pressed in order: Solved = %v, DoorOpen = %v; want true, true", b.Solved("steps"), b.DoorOpen(4))
	}
	if got := b.TakeSolved(); !slices.Equal(got, []string{"steps"}) {
		t.Errorf("TakeSolved() = %v; want [steps]", got)
	}
	checkWalls(t, b.Walls(),
		"......",
		"......",
		"......",
	)
}

func TestBoard_AWrongStepTileReleasesThePressedOnesAndACellWithoutATileChangesNothing(t *testing.T) {
	b := NewBoard(tileRoom(t), BoardStart{})

	b.Step(Cell{0, 1})
	b.Step(Cell{2, 1})
	if b.Step(Cell{3, 1}) {
		t.Error("Step((3,1)) = true on a cell without a tile; want false")
	}
	checkPressed(t, b, [3]bool{true, false, true})

	b.Step(Cell{0, 1})
	// The wrong tile is the first of the order, so it counts as a fresh start.
	checkPressed(t, b, [3]bool{true, false, false})

	b.Step(Cell{1, 1})
	checkPressed(t, b, [3]bool{false, false, false})
	if b.Solved("steps") || b.DoorOpen(4) {
		t.Errorf("after a wrong tile: Solved = %v, DoorOpen = %v; want false, false", b.Solved("steps"), b.DoorOpen(4))
	}
	if got := b.TakeSolved(); len(got) != 0 {
		t.Errorf("TakeSolved() = %v after a wrong tile; want none", got)
	}
}

func TestBoard_AMushroomOrTilePuzzleRememberedAsSolvedStartsAllLitOrPressedWithItsDoorOpen(t *testing.T) {
	// Mushrooms 1 and 2 with the door 3 (puzzle "shrooms"); tiles 4 and 5
	// with the door 6 (puzzle "steps").
	m := boardMap(t, []string{
		"......",
		"......",
		"......",
	},
		cellObject(1, "mushroom", 0, 0, strProp("puzzle", "shrooms"), numProp("order", 2), strProp("colour", "red")),
		cellObject(2, "mushroom", 1, 0, strProp("puzzle", "shrooms"), numProp("order", 1), strProp("colour", "blue")),
		cellObject(3, "door", 5, 0, strProp("puzzle", "shrooms")),
		cellObject(4, "step_tile", 0, 2, strProp("puzzle", "steps"), numProp("order", 1)),
		cellObject(5, "step_tile", 1, 2, strProp("puzzle", "steps"), numProp("order", 2)),
		cellObject(6, "door", 5, 2, strProp("puzzle", "steps")),
	)
	b := NewBoard(m, BoardStart{Solved: []string{"shrooms", "steps"}})

	if !b.Lit(1) || !b.Lit(2) || !b.DoorOpen(3) {
		t.Errorf("mushrooms: Lit(1) = %v, Lit(2) = %v, DoorOpen(3) = %v; want all true", b.Lit(1), b.Lit(2), b.DoorOpen(3))
	}
	if !b.Pressed(4) || !b.Pressed(5) || !b.DoorOpen(6) {
		t.Errorf("tiles: Pressed(4) = %v, Pressed(5) = %v, DoorOpen(6) = %v; want all true", b.Pressed(4), b.Pressed(5), b.DoorOpen(6))
	}
	checkWalls(t, b.Walls(),
		"##....",
		"......",
		"......",
	)
	if got := b.TakeSolved(); len(got) != 0 {
		t.Errorf("TakeSolved() = %v; want none for remembered puzzles", got)
	}
}

func TestBoard_ALiftedPotFreesItsCellForABlockAndGivesUpWhatItHidOnlyOnce(t *testing.T) {
	// The block 1 on (0,1) faces the pot 2 on (2,1), which hides a key; the
	// pot 3 on (4,1) hides nothing.
	m := boardMap(t, []string{
		".....",
		".....",
		".....",
	},
		cellObject(1, "push_block", 0, 1),
		cellObject(2, "pot", 2, 1, strProp("holds", "key")),
		cellObject(3, "pot", 4, 1),
	)
	b := NewBoard(m, BoardStart{})

	if !b.Push(Cell{0, 1}, entity.FacingRight) {
		t.Fatal("Push((0,1), right) = false; want true")
	}
	if b.Push(Cell{1, 1}, entity.FacingRight) {
		t.Error("Push((1,1), right) = true into a standing pot; want false")
	}
	if !b.PotStanding(2) {
		t.Error("PotStanding(2) = false before lifting; want true")
	}

	if holds, ok := b.Lift(2); holds != "key" || !ok {
		t.Errorf("Lift(2) = %q, %v; want \"key\", true", holds, ok)
	}
	if b.PotStanding(2) {
		t.Error("PotStanding(2) = true after lifting; want false")
	}
	checkWalls(t, b.Walls(),
		".....",
		".#..#",
		".....",
	)
	if holds, ok := b.Lift(2); holds != "" || ok {
		t.Errorf("second Lift(2) = %q, %v; want \"\", false", holds, ok)
	}
	if holds, ok := b.Lift(3); holds != "" || !ok {
		t.Errorf("Lift(3) of an empty pot = %q, %v; want \"\", true", holds, ok)
	}

	if !b.Push(Cell{1, 1}, entity.FacingRight) {
		t.Error("Push((1,1), right) = false onto the cell of a lifted pot; want true")
	}
	checkBlock(t, b, 1, Cell{2, 1})
}

func TestBoard_AKeyDoorBlocksTheWayUntilUnlockedAndADoorRememberedAsOpenStartsOpen(t *testing.T) {
	// Key doors 1 on (1,0) and 2 on (3,0); door 3 on (1,2) opens only by
	// puzzle "gate", whose switch 4 is on (4,2).
	m := boardMap(t, []string{
		".....",
		".....",
		".....",
	},
		cellObject(1, "door", 1, 0, boolProp("key", true)),
		cellObject(2, "door", 3, 0, boolProp("key", true)),
		cellObject(3, "door", 1, 2, strProp("puzzle", "gate")),
		cellObject(4, "flower_switch", 4, 2, strProp("puzzle", "gate")),
	)
	b := NewBoard(m, BoardStart{OpenDoors: []int{2}})

	if b.DoorOpen(1) || !b.DoorOpen(2) {
		t.Errorf("DoorOpen(1) = %v, DoorOpen(2) = %v; want false, true", b.DoorOpen(1), b.DoorOpen(2))
	}
	checkWalls(t, b.Walls(),
		".#...",
		".....",
		".#...",
	)

	if b.Unlock(3) {
		t.Error("Unlock(3) of a puzzle door = true; want false")
	}
	if !b.Unlock(1) {
		t.Error("Unlock(1) = false; want true")
	}
	if !b.DoorOpen(1) || b.DoorOpen(3) {
		t.Errorf("after unlocking: DoorOpen(1) = %v, DoorOpen(3) = %v; want true, false", b.DoorOpen(1), b.DoorOpen(3))
	}
	checkWalls(t, b.Walls(),
		".....",
		".....",
		".#...",
	)
}

func TestBoard_ABrambleBlocksTheWayUntilCutAndACutOneStaysOpen(t *testing.T) {
	// The block 3 on (1,1) faces the bramble 1 on (2,1); the bramble 2 on
	// (4,1) was cut earlier; the pot 4 on (0,0) is no bramble.
	m := boardMap(t, []string{
		".....",
		".....",
		".....",
	},
		cellObject(1, "bramble", 2, 1),
		cellObject(2, "bramble", 4, 1),
		cellObject(3, "push_block", 1, 1),
		cellObject(4, "pot", 0, 0),
	)
	b := NewBoard(m, BoardStart{CutBrambles: []int{2}})

	if !b.BrambleStanding(1) || b.BrambleStanding(2) {
		t.Errorf("BrambleStanding(1) = %v, BrambleStanding(2) = %v; want true, false", b.BrambleStanding(1), b.BrambleStanding(2))
	}
	checkWalls(t, b.Walls(),
		"#....",
		".##..",
		".....",
	)
	if b.Push(Cell{1, 1}, entity.FacingRight) {
		t.Error("Push((1,1), right) = true into a standing bramble; want false")
	}
	for _, id := range []int{2, 4, 99} {
		if b.Cut(id) {
			t.Errorf("Cut(%d) = true; want false for a cut bramble, a pot and an unknown id", id)
		}
	}

	if !b.Cut(1) {
		t.Fatal("Cut(1) = false; want true")
	}
	if b.Cut(1) {
		t.Error("second Cut(1) = true; want false")
	}
	if b.BrambleStanding(1) {
		t.Error("BrambleStanding(1) = true after cutting; want false")
	}
	checkWalls(t, b.Walls(),
		"#....",
		".#...",
		".....",
	)
	if !b.Push(Cell{1, 1}, entity.FacingRight) {
		t.Error("Push((1,1), right) = false onto a cut bramble's cell; want true")
	}
}

func TestBoard_ShallowWaterBlocksTheWayUntilTheCritterWadesAndAWallUnderItStaysAWall(t *testing.T) {
	// The water 1 covers (2,0)..(3,2); (3,1) is also a wall of the map. The
	// block 2 on (1,1) faces the water.
	m := boardMap(t, []string{
		".....",
		"...#.",
		".....",
	},
		`{"id": 1, "type": "shallow_water", "x": 256, "y": 0, "width": 256, "height": 384}`,
		cellObject(2, "push_block", 1, 1),
	)
	closed := []string{
		"..##.",
		".###.",
		"..##.",
	}
	open := []string{
		".....",
		".#.#.",
		".....",
	}
	tests := []struct {
		name      string
		start     BoardStart
		wadeLater bool
		want      []string
		wantPush  bool
	}{
		{"without wading", BoardStart{}, false, closed, false},
		{"wading from the start", BoardStart{Wading: true}, false, open, true},
		{"wading begins later", BoardStart{}, true, open, true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b := NewBoard(m, tc.start)
			if tc.wadeLater {
				b.Wade()
			}
			wading := tc.start.Wading || tc.wadeLater
			if b.Wading() != wading {
				t.Errorf("Wading() = %v; want %v", b.Wading(), wading)
			}
			checkWalls(t, b.Walls(), tc.want...)
			if got := b.Push(Cell{1, 1}, entity.FacingRight); got != tc.wantPush {
				t.Errorf("Push((1,1), right) into the water = %v; want %v", got, tc.wantPush)
			}
		})
	}
}
