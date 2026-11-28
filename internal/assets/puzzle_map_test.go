package assets_test

import (
	"reflect"
	"sort"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

func TestPuzzleTestMap_StartsAScene(t *testing.T) {
	if _, err := world.NewScene(nil, assets.LoadMap, "puzzle_test"); err != nil {
		t.Fatalf("NewScene(puzzle_test): %v", err)
	}
}

// What the critter does in a room of puzzle_test, played against the real
// map's board.
type puzzleAct int

const (
	// actPush paws (or walks into) the block in front, moving it one cell.
	actPush puzzleAct = iota
	// actLight paws the mushroom in front.
	actLight
	// actStep walks onto the step tile under at.
	actStep
	// actLift paws the pot in front, lifting it.
	actLift
	// actThrow throws the carried pot the way the critter faces.
	actThrow
	// actTake walks onto what a lifted pot left on at.
	actTake
	// actUnlock paws the key door in front, handing over a key.
	actUnlock
)

// puzzleMove is one step of a room's written solution.
type puzzleMove struct {
	act puzzleAct
	// at is the cell the critter stands on to do it; for actStep and actTake
	// it is the cell walked onto.
	at world.Cell
	// face is the way the critter faces: towards the block, mushroom, pot or
	// door, or the way it throws.
	face entity.Facing
	// id is the object id of the mushroom, pot or door.
	id int
}

// puzzleRoom is a room of puzzle_test and its written solution.
type puzzleRoom struct {
	name  string
	moves []puzzleMove
	// puzzle is the puzzle the moves solve; "" for a room without one.
	puzzle string
	// door is the object id of the door the moves open; 0 for none.
	door int
	// behind is a cell past the door that can be walked to once it is open.
	behind world.Cell
	// finds is what the room's pots give up, sorted.
	finds []string
}

// minThrowCells is how many open cells a thrown pot needs in front of the
// critter to fly its whole 40 world px: the critter's feet can be anywhere in
// its 16 px cell, so two open cells may give it as little as 32 px.
const minThrowCells = 3

func TestPuzzleTestMap_EveryRoomIsSolvedByItsWrittenSolutionFromCellsTheCritterCanWalkTo(t *testing.T) {
	m, err := assets.LoadMap("puzzle_test")
	if err != nil {
		t.Fatalf("LoadMap(puzzle_test): %v", err)
	}
	spawn, ok := m.DefaultSpawn()
	if !ok {
		t.Fatal("puzzle_test has no player_spawn")
	}

	up, left, right := entity.FacingUp, entity.FacingLeft, entity.FacingRight
	c := func(col, row int) world.Cell { return world.Cell{Col: col, Row: row} }
	rooms := []puzzleRoom{
		{
			name: "push the block onto the flower switch",
			moves: []puzzleMove{
				{act: actPush, at: c(2, 6), face: right},
				{act: actPush, at: c(3, 6), face: right},
				{act: actPush, at: c(5, 7), face: up},
			},
			puzzle: "block_room", door: 4, behind: c(3, 2),
		},
		{
			name: "light the mushrooms in the painting's order",
			moves: []puzzleMove{
				{act: actLight, at: c(11, 6), face: up, id: 7}, // red
				{act: actLight, at: c(13, 6), face: up, id: 8}, // blue
				{act: actLight, at: c(9, 6), face: up, id: 6},  // yellow
			},
			puzzle: "mushroom_room", door: 9, behind: c(10, 2),
		},
		{
			name: "step on the tiles in order",
			moves: []puzzleMove{
				{act: actStep, at: c(16, 7)},
				{act: actStep, at: c(19, 7)},
				{act: actStep, at: c(19, 5)},
				{act: actStep, at: c(16, 5)},
			},
			puzzle: "tile_room", door: 14, behind: c(17, 2),
		},
		{
			name: "lift and throw the pots and take what they hid",
			moves: []puzzleMove{
				{act: actLift, at: c(24, 6), face: right, id: 16},
				{act: actThrow, at: c(24, 6), face: right},
				{act: actTake, at: c(25, 6)},
				{act: actLift, at: c(26, 8), face: right, id: 17},
				{act: actThrow, at: c(26, 8), face: left},
				{act: actTake, at: c(27, 8)},
			},
			finds: []string{"heart", "key"},
		},
		{
			name: "unlock the key door with the key from the pot",
			moves: []puzzleMove{
				{act: actUnlock, at: c(31, 10), face: up, id: 18},
			},
			door: 18, behind: c(31, 6),
		},
	}

	pieces := make(map[int]world.PuzzlePiece)
	var tiles []world.Cell
	for _, p := range m.Puzzles() {
		pieces[p.ObjectID] = p
		if p.Kind == world.StepTile {
			tiles = append(tiles, p.Min)
		}
	}
	// The critter plays the rooms one after another on one board, as it would
	// in the game: the key it takes in the pot room opens the key door.
	b := world.NewBoard(m, world.BoardStart{})
	pos := c(int(spawn.X/m.TileSize), int(spawn.Y/m.TileSize))
	keys := 0
	carrying := false
	lying := make(map[world.Cell]string)

	for _, room := range rooms {
		t.Run(room.name, func(t *testing.T) {
			var found []string
			for i, mv := range room.moves {
				if !canWalk(b.Walls(), tiles, pos, mv.at) {
					t.Fatalf("move %d: cannot walk from %v to %v over open ground without stepping on another step tile", i, pos, mv.at)
				}
				pos = mv.at
				front := cellAhead(mv.at, mv.face, 1)
				paws := mv.act == actPush || mv.act == actLight || mv.act == actLift || mv.act == actUnlock
				if paws && carrying {
					t.Fatalf("move %d: the paw would throw the carried pot instead", i)
				}
				switch mv.act {
				case actPush:
					if !b.Push(front, mv.face) {
						t.Fatalf("move %d: the block on %v does not move %v", i, front, mv.face)
					}
				case actLight:
					if p := pieces[mv.id]; p.Kind != world.Mushroom || p.Min != front {
						t.Fatalf("move %d: object %d is not a mushroom on %v", i, mv.id, front)
					}
					b.Light(mv.id)
				case actStep:
					if !b.Step(mv.at) {
						t.Fatalf("move %d: no step tile on %v", i, mv.at)
					}
				case actLift:
					if p := pieces[mv.id]; p.Kind != world.Pot || p.Min != front {
						t.Fatalf("move %d: object %d is not a pot on %v", i, mv.id, front)
					}
					holds, ok := b.Lift(mv.id)
					if !ok {
						t.Fatalf("move %d: pot %d cannot be lifted", i, mv.id)
					}
					if holds != "" {
						lying[front] = holds
					}
					carrying = true
				case actThrow:
					if !carrying {
						t.Fatalf("move %d: no pot carried to throw", i)
					}
					for n := 1; n <= minThrowCells; n++ {
						if at := cellAhead(mv.at, mv.face, n); b.Walls().Solid(at.Col, at.Row) {
							t.Fatalf("move %d: thrown %v from %v the pot meets solid %v before flying 40 px", i, mv.face, mv.at, at)
						}
					}
					carrying = false
				case actTake:
					what, ok := lying[mv.at]
					if !ok {
						t.Fatalf("move %d: nothing lies on %v", i, mv.at)
					}
					delete(lying, mv.at)
					found = append(found, what)
					if what == "key" {
						keys++
					}
				case actUnlock:
					p := pieces[mv.id]
					if p.Kind != world.Door || front.Col < p.Min.Col || front.Col > p.Max.Col || front.Row < p.Min.Row || front.Row > p.Max.Row {
						t.Fatalf("move %d: object %d is not a door covering %v", i, mv.id, front)
					}
					if keys == 0 {
						t.Fatalf("move %d: no key to unlock door %d", i, mv.id)
					}
					if !b.Unlock(mv.id) {
						t.Fatalf("move %d: door %d is not a key door", i, mv.id)
					}
					keys--
				}
			}

			if room.puzzle != "" && !b.Solved(room.puzzle) {
				t.Errorf("puzzle %q is not solved", room.puzzle)
			}
			if room.door != 0 {
				if !b.DoorOpen(room.door) {
					t.Errorf("door %d is not open", room.door)
				} else if !canWalk(b.Walls(), tiles, pos, room.behind) {
					t.Errorf("door %d is open but %v behind it cannot be walked to from %v", room.door, room.behind, pos)
				}
			}
			sort.Strings(found)
			if !reflect.DeepEqual(found, room.finds) {
				t.Errorf("found %v under the pots; want %v", found, room.finds)
			}
		})
	}
}

// canWalk reports whether the critter can walk from cell from to cell to over
// the open cells of walls, stepping up, down, left and right, without
// stepping on a cell of tiles other than to: in the game every step tile it
// crossed would count as pressed.
func canWalk(walls *world.Grid, tiles []world.Cell, from, to world.Cell) bool {
	avoid := make(map[world.Cell]bool, len(tiles))
	for _, c := range tiles {
		if c != to && c != from {
			avoid[c] = true
		}
	}
	open := func(c world.Cell) bool {
		return c.Col >= 0 && c.Col < walls.Cols && c.Row >= 0 && c.Row < walls.Rows &&
			!walls.Solid(c.Col, c.Row) && !avoid[c]
	}
	if !open(from) || !open(to) {
		return false
	}
	reached := map[world.Cell]bool{from: true}
	queue := []world.Cell{from}
	for len(queue) > 0 {
		cell := queue[0]
		queue = queue[1:]
		if cell == to {
			return true
		}
		for _, f := range []entity.Facing{entity.FacingUp, entity.FacingDown, entity.FacingLeft, entity.FacingRight} {
			next := cellAhead(cell, f, 1)
			if !reached[next] && open(next) {
				reached[next] = true
				queue = append(queue, next)
			}
		}
	}
	return false
}

// cellAhead returns the cell n cells from c the way f points.
func cellAhead(c world.Cell, f entity.Facing, n int) world.Cell {
	switch f {
	case entity.FacingUp:
		c.Row -= n
	case entity.FacingDown:
		c.Row += n
	case entity.FacingLeft:
		c.Col -= n
	default:
		c.Col += n
	}
	return c
}
