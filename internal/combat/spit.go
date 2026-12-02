package combat

import (
	"time"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// spitProjectile is one projectile of a boss's ranged spit attack: a
// glow-blob, a bubble, or a honey-blob, launched toward the critter and
// travelling in a straight line until it has flown its flight duration.
// Every boss with a ranged spit (the Grub, the Crab, the Queen) shares this
// shape and the hazard math in spitHazards; only the per-boss speed, size,
// count and timing differ.
type spitProjectile struct {
	launch time.Duration // clock time it left the boss
	from   geom.Vec      // centre of the boss's sprite box at launch
	dir    geom.Vec      // unit direction toward the critter at launch
}

// launchSpit returns a projectile launched at clock time launch from the
// boss's sprite box, centred at from, aimed at target.
func launchSpit(launch time.Duration, from, target geom.Vec) spitProjectile {
	return spitProjectile{launch: launch, from: from, dir: target.Sub(from).Normalized()}
}

// spitHazards returns the hurt boxes, in launch order, of the spits still in
// flight at clock time now: each travels at speed world pixels per second
// along its own direction from its own launch point, is a size-square box,
// and vanishes once it has flown for flight.
func spitHazards(spits []spitProjectile, now time.Duration, speed, size float64, flight time.Duration) []geom.Rect {
	h := size / 2
	var boxes []geom.Rect
	for _, s := range spits {
		flown := now - s.launch
		if flown >= flight {
			continue
		}
		c := s.from.Add(s.dir.Scale(speed * flown.Seconds()))
		boxes = append(boxes, geom.Rect{
			Min: geom.Vec{X: c.X - h, Y: c.Y - h},
			Max: geom.Vec{X: c.X + h, Y: c.Y + h},
		})
	}
	return boxes
}
