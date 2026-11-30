package combat

import "time"

// RegrowEvery is how much out-of-fight game time it takes to regrow one petal.
const RegrowEvery = 20 * time.Second

// Regrowth slowly restores a critter's petals while it is out of a fight.
// Out-of-fight time is accumulated and one petal is healed each time
// RegrowEvery of it has built up. During a fight or a nap the accumulated time
// is held, not reset. Time spent at the maximum is not banked: the first petal
// after a loss from full takes a full RegrowEvery.
type Regrowth struct {
	health *Health
	banked time.Duration
}

// NewRegrowth returns a Regrowth that heals h.
func NewRegrowth(h *Health) *Regrowth {
	return &Regrowth{health: h}
}

// Update advances the regrowth by dt of game time. It heals nothing and keeps
// the accumulated time when fighting is true, while the critter is napping, or
// when dt is not positive.
func (r *Regrowth) Update(dt time.Duration, fighting bool) {
	h := r.health
	if fighting || dt <= 0 || h.Napping() {
		return
	}
	if h.Petals() >= h.Max() {
		r.banked = 0
		return
	}
	r.banked += dt
	for r.banked >= RegrowEvery && h.Petals() < h.Max() {
		h.Heal(1)
		r.banked -= RegrowEvery
	}
	if h.Petals() >= h.Max() {
		r.banked = 0
	}
}
