package combat

import (
	"time"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The companion's assist in fights (docs/PLAN.md §2.7). These are tuning
// values for the playtests: if the companion turns out too strong, raise
// NipInterval rather than reaching for fractional hit points.
const (
	// NipDamage is how many hit points one nip takes from an enemy.
	NipDamage = 1
	// NipInterval is how long an enemy must stay near the companion before
	// the first nip, and the time between nips while one stays near.
	NipInterval = 3 * time.Second
	// NipRadius is how near, in world pixels, an enemy's hurt-box centre must
	// be to the companion's feet to be nipped. The boundary counts as near.
	NipRadius = 40.0
	// CheerRadius is how near, in world pixels, a defeated open-field enemy
	// must have been to the critter's feet for the companion to cheer.
	CheerRadius = 2 * NipRadius
)

// Nipper decides when the companion nips and whom: once an enemy is within
// NipRadius, the nearest enemy in range is nipped every NipInterval of game
// time. A step with no enemy in range, or Reset, starts the wait over.
type Nipper struct {
	clock   Clock
	waiting bool          // an enemy has been in range since start
	start   time.Duration // clock time the current wait began
}

// NewNipper returns a Nipper reading game time from clock.
func NewNipper(clock Clock) *Nipper {
	return &Nipper{clock: clock}
}

// Step looks at the companion's position pos and the hurt-box centres of the
// candidate enemies, and reports the index in enemies of the one to nip now,
// with ok true; ok is false when no nip is due. Of several enemies in range
// the nearest is nipped, and on a tie the first in the slice. Nips keep to a
// fixed schedule from when an enemy first came near, so the gaps stay exactly
// NipInterval however the steps fall; after a long gap between steps the
// schedule restarts from the nip rather than nipping several times in a row.
func (n *Nipper) Step(pos geom.Vec, enemies []geom.Vec) (int, bool) {
	target, best := -1, 0.0
	for i, e := range enemies {
		d := e.Sub(pos).Len()
		if d > NipRadius {
			continue
		}
		if target < 0 || d < best {
			target, best = i, d
		}
	}
	if target < 0 {
		n.waiting = false
		return -1, false
	}

	now := n.clock()
	if !n.waiting {
		n.waiting, n.start = true, now
	}
	if now-n.start < NipInterval {
		return -1, false
	}
	n.start += NipInterval
	if now-n.start >= NipInterval {
		n.start = now
	}
	return target, true
}

// Reset starts the wait over, as on entering a map, waking from a nap or
// gaining a companion.
func (n *Nipper) Reset() {
	n.waiting = false
}
