package world

import "github.com/Elpulgo/critterkingdom/internal/entity"

// BoardStart is what a Board starts from besides the map's own layout: what
// the playthrough remembers about the map.
type BoardStart struct {
	// Solved lists the puzzle ids already solved. Such a puzzle starts
	// solved, its doors open and the blocks carrying its id on its switches,
	// and it is not reported through TakeSolved.
	Solved []string
}

// Board holds the live state of the puzzle pieces of one map, and its own
// copy of the map's collision grid in which the pieces that stand in the
// way are solid. It knows nothing of the scene, so every rule can be played
// without one.
type Board struct {
	// base is the map's own collision grid; it is never changed.
	base *Grid
	// walls is base plus every block and closed door.
	walls      *Grid
	cols, rows int

	blocks []block
	// switches holds the cells of the flower switches of each puzzle;
	// switchPuzzles lists those puzzles in layer order.
	switches      map[string][]Cell
	switchPuzzles []string
	doors         []door

	solved map[string]bool
	// announce holds puzzle ids solved since the last TakeSolved, in the
	// order they were solved.
	announce []string
}

// block is a push block and the cell it stands on now.
type block struct {
	piece PuzzlePiece
	at    Cell
}

// door is a door and whether it is open.
type door struct {
	piece PuzzlePiece
	open  bool
}

// NewBoard builds the board of map m: blocks on their cells, doors closed,
// every puzzle unsolved except those start lists. A switch puzzle whose
// switches all carry a block in the map's own layout is solved, and reported
// through TakeSolved, from the start.
func NewBoard(m *Map, start BoardStart) *Board {
	b := &Board{
		base:     m.Collision,
		walls:    m.Collision.Clone(),
		cols:     m.Cols,
		rows:     m.Rows,
		switches: make(map[string][]Cell),
		solved:   make(map[string]bool),
	}
	puzzles := make(map[string]bool)
	for _, p := range m.Puzzles() {
		switch p.Kind {
		case PushBlock:
			b.blocks = append(b.blocks, block{piece: p, at: p.Min})
			b.walls.SetSolid(p.Min.Col, p.Min.Row, true)
		case FlowerSwitch:
			if b.switches[p.Puzzle] == nil {
				b.switchPuzzles = append(b.switchPuzzles, p.Puzzle)
			}
			b.switches[p.Puzzle] = append(b.switches[p.Puzzle], p.Min)
		case Door:
			b.doors = append(b.doors, door{piece: p})
			b.setDoorCells(p, true)
		}
		if p.Kind.solves() {
			puzzles[p.Puzzle] = true
		}
	}

	for _, id := range start.Solved {
		if !puzzles[id] || b.solved[id] {
			continue
		}
		b.solved[id] = true
		b.placeBlocksOnSwitches(id)
	}
	b.checkSwitches()
	b.openSolvedDoors()
	return b
}

// placeBlocksOnSwitches moves the blocks carrying puzzle id, in layer order,
// onto the switches of that puzzle that hold no block yet, in layer order.
// Blocks beyond the free switches stay where they are.
func (b *Board) placeBlocksOnSwitches(id string) {
	var free []Cell
	for _, c := range b.switches[id] {
		if b.blockAt(c) < 0 {
			free = append(free, c)
		}
	}
	for i := range b.blocks {
		if len(free) == 0 {
			return
		}
		bl := &b.blocks[i]
		if bl.piece.Puzzle != id || b.onSwitch(bl.at, id) {
			continue
		}
		b.moveBlock(i, free[0])
		free = free[1:]
	}
}

// onSwitch reports whether c is a switch of puzzle id.
func (b *Board) onSwitch(c Cell, id string) bool {
	for _, s := range b.switches[id] {
		if s == c {
			return true
		}
	}
	return false
}

// Walls returns the board's collision grid: the map's own grid with every
// block and every closed door solid. It changes as blocks move and doors
// open; the map's grid is never changed.
func (b *Board) Walls() *Grid {
	return b.walls
}

// BlockCell returns the cell the push block with Tiled object id objectID
// stands on now, and false when the map has no such block.
func (b *Board) BlockCell(objectID int) (Cell, bool) {
	for _, bl := range b.blocks {
		if bl.piece.ObjectID == objectID {
			return bl.at, true
		}
	}
	return Cell{}, false
}

// Push moves the block standing on from one cell the way dir points and
// reports whether it moved. Nothing moves when from holds no block, or the
// cell behind the block is outside the map, solid in the map's own grid, or
// holds another block or a closed door. A block may come to rest on a switch;
// a switch puzzle whose switches all carry a block is then solved and its
// doors open.
func (b *Board) Push(from Cell, dir entity.Facing) bool {
	i := b.blockAt(from)
	if i < 0 {
		return false
	}
	d := facingStep(dir)
	to := Cell{from.Col + d.Col, from.Row + d.Row}
	if to.Col < 0 || to.Row < 0 || to.Col >= b.cols || to.Row >= b.rows || b.walls.Solid(to.Col, to.Row) {
		return false
	}
	b.moveBlock(i, to)
	b.checkSwitches()
	b.openSolvedDoors()
	return true
}

// Solved reports whether the puzzle with id puzzleID is solved. A solved
// puzzle stays solved for the life of the board.
func (b *Board) Solved(puzzleID string) bool {
	return b.solved[puzzleID]
}

// DoorOpen reports whether the door with Tiled object id objectID is open.
// It is false for a closed door and for an id that is no door.
func (b *Board) DoorOpen(objectID int) bool {
	for _, d := range b.doors {
		if d.piece.ObjectID == objectID {
			return d.open
		}
	}
	return false
}

// TakeSolved returns the puzzle ids solved since the last call, in the order
// they were solved, and forgets them, so each id is returned once. Puzzles
// listed in BoardStart.Solved are never returned.
func (b *Board) TakeSolved() []string {
	ids := b.announce
	b.announce = nil
	return ids
}

// blockAt returns the index of the block standing on c, or -1.
func (b *Board) blockAt(c Cell) int {
	for i, bl := range b.blocks {
		if bl.at == c {
			return i
		}
	}
	return -1
}

// moveBlock moves block i to cell to: its old cell goes back to what the
// map's own grid says and to becomes solid.
func (b *Board) moveBlock(i int, to Cell) {
	from := b.blocks[i].at
	b.walls.SetSolid(from.Col, from.Row, b.base.Solid(from.Col, from.Row))
	b.walls.SetSolid(to.Col, to.Row, true)
	b.blocks[i].at = to
}

// checkSwitches solves every unsolved switch puzzle whose switches all carry
// a block, and queues it for TakeSolved.
func (b *Board) checkSwitches() {
	for _, id := range b.switchPuzzles {
		if b.solved[id] {
			continue
		}
		pressed := true
		for _, c := range b.switches[id] {
			if b.blockAt(c) < 0 {
				pressed = false
				break
			}
		}
		if pressed {
			b.solved[id] = true
			b.announce = append(b.announce, id)
		}
	}
}

// openSolvedDoors opens every closed door whose puzzle is solved.
func (b *Board) openSolvedDoors() {
	for i := range b.doors {
		d := &b.doors[i]
		if d.open || d.piece.Puzzle == "" || !b.solved[d.piece.Puzzle] {
			continue
		}
		d.open = true
		b.setDoorCells(d.piece, false)
	}
}

// setDoorCells makes every cell of door p solid when closed is true, and
// otherwise gives each back what the map's own grid says.
func (b *Board) setDoorCells(p PuzzlePiece, closed bool) {
	for row := p.Min.Row; row <= p.Max.Row; row++ {
		for col := p.Min.Col; col <= p.Max.Col; col++ {
			b.walls.SetSolid(col, row, closed || b.base.Solid(col, row))
		}
	}
}

// facingStep returns the one-cell step towards f.
func facingStep(f entity.Facing) Cell {
	switch f {
	case entity.FacingUp:
		return Cell{0, -1}
	case entity.FacingLeft:
		return Cell{-1, 0}
	case entity.FacingRight:
		return Cell{1, 0}
	default:
		return Cell{0, 1}
	}
}
