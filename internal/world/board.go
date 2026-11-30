package world

import (
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/puzzle"
)

// BoardStart is what a Board starts from besides the map's own layout: what
// the playthrough remembers about the map.
type BoardStart struct {
	// Solved lists the puzzle ids already solved. Such a puzzle starts
	// solved, its doors open, the blocks carrying its id on its switches,
	// its mushrooms lit and its step tiles pressed, and it is not reported
	// through TakeSolved.
	Solved []string
	// OpenDoors lists the Tiled object ids of doors already opened, such as
	// key doors unlocked earlier. Such a door starts open.
	OpenDoors []int
	// CutBrambles lists the Tiled object ids of brambles already cut. Such a
	// bramble starts cut.
	CutBrambles []int
	// Wading reports whether the critter can wade from the start, so every
	// shallow-water cell starts as the map's own grid has it.
	Wading bool
}

// Board holds the live state of the puzzle pieces of one map, and its own
// copy of the map's collision grid in which the pieces that stand in the
// way are solid. It knows nothing of the scene, so every rule can be played
// without one.
type Board struct {
	// base is the map's own collision grid; it is never changed.
	base *Grid
	// walls is base plus every block, mushroom, standing pot, closed door,
	// standing bramble and, until wading, shallow-water cell.
	walls      *Grid
	cols, rows int

	blocks []block
	// switches holds the cells of the flower switches of each puzzle;
	// switchPuzzles lists those puzzles in layer order.
	switches      map[string][]Cell
	switchPuzzles []string
	doors         []door
	pots          []pot
	brambles      []bramble
	// water lists the shallow-water pieces; wading reports whether they are
	// open.
	water  []PuzzlePiece
	wading bool
	// ordered lists the mushrooms and step tiles in layer order, each with
	// the solve order of its puzzle.
	ordered []orderedPiece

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

// orderedPiece is a mushroom or step tile and the sequence it presses.
type orderedPiece struct {
	piece PuzzlePiece
	seq   *puzzle.Sequence
}

// pot is a pot and whether it has been lifted.
type pot struct {
	piece  PuzzlePiece
	lifted bool
}

// bramble is a bramble and whether it has been cut.
type bramble struct {
	piece PuzzlePiece
	cut   bool
}

// door is a door and whether it is open.
type door struct {
	piece PuzzlePiece
	open  bool
}

// NewBoard builds the board of map m: blocks on their cells, pots standing,
// doors closed and brambles standing except those start lists, shallow water
// closed unless start says the critter wades, every puzzle unsolved except
// those start lists. A switch puzzle whose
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
	counts := make(map[string]int)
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
		case Mushroom, StepTile:
			b.ordered = append(b.ordered, orderedPiece{piece: p})
			counts[p.Puzzle]++
			if p.Kind == Mushroom {
				b.walls.SetSolid(p.Min.Col, p.Min.Row, true)
			}
		case Pot:
			b.pots = append(b.pots, pot{piece: p})
			b.walls.SetSolid(p.Min.Col, p.Min.Row, true)
		case Door:
			b.doors = append(b.doors, door{piece: p})
			b.setAreaCells(p, true)
		case Bramble:
			b.brambles = append(b.brambles, bramble{piece: p})
			b.walls.SetSolid(p.Min.Col, p.Min.Row, true)
		case ShallowWater:
			b.water = append(b.water, p)
			b.setAreaCells(p, true)
		}
		if p.Kind.solves() {
			puzzles[p.Puzzle] = true
		}
	}

	// The loader has checked that the orders of a puzzle run 1..n.
	sequences := make(map[string]*puzzle.Sequence)
	for i := range b.ordered {
		op := &b.ordered[i]
		s := sequences[op.piece.Puzzle]
		if s == nil {
			s = puzzle.NewSequence(counts[op.piece.Puzzle])
			sequences[op.piece.Puzzle] = s
		}
		op.seq = s
	}

	for _, id := range start.Solved {
		if !puzzles[id] || b.solved[id] {
			continue
		}
		b.solved[id] = true
		b.placeBlocksOnSwitches(id)
		if s := sequences[id]; s != nil {
			for i := 0; i < counts[id]; i++ {
				s.Press(i)
			}
		}
	}
	for _, id := range start.OpenDoors {
		if i := b.doorIndex(id); i >= 0 {
			b.openDoor(i)
		}
	}
	for _, id := range start.CutBrambles {
		b.Cut(id)
	}
	if start.Wading {
		b.Wade()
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
// block, every mushroom, every standing pot, every closed door, every
// standing bramble and, until the critter wades, every shallow-water cell
// solid; switches and step tiles are not solid. It changes as blocks move,
// doors open, brambles are cut and wading begins; the map's grid is never
// changed.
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
// holds another block, a mushroom, a standing pot, a closed door, a standing
// bramble or shallow water the critter cannot wade yet. A block
// may come to rest on a switch, a step tile or the cell of a lifted pot; a switch puzzle whose switches all carry a
// block is then solved and its doors open.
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

// Light lights the mushroom with Tiled object id objectID and reports
// whether there is such a mushroom. Lit in its puzzle's order it stays lit,
// and the last one solves the puzzle and opens its doors; out of order it
// puts out every mushroom of the puzzle, except that it stays lit itself
// when it is the first of the order. Once the puzzle is solved lighting
// changes nothing.
func (b *Board) Light(objectID int) bool {
	for _, op := range b.ordered {
		if op.piece.Kind == Mushroom && op.piece.ObjectID == objectID {
			b.press(op)
			return true
		}
	}
	return false
}

// Step presses every step tile on cell c, in layer order, and reports
// whether c holds one. A tile pressed in its puzzle's order stays pressed,
// and the last one solves the puzzle and opens its doors; out of order it
// releases every tile of the puzzle, except that it stays pressed itself
// when it is the first of the order. Once the puzzle is solved stepping
// changes nothing; a cell without a tile changes nothing either.
func (b *Board) Step(c Cell) bool {
	found := false
	for _, op := range b.ordered {
		if op.piece.Kind == StepTile && op.piece.Min == c {
			b.press(op)
			found = true
		}
	}
	return found
}

// Lit reports whether the mushroom with Tiled object id objectID is lit. It
// is false for an id that is no mushroom.
func (b *Board) Lit(objectID int) bool {
	return b.isOn(Mushroom, objectID)
}

// Pressed reports whether the step tile with Tiled object id objectID is
// pressed. It is false for an id that is no step tile.
func (b *Board) Pressed(objectID int) bool {
	return b.isOn(StepTile, objectID)
}

// isOn reports whether the ordered piece of kind k with id objectID is lit
// or pressed: its place in the order is within its puzzle's progress.
func (b *Board) isOn(k PieceKind, objectID int) bool {
	for _, op := range b.ordered {
		if op.piece.Kind == k && op.piece.ObjectID == objectID {
			return op.piece.Order <= op.seq.Progress()
		}
	}
	return false
}

// press presses ordered piece op in its puzzle's sequence; the press that
// solves it marks the puzzle solved, queues it for TakeSolved and opens its
// doors.
func (b *Board) press(op orderedPiece) {
	id := op.piece.Puzzle
	if b.solved[id] {
		return
	}
	if op.seq.Press(op.piece.Order-1) == puzzle.Solved {
		b.solved[id] = true
		b.announce = append(b.announce, id)
		b.openSolvedDoors()
	}
}

// Solved reports whether the puzzle with id puzzleID is solved. A solved
// puzzle stays solved for the life of the board.
func (b *Board) Solved(puzzleID string) bool {
	return b.solved[puzzleID]
}

// DoorOpen reports whether the door with Tiled object id objectID is open.
// It is false for a closed door and for an id that is no door.
func (b *Board) DoorOpen(objectID int) bool {
	i := b.doorIndex(objectID)
	return i >= 0 && b.doors[i].open
}

// Lift lifts the standing pot with Tiled object id objectID: its cell goes
// back to what the map's own grid says, and what the pot hid is returned
// ("", "heart" or a catalog item id) with ok true. A pot already lifted, or an
// id that is no pot, returns "" and false and changes nothing.
func (b *Board) Lift(objectID int) (holds string, ok bool) {
	for i := range b.pots {
		p := &b.pots[i]
		if p.piece.ObjectID != objectID {
			continue
		}
		if p.lifted {
			return "", false
		}
		p.lifted = true
		c := p.piece.Min
		b.walls.SetSolid(c.Col, c.Row, b.base.Solid(c.Col, c.Row))
		return p.piece.Holds, true
	}
	return "", false
}

// PotStanding reports whether the pot with Tiled object id objectID still
// stands. It is false for a lifted pot and for an id that is no pot.
func (b *Board) PotStanding(objectID int) bool {
	for _, p := range b.pots {
		if p.piece.ObjectID == objectID {
			return !p.lifted
		}
	}
	return false
}

// Unlock opens the key door with Tiled object id objectID and reports
// whether it is a key door; an already open one stays open. A puzzle door,
// or an id that is no door, returns false and stays as it is: only its
// puzzle opens a puzzle door. Unlock does not check for a key; whoever calls
// it has handed one over.
func (b *Board) Unlock(objectID int) bool {
	i := b.doorIndex(objectID)
	if i < 0 || !b.doors[i].piece.Key {
		return false
	}
	b.openDoor(i)
	return true
}

// Cut cuts the standing bramble with Tiled object id objectID and reports
// true: its cell goes back to what the map's own grid says and stays so for
// the life of the board. A bramble already cut, or an id that is no
// bramble, returns false and changes nothing. Cut does not check for the
// Snippers; whoever calls it has.
func (b *Board) Cut(objectID int) bool {
	for i := range b.brambles {
		br := &b.brambles[i]
		if br.piece.ObjectID != objectID {
			continue
		}
		if br.cut {
			return false
		}
		br.cut = true
		c := br.piece.Min
		b.walls.SetSolid(c.Col, c.Row, b.base.Solid(c.Col, c.Row))
		return true
	}
	return false
}

// BrambleStanding reports whether the bramble with Tiled object id objectID
// still stands. It is false for a cut bramble and for an id that is no
// bramble.
func (b *Board) BrambleStanding(objectID int) bool {
	for _, br := range b.brambles {
		if br.piece.ObjectID == objectID {
			return !br.cut
		}
	}
	return false
}

// Wade lets the critter wade: every shallow-water cell goes back to what the
// map's own grid says, so a cell that is also solid there stays solid. Once
// wading the board stays so for its life; a second call changes nothing.
// Wade does not check for the Splash Boots; whoever calls it has.
func (b *Board) Wade() {
	if b.wading {
		return
	}
	b.wading = true
	for _, p := range b.water {
		b.setAreaCells(p, false)
	}
}

// Wading reports whether the critter can wade, so shallow water is open.
func (b *Board) Wading() bool {
	return b.wading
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
	for i, d := range b.doors {
		if d.piece.Puzzle != "" && b.solved[d.piece.Puzzle] {
			b.openDoor(i)
		}
	}
}

// doorIndex returns the index of the door with Tiled object id objectID, or
// -1.
func (b *Board) doorIndex(objectID int) int {
	for i, d := range b.doors {
		if d.piece.ObjectID == objectID {
			return i
		}
	}
	return -1
}

// openDoor opens door i; its cells go back to what the map's own grid says.
// An open door is left as it is.
func (b *Board) openDoor(i int) {
	d := &b.doors[i]
	if d.open {
		return
	}
	d.open = true
	b.setAreaCells(d.piece, false)
}

// setAreaCells makes every cell of door or shallow water p solid when closed
// is true, and otherwise gives each back what the map's own grid says.
func (b *Board) setAreaCells(p PuzzlePiece, closed bool) {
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
