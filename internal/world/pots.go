package world

import (
	"fmt"
	"math"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// potType is the Tiled object type of a breakable pot. It stands on the tile
// cell under the object's position.
const potType = "pot"

// Pot is a pot object of the objects layer: a breakable pot standing on one
// tile cell.
type Pot struct {
	// ObjectID is the Tiled object id, unique on the map.
	ObjectID int
	// Cell is the tile cell the pot stands on, in world pixels: the cell
	// under the point of a point object, or under the centre of the
	// object's rectangle.
	Cell geom.Rect
}

// centre returns the middle of the pot's cell, where its drops land.
func (p Pot) centre() geom.Vec {
	return p.Cell.Min.Add(p.Cell.Max).Scale(0.5)
}

// Pots returns one pot per pot object of the objects layer, in layer order.
// The slice is a copy; changing it does not change the map.
func (m *Map) Pots() []Pot {
	return append([]Pot(nil), m.pots...)
}

// readPot turns the pot object o into a Pot on the tile cell under its
// position. It returns an error naming the object id when that cell lies
// outside the map.
func (m *Map) readPot(o Object) (Pot, error) {
	area := o.Rect()
	pos := area.Min.Add(area.Max).Scale(0.5)
	col := int(math.Floor(pos.X / m.TileSize))
	row := int(math.Floor(pos.Y / m.TileSize))
	if col < 0 || col >= m.Cols || row < 0 || row >= m.Rows {
		return Pot{}, fmt.Errorf("%s object %d: pot at %v,%v is outside the map", objectsLayer, o.ID, pos.X, pos.Y)
	}
	minCorner := geom.Vec{X: float64(col) * m.TileSize, Y: float64(row) * m.TileSize}
	return Pot{
		ObjectID: o.ID,
		Cell:     geom.Rect{Min: minCorner, Max: minCorner.Add(geom.Vec{X: m.TileSize, Y: m.TileSize})},
	}, nil
}

// potState is a pot of the scene's map on the current visit and whether a
// swing has broken it.
type potState struct {
	pot    Pot
	broken bool
}

// resetPots opens the cells of the current map's whole pots, if any, so a
// map the loader hands out again is not left with blocked cells, and makes
// the pots of m the scene's pots: every one whole, its cell blocked in m's
// collision grid.
func (s *Scene) resetPots(m *Map) {
	for _, p := range s.pots {
		if !p.broken {
			s.m.Collision.SetBlocked(p.pot.Cell, false)
		}
	}
	pots := m.Pots()
	s.pots = make([]potState, len(pots))
	for i, p := range pots {
		s.pots[i] = potState{pot: p}
		m.Collision.SetBlocked(p.Cell, true)
	}
}

// breakPots breaks every whole pot whose cell the swing box touches when
// swinging is true: its cell opens, it is no longer drawn, and the WithPots
// drop table is rolled with the WithDrops generator, laying each drop at the
// pot's centre (see rollDrops).
func (s *Scene) breakPots(swinging bool) {
	if !swinging {
		return
	}
	swing := s.player.SwingBox()
	for i := range s.pots {
		p := &s.pots[i]
		if p.broken || !combat.Overlap(p.pot.Cell, swing) {
			continue
		}
		p.broken = true
		s.m.Collision.SetBlocked(p.pot.Cell, false)
		s.rollDrops(s.potDrops, p.pot.centre())
	}
}

// drawPot draws the whole pot p with the props/pot scenery image.
func (s *Scene) drawPot(p Pot) {
	r := p.Cell
	col := int(r.Min.X / s.m.TileSize)
	row := int(r.Min.Y / s.m.TileSize)
	drawScenery(&s.pen, s.scenery, s.m.Biome, potType, r.Min.X, r.Min.Y, r.Max.X-r.Min.X, r.Max.Y-r.Min.Y, col, row)
}
