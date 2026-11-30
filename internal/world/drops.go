package world

import (
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// heartDrop is the id of the drop that restores one petal when the
	// critter walks over it. It is no inventory item and is never handed to
	// the WithDrops picked sink.
	heartDrop = "heart"
	// heartPickupSound plays when the critter picks up a heart, and
	// pickupSound when it picks up any other drop.
	heartPickupSound = "heart_pickup"
	pickupSound      = "pickup"
)

// groundDrop is one thing a defeated enemy left behind on the current map:
// its item id and where it lies, in world pixels.
type groundDrop struct {
	itemID string
	pos    geom.Vec
}

// rollDrops rolls the drop table drops with the WithDrops generator and lays
// each dropped item at pos. Without WithDrops it does nothing.
func (s *Scene) rollDrops(drops []combat.Drop, pos geom.Vec) {
	if s.dropRNG == nil {
		return
	}
	for _, id := range combat.RollDrops(drops, s.dropRNG) {
		s.drops = append(s.drops, groundDrop{itemID: id, pos: pos})
	}
}

// pickUpDrops picks up every ground drop the critter's feet are within
// entity.PickupReach of, in the order they were dropped. A heart heals one
// petal, never past the maximum, and plays heartPickupSound; it is used up
// even at full petals. Any other drop is handed to the WithDrops picked sink
// and plays pickupSound. A napping critter picks up nothing.
func (s *Scene) pickUpDrops() {
	if len(s.drops) == 0 || s.health.Napping() {
		return
	}
	kept := s.drops[:0]
	for _, d := range s.drops {
		if d.pos.Sub(s.player.Pos).Len() > entity.PickupReach {
			kept = append(kept, d)
			continue
		}
		if d.itemID == heartDrop {
			s.health.Heal(1)
			s.playSound(heartPickupSound)
			s.fx.add(burstHearts, d.pos)
			continue
		}
		if s.dropPicked != nil {
			s.dropPicked(d.itemID)
		}
		s.playSound(pickupSound)
		s.fx.add(burstSparkle, d.pos)
	}
	clear(s.drops[len(kept):])
	s.drops = kept
}
