package world

import (
	"math"

	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// throwSpeed is how fast a thrown pot flies, in world pixels a second.
	throwSpeed = 160
	// throwRange is how far a thrown pot flies before it breaks, in world
	// pixels.
	throwRange = 40
)

// thrownPot is a pot in flight: a point that flies in a straight line, the
// way the critter faced when it threw it, until it has flown throwRange or
// would enter a solid cell or leave the map, and then breaks.
type thrownPot struct {
	// pos is where the pot is now; once broken, where it broke.
	pos geom.Vec
	// dir is the one-pixel step of its way.
	dir geom.Vec
	// flown is how far it has flown.
	flown  float64
	broken bool
}

// throwPot returns a pot thrown from from towards f.
func throwPot(from geom.Vec, f entity.Facing) *thrownPot {
	step := facingStep(f)
	return &thrownPot{pos: from, dir: geom.Vec{X: float64(step.Col), Y: float64(step.Row)}}
}

// fly moves the pot on by dt seconds of flight, stopping it at walls, a grid
// that may be nil, and inside bounds, the map. It breaks once it has flown
// throwRange, at the side of a solid cell it would enter, or at the edge of
// bounds it would cross. A broken pot does not move.
func (p *thrownPot) fly(dt float64, walls *Grid, bounds geom.Rect) {
	if p.broken {
		return
	}
	left := math.Min(throwSpeed*dt, throwRange-p.flown)
	// Steps shorter than half a tile cross at most one cell side each, so
	// no solid cell is jumped over.
	maxStep := math.Inf(1)
	if walls != nil && walls.TileSize > 0 {
		maxStep = walls.TileSize / 2
	}
	for left > 0 {
		step := math.Min(left, maxStep)
		left -= step
		next := p.pos.Add(p.dir.Scale(step))
		if stop, hit := p.blocked(next, walls, bounds); hit {
			p.flown += stop.Sub(p.pos).Len()
			p.pos = stop
			p.broken = true
			return
		}
		p.pos = next
		p.flown += step
	}
	// Rounding may leave the last step a hair short of the range.
	if throwRange-p.flown < 1e-9 {
		p.broken = true
	}
}

// blocked reports whether the pot cannot move on to next: next is outside
// bounds or in a solid cell of walls. stop is then where it breaks, at the
// edge of bounds or at the side of the solid cell it meets.
func (p *thrownPot) blocked(next geom.Vec, walls *Grid, bounds geom.Rect) (stop geom.Vec, hit bool) {
	if !bounds.Contains(next) {
		return bounds.Clamp(next), true
	}
	if walls == nil || walls.TileSize <= 0 {
		return geom.Vec{}, false
	}
	c := walls.cellAt(next)
	if !walls.Solid(c.Col, c.Row) {
		return geom.Vec{}, false
	}
	t := walls.TileSize
	stop = next
	switch {
	case p.dir.X > 0:
		stop.X = float64(c.Col) * t
	case p.dir.X < 0:
		stop.X = float64(c.Col+1) * t
	case p.dir.Y > 0:
		stop.Y = float64(c.Row) * t
	default:
		stop.Y = float64(c.Row+1) * t
	}
	return stop, true
}
