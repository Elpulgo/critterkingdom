package world

import (
	"fmt"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// gateType is the Tiled object type of an area that blocks the way until
	// the game says it is open.
	gateType = "gate"
	// gateNeedsProperty is the string property of a gate saying what opens
	// it: GateNeedsLight or GateNeedsQuest.
	gateNeedsProperty = "needs"
	// gateQuestProperty is the string property of a GateNeedsQuest gate
	// naming the quest whose end opens it.
	gateQuestProperty = "quest"

	// GateNeedsLight is the needs of a gate that opens for a light: a
	// companion that lights the dark, or a lantern.
	GateNeedsLight = "light"
	// GateNeedsQuest is the needs of a gate that opens once its Quest is
	// done.
	GateNeedsQuest = "quest"
)

// Gate is an area of a map that blocks the way while it is closed. Whether it
// is open is the game's answer, given to the scene with WithOpenGates.
type Gate struct {
	// ObjectID is the gate's Tiled object id, unique within the map.
	ObjectID int
	// Rect is the area the gate blocks while closed, in world pixels.
	Rect geom.Rect
	// Needs is what opens the gate: GateNeedsLight or GateNeedsQuest.
	Needs string
	// Quest names the quest whose end opens a GateNeedsQuest gate, from the
	// string property quest; "" when absent.
	Quest string
}

// Gates returns every gate object of the objects layer, in layer order. The
// slice is a copy; changing it does not change the map.
func (m *Map) Gates() []Gate {
	return append([]Gate(nil), m.gates...)
}

// readGate turns the gate object o into a Gate. It returns an error naming
// the object id when o has no area, a needs that is neither GateNeedsLight nor
// GateNeedsQuest, or needs GateNeedsQuest without a string property quest.
func readGate(o Object) (Gate, error) {
	if o.W <= 0 || o.H <= 0 {
		return Gate{}, fmt.Errorf("%s object %d: gate has size %vx%v; want a rectangle with positive width and height", objectsLayer, o.ID, o.W, o.H)
	}
	g := Gate{
		ObjectID: o.ID,
		Rect:     o.Rect(),
		Needs:    o.Properties.String(gateNeedsProperty),
		Quest:    o.Properties.String(gateQuestProperty),
	}
	switch g.Needs {
	case GateNeedsLight:
	case GateNeedsQuest:
		if g.Quest == "" {
			return Gate{}, fmt.Errorf("%s object %d: gate needs %s but has no string property %s", objectsLayer, o.ID, GateNeedsQuest, gateQuestProperty)
		}
	default:
		return Gate{}, fmt.Errorf("%s object %d: gate property %s is %q; want %q or %q", objectsLayer, o.ID, gateNeedsProperty, g.Needs, GateNeedsLight, GateNeedsQuest)
	}
	return g, nil
}

// gateState is a gate of the scene's map on the current walls: whether it
// blocks its cells now.
type gateState struct {
	gate   Gate
	closed bool
}

// resetGates makes the gates of the current map the scene's, every one open
// and blocking nothing, as they stand in walls just built. updateGates closes
// those the game says are closed.
func (s *Scene) resetGates() {
	gates := s.m.Gates()
	s.gates = make([]gateState, len(gates))
	for i, g := range gates {
		s.gates[i].gate = g
	}
}

// updateGates asks the WithOpenGates answer of each gate of the current map and
// opens the closed ones it says are open. It closes, by blocking its cells in
// the scene's walls, each open one it says is closed, unless the critter's
// feet box overlaps one of those cells: that gate waits, open, until the
// critter has left it, so a gate never shuts the critter in a wall. Without
// an answer every gate is closed.
func (s *Scene) updateGates() {
	if s.walls == nil || s.walls.TileSize <= 0 {
		return
	}
	box := s.player.Box()
	for i := range s.gates {
		g := &s.gates[i]
		open := s.gateOpen != nil && s.gateOpen(s.mapName, g.gate)
		switch {
		case open && g.closed:
			g.closed = false
			s.setWallBlocked(g.gate.Rect, false)
		case !open && !g.closed && !rectsOverlap(box, s.blockedArea(g.gate.Rect)):
			g.closed = true
			s.setWallBlocked(g.gate.Rect, true)
		}
	}
}

// blockedArea returns the area of the cells of the scene's walls that r
// overlaps with positive area, which is what blocking r blocks.
func (s *Scene) blockedArea(r geom.Rect) geom.Rect {
	c0, r0, c1, r1 := s.walls.cellRange(r)
	return cellsRect(Cell{Col: c0, Row: r0}, Cell{Col: c1, Row: r1}, s.walls.TileSize)
}

// gateNeedIcon is the size of the need's picture drawn over a closed gate, in
// world pixels.
const gateNeedIcon = 10.0

// drawClosedGate draws the closed gate g: a rock pile over a GateNeedsLight
// gate and a broken bridge over a GateNeedsQuest gate, each filling the
// gate's area, with the picture of what it needs above it, a lantern or a
// plank, so a child who cannot read sees what opens the way.
func drawClosedGate(p *pen, g Gate) {
	r := g.Rect
	w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y
	cx := (r.Min.X + r.Max.X) / 2
	iconY := r.Min.Y - gateNeedIcon - 2
	switch g.Needs {
	case GateNeedsLight:
		drawRockPile(p, r.Min.X, r.Min.Y, w, h)
		drawLanternIcon(p, cx, iconY, gateNeedIcon)
	default:
		drawBrokenBridge(p, r.Min.X, r.Min.Y, w, h)
		drawPlankIcon(p, cx, iconY, gateNeedIcon)
	}
}

// drawRockPile draws a heap of grey boulders filling the w by h rectangle at
// x, y, standing on its bottom edge.
func drawRockPile(p *pen, x, y, w, h float64) {
	p.ellipse(x+w/2, y+h-1, w/2, 2, shadow)
	rx, ry := w/4, h/4
	p.ellipse(x+w*0.25, y+h-ry, rx, ry, stoneGrey)
	p.ellipse(x+w*0.75, y+h-ry, rx, ry, stoneGrey)
	p.ellipse(x+w*0.5, y+h-ry*2.2, rx*1.2, ry*1.2, stoneGrey)
	p.ellipse(x+w*0.45, y+h-ry*2.6, rx*0.6, ry*0.5, stoneLight)
	p.ellipse(x+w*0.2, y+h-ry*1.3, rx*0.4, ry*0.3, stoneLight)
}

// drawBrokenBridge draws the two ends of a plank bridge with a gap between
// them, filling the w by h rectangle at x, y.
func drawBrokenBridge(p *pen, x, y, w, h float64) {
	p.rect(x, y, w, h, fade(waterDeep, 0.6))
	end := h / 3
	for _, top := range []float64{y, y + h - end} {
		p.rect(x, top, w, end, barkBrown)
		for px := x + 3; px < x+w-1; px += 3 {
			p.rect(px-0.25, top, 0.5, end, fade(cocoa, 0.5))
		}
	}
}

// drawLanternIcon draws a lantern size world pixels tall whose top is the
// middle of its handle at cx, top: a dark frame round a warm glow.
func drawLanternIcon(p *pen, cx, top, size float64) {
	p.ellipse(cx, top+size/2, size*0.6, size*0.6, fade(sparkle, 0.35))
	p.rect(cx-size*0.15, top, size*0.3, size*0.12, cocoa)
	p.rect(cx-size*0.3, top+size*0.15, size*0.6, size*0.75, cocoa)
	p.rect(cx-size*0.2, top+size*0.25, size*0.4, size*0.55, flowerHeart)
	p.rect(cx-size*0.35, top+size*0.88, size*0.7, size*0.12, cocoa)
}

// drawPlankIcon draws a wooden plank size world pixels wide whose top edge
// is centred on cx, top.
func drawPlankIcon(p *pen, cx, top, size float64) {
	h := size * 0.35
	p.rect(cx-size/2, top+size/2-h/2, size, h, taupe)
	p.rect(cx-size/2, top+size/2+h/2-0.6, size, 0.6, barkBrown)
	p.circle(cx-size*0.35, top+size/2, 0.5, cocoa)
	p.circle(cx+size*0.35, top+size/2, 0.5, cocoa)
}
