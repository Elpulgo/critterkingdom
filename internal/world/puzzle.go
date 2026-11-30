package world

import (
	"fmt"
	"math"
)

// Tiled object types of the puzzle pieces in the objects layer.
const (
	pushBlockType    = "push_block"
	flowerSwitchType = "flower_switch"
	mushroomType     = "mushroom"
	paintingType     = "painting"
	stepTileType     = "step_tile"
	potType          = "pot"
	doorType         = "door"
	brambleType      = "bramble"
	shallowWaterType = "shallow_water"
)

// Properties of the puzzle objects.
const (
	// puzzleProperty is the string property that ties pieces of one puzzle
	// together.
	puzzleProperty = "puzzle"
	// orderProperty is the whole-number property, from 1, that gives a
	// mushroom or step tile its place in its puzzle's order.
	orderProperty = "order"
	// colourProperty is the string property that names a mushroom's colour.
	colourProperty = "colour"
	// holdsProperty is the string property of a pot that names what it
	// hides: "heart" or a catalog item id.
	holdsProperty = "holds"
	// keyProperty is the bool property of a door that opens with a key.
	keyProperty = "key"
)

// mushroomColours are the colours a mushroom may have.
var mushroomColours = map[string]bool{
	"red":    true,
	"blue":   true,
	"yellow": true,
	"green":  true,
	"purple": true,
}

// PieceKind is the kind of a puzzle piece.
type PieceKind int

const (
	// PushBlock is a block the critter pushes one cell at a time.
	PushBlock PieceKind = iota
	// FlowerSwitch is pressed while a block stands on it.
	FlowerSwitch
	// Mushroom is lit by pawing it, in its puzzle's order.
	Mushroom
	// Painting shows the colours of its puzzle's mushrooms in order.
	Painting
	// StepTile is pressed by stepping on it, in its puzzle's order.
	StepTile
	// Pot is lifted by pawing it and may hide something.
	Pot
	// Door closes off cells until its puzzle is solved or a key opens it.
	Door
	// Bramble closes off its cell until it is cut.
	Bramble
	// ShallowWater closes off cells until the critter can wade.
	ShallowWater
)

// pieceTypes holds the Tiled object type of each kind.
var pieceTypes = [...]string{
	PushBlock:    pushBlockType,
	FlowerSwitch: flowerSwitchType,
	Mushroom:     mushroomType,
	Painting:     paintingType,
	StepTile:     stepTileType,
	Pot:          potType,
	Door:         doorType,
	Bramble:      brambleType,
	ShallowWater: shallowWaterType,
}

// pieceKind returns the kind whose Tiled object type is typ, and false when
// typ is not a puzzle object type.
func pieceKind(typ string) (PieceKind, bool) {
	for k, t := range pieceTypes {
		if t == typ {
			return PieceKind(k), true
		}
	}
	return 0, false
}

// String returns the Tiled object type of the kind.
func (k PieceKind) String() string {
	if k >= 0 && int(k) < len(pieceTypes) {
		return pieceTypes[k]
	}
	return fmt.Sprintf("PieceKind(%d)", int(k))
}

// solves reports whether pieces of kind k are what solves a puzzle.
func (k PieceKind) solves() bool {
	return k == FlowerSwitch || k == Mushroom || k == StepTile
}

// solid reports whether a piece of kind k blocks movement while it stands.
func (k PieceKind) solid() bool {
	return k == PushBlock || k == Mushroom || k == Pot || k == Door || k == Bramble || k == ShallowWater
}

// covers reports whether a piece of kind k occupies every cell its rectangle
// covers rather than the one cell under its centre.
func (k PieceKind) covers() bool {
	return k == Door || k == ShallowWater
}

// PuzzlePiece is a puzzle object of the objects layer.
type PuzzlePiece struct {
	// ObjectID is the Tiled object id, unique on the map.
	ObjectID int
	// Kind is what the piece is.
	Kind PieceKind
	// Min and Max are the first and last cell the piece occupies, both
	// inclusive. Every piece but a door and shallow water occupies the one
	// cell under the centre of its rectangle, so Min == Max; a door and
	// shallow water occupy every cell their rectangle covers.
	Min, Max Cell
	// Puzzle ties the piece to the other pieces of its puzzle, from the
	// string property puzzle; "" when absent (a push block or pot that
	// belongs to no puzzle, or a key door).
	Puzzle string
	// Order is the piece's place, from 1, in its puzzle's order; only
	// mushrooms and step tiles have one, 0 otherwise.
	Order int
	// Colour is a mushroom's colour; "" for every other kind.
	Colour string
	// Holds is what a pot hides: "", "heart" or a catalog item id; "" for
	// every other kind.
	Holds string
	// Key reports whether a door opens with a key; false for every other
	// kind.
	Key bool
}

// Puzzles returns every puzzle object of the objects layer, in layer order.
// The slice is a copy; changing it does not change the map.
func (m *Map) Puzzles() []PuzzlePiece {
	return append([]PuzzlePiece(nil), m.puzzles...)
}

// readPiece turns the puzzle object o of kind k into a PuzzlePiece on a map
// of cols x rows cells of tile world pixels. It returns an error naming the
// object id for a piece outside the map, a switch, mushroom, painting or step
// tile without a puzzle, a mushroom or step tile whose order is not a whole
// number of at least 1, a mushroom whose colour is not known, a door or
// shallow water without an area, and a door with both or neither of key and
// puzzle. Rules that need
// the other pieces of the map are checked by checkPuzzles.
func readPiece(o Object, k PieceKind, cols, rows int, tile float64) (PuzzlePiece, error) {
	p := PuzzlePiece{
		ObjectID: o.ID,
		Kind:     k,
		Puzzle:   o.Properties.String(puzzleProperty),
	}
	area := o.Rect()
	if k.covers() {
		if o.W <= 0 || o.H <= 0 {
			return PuzzlePiece{}, fmt.Errorf("%s object %d: %s has size %vx%v; want a rectangle with positive width and height", objectsLayer, o.ID, k, o.W, o.H)
		}
		g := Grid{TileSize: tile}
		c0, r0, c1, r1 := g.cellRange(area)
		p.Min, p.Max = Cell{c0, r0}, Cell{c1, r1}
	} else {
		centre := area.Min.Add(area.Max).Scale(0.5)
		c := Cell{int(math.Floor(centre.X / tile)), int(math.Floor(centre.Y / tile))}
		p.Min, p.Max = c, c
	}
	if p.Min.Col < 0 || p.Min.Row < 0 || p.Max.Col >= cols || p.Max.Row >= rows {
		return PuzzlePiece{}, fmt.Errorf("%s object %d: %s covers cells (%d,%d)..(%d,%d); want it inside the map's %dx%d cells", objectsLayer, o.ID, k, p.Min.Col, p.Min.Row, p.Max.Col, p.Max.Row, cols, rows)
	}

	switch k {
	case FlowerSwitch, Mushroom, Painting, StepTile:
		if p.Puzzle == "" {
			return PuzzlePiece{}, fmt.Errorf("%s object %d: %s has no string property %s", objectsLayer, o.ID, k, puzzleProperty)
		}
	}
	if k == Mushroom || k == StepTile {
		raw := o.Properties[orderProperty]
		v, isNum := raw.(float64)
		if !isNum || v < 1 || v != math.Trunc(v) {
			return PuzzlePiece{}, fmt.Errorf("%s object %d: %s property %s is %v; want a whole number of at least 1", objectsLayer, o.ID, k, orderProperty, raw)
		}
		p.Order = int(v)
	}
	switch k {
	case Mushroom:
		p.Colour = o.Properties.String(colourProperty)
		if !mushroomColours[p.Colour] {
			return PuzzlePiece{}, fmt.Errorf("%s object %d: mushroom property %s is %q; want red, blue, yellow, green or purple", objectsLayer, o.ID, colourProperty, p.Colour)
		}
	case Pot:
		p.Holds = o.Properties.String(holdsProperty)
	case Door:
		p.Key = o.Properties.Bool(keyProperty)
		if p.Key == (p.Puzzle != "") {
			return PuzzlePiece{}, fmt.Errorf("%s object %d: door needs exactly one of bool property %s = true or string property %s", objectsLayer, o.ID, keyProperty, puzzleProperty)
		}
	}
	return p, nil
}

// checkPuzzles checks the rules that tie the pieces of a map together. It
// returns an error naming the object id for an order that repeats or skips a
// number within its puzzle, a mushroom colour used twice in one puzzle, a
// puzzle mixing switches, mushrooms and step tiles, a push block whose puzzle
// has no switches, a painting whose puzzle has no mushrooms, a door whose
// puzzle no switch, mushroom or step tile has, and two solid pieces on one
// cell.
func checkPuzzles(pieces []PuzzlePiece) error {
	// solver is the first solving piece of each puzzle; counts holds how
	// many solving pieces each puzzle has.
	solver := make(map[string]PuzzlePiece)
	counts := make(map[string]int)
	for _, p := range pieces {
		if !p.Kind.solves() {
			continue
		}
		first, seen := solver[p.Puzzle]
		if !seen {
			solver[p.Puzzle] = p
		} else if first.Kind != p.Kind {
			return fmt.Errorf("%s object %d: %s in puzzle %q, which object %d already makes a %s puzzle; one puzzle holds one kind of solving piece", objectsLayer, p.ObjectID, p.Kind, p.Puzzle, first.ObjectID, first.Kind)
		}
		counts[p.Puzzle]++
	}

	orders := make(map[string]map[int]int)
	colours := make(map[string]map[string]int)
	for _, p := range pieces {
		if p.Kind == Mushroom || p.Kind == StepTile {
			n := counts[p.Puzzle]
			if p.Order > n {
				return fmt.Errorf("%s object %d: %s has order %d but puzzle %q has %d pieces; want orders 1..%d without gaps", objectsLayer, p.ObjectID, p.Kind, p.Order, p.Puzzle, n, n)
			}
			if orders[p.Puzzle] == nil {
				orders[p.Puzzle] = make(map[int]int)
			}
			if first, dup := orders[p.Puzzle][p.Order]; dup {
				return fmt.Errorf("%s object %d: order %d in puzzle %q is already used by object %d", objectsLayer, p.ObjectID, p.Order, p.Puzzle, first)
			}
			orders[p.Puzzle][p.Order] = p.ObjectID
		}
		if p.Kind == Mushroom {
			if colours[p.Puzzle] == nil {
				colours[p.Puzzle] = make(map[string]int)
			}
			if first, dup := colours[p.Puzzle][p.Colour]; dup {
				return fmt.Errorf("%s object %d: colour %q in puzzle %q is already used by object %d", objectsLayer, p.ObjectID, p.Colour, p.Puzzle, first)
			}
			colours[p.Puzzle][p.Colour] = p.ObjectID
		}
	}

	for _, p := range pieces {
		s, has := solver[p.Puzzle]
		switch {
		case p.Kind == PushBlock && p.Puzzle != "" && (!has || s.Kind != FlowerSwitch):
			return fmt.Errorf("%s object %d: push_block puzzle %q has no flower_switch", objectsLayer, p.ObjectID, p.Puzzle)
		case p.Kind == Painting && (!has || s.Kind != Mushroom):
			return fmt.Errorf("%s object %d: painting puzzle %q has no mushroom", objectsLayer, p.ObjectID, p.Puzzle)
		case p.Kind == Door && p.Puzzle != "" && !has:
			return fmt.Errorf("%s object %d: door puzzle %q has no flower_switch, mushroom or step_tile", objectsLayer, p.ObjectID, p.Puzzle)
		}
	}

	occupied := make(map[Cell]int)
	for _, p := range pieces {
		if !p.Kind.solid() {
			continue
		}
		for row := p.Min.Row; row <= p.Max.Row; row++ {
			for col := p.Min.Col; col <= p.Max.Col; col++ {
				c := Cell{col, row}
				if first, taken := occupied[c]; taken {
					return fmt.Errorf("%s object %d: %s on cell (%d,%d), where object %d already stands; two solid pieces cannot share a cell", objectsLayer, p.ObjectID, p.Kind, col, row, first)
				}
				occupied[c] = p.ObjectID
			}
		}
	}
	return nil
}
