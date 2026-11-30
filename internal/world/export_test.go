package world

import "github.com/Elpulgo/critterkingdom/internal/geom"

// DrawOrderLen orders the actors in view for drawing, as DrawWorld does, and
// returns how many there are. It lets the world_test package, which can load
// the shipped maps and art through internal/assets, measure the draw order,
// which no headless exported method reaches.
func (s *Scene) DrawOrderLen(view geom.Rect) int {
	return len(s.drawOrder(view))
}
