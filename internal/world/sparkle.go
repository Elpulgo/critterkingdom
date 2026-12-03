package world

import (
	"math"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// sparkleSpeed is how fast a sparkle flies, in world pixels a second:
	// slower than a thrown pot.
	sparkleSpeed = 90
	// sparkleRange is how far a sparkle flies before it fades, in world
	// pixels.
	sparkleRange = 96
	// sparkleSize is the side of the square hit box centred on a sparkle, in
	// world pixels.
	sparkleSize = 10
)

// sparkleShot is a sparkle in flight, shot by a swing of a weapon that shoots
// (see WithSparkle): a point that flies in a straight line from the swing's
// origin along the swing's direction until it has flown sparkleRange, would
// enter a solid cell or leave the map, or touches a target, and then is
// gone.
type sparkleShot struct {
	// pos is where the sparkle is now; once done, where it ended.
	pos geom.Vec
	// dir is the unit vector of its way.
	dir geom.Vec
	// flown is how far it has flown.
	flown float64
	done  bool
}

// box returns the sparkle's hit box: a sparkleSize square centred on it.
func (sp *sparkleShot) box() geom.Rect {
	h := geom.Vec{X: sparkleSize / 2, Y: sparkleSize / 2}
	return geom.Rect{Min: sp.pos.Sub(h), Max: sp.pos.Add(h)}
}

// fly moves the sparkle on by dt seconds of flight, stopping it at walls, a
// grid that may be nil, and inside bounds, the map. After every step it asks
// touch with its hit box whether it touched a target; touch lands the hit,
// if any, and the sparkle is done. It is done as well once it has flown
// sparkleRange, or where it stands when its next step would take its centre
// into a solid cell or out of bounds. A done sparkle does not move.
func (sp *sparkleShot) fly(dt float64, walls *Grid, bounds geom.Rect, touch func(geom.Rect) bool) {
	if sp.done {
		return
	}
	if touch(sp.box()) {
		sp.done = true
		return
	}
	left := math.Min(sparkleSpeed*dt, sparkleRange-sp.flown)
	// Steps of at most half the hit box never pass over a hurt-box, and
	// steps shorter than half a tile never jump over a solid cell.
	maxStep := sparkleSize / 2.0
	if walls != nil && walls.TileSize > 0 {
		maxStep = math.Min(maxStep, walls.TileSize/2)
	}
	for left > 0 {
		step := math.Min(left, maxStep)
		left -= step
		next := sp.pos.Add(sp.dir.Scale(step))
		if !bounds.Contains(next) || solidAt(walls, next) {
			sp.done = true
			return
		}
		sp.pos = next
		sp.flown += step
		if touch(sp.box()) {
			sp.done = true
			return
		}
	}
	// Rounding may leave the last step a hair short of the range.
	if sparkleRange-sp.flown < 1e-9 {
		sp.done = true
	}
}

// solidAt reports whether p lies in a solid cell of walls, which may be nil.
func solidAt(walls *Grid, p geom.Vec) bool {
	if walls == nil || walls.TileSize <= 0 {
		return false
	}
	c := walls.cellAt(p)
	return walls.Solid(c.Col, c.Row)
}

// launchSparkle shoots a sparkle from the swing's origin along the swing's
// direction.
func (s *Scene) launchSparkle() {
	s.sparkles = append(s.sparkles, sparkleShot{pos: s.player.SwingOrigin(), dir: s.player.SwingDir()})
}

// shootsSparkle reports whether a swing started now shoots a sparkle: the
// WithSparkle answer, asked now so a weapon granted mid-visit applies at
// once, and false without the option.
func (s *Scene) shootsSparkle() bool {
	return s.shootSparkle != nil && s.shootSparkle()
}

// flySparkles moves every sparkle on by dt seconds (see sparkle.fly) and
// drops those that are done. A sparkle touching the hurt-box of an
// undefeated enemy hits it for the swing's damage (see currentSwingDamage
// and hitEnemy) and is gone, also when the enemy cannot be hit right now;
// defeated enemies it flies past. Touching no enemy, a sparkle touching the
// hurt-box of a fighting boss, one neither hungry nor a friend, hits it as a
// swing box does (a boss loses one star per landed hit, only while
// vulnerable, see bossActor.Hit) and is gone, also when the hit does not
// land; hungry bosses and friends it flies past. A sparkle gone without
// landing a hit leaves a pop where it ended. It reports whether a sparkle
// hit an enemy and whether one defeated it, for updateEnemies' sounds and
// hitstop; a boss hit, as a swing's, plays none.
func (s *Scene) flySparkles(dt float64) (hit, defeated bool) {
	kept := s.sparkles[:0]
	for _, sp := range s.sparkles {
		landed := false
		sp.fly(dt, s.walls, s.bounds, func(box geom.Rect) bool {
			for _, e := range s.enemies {
				if e.Defeated() || !combat.Overlap(e.HurtBox(), box) {
					continue
				}
				h, d := s.hitEnemy(e, s.currentSwingDamage())
				landed = h
				hit = hit || h
				defeated = defeated || d
				return true
			}
			for _, b := range s.bosses {
				if b.actor.Hungry() || b.actor.Friend() || !combat.Overlap(b.actor.HurtBox(), box) {
					continue
				}
				landed = b.actor.Hit(s.currentSwingDamage())
				return true
			}
			return false
		})
		if !sp.done {
			kept = append(kept, sp)
			continue
		}
		if !landed {
			s.fx.add(burstPop, sp.pos)
		}
	}
	clear(s.sparkles[len(kept):])
	s.sparkles = kept
	return hit, defeated
}
