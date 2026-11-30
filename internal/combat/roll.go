package combat

import (
	"time"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// RollNoticeRange is how near, in world pixels, the critter must come
	// before a roll enemy starts its wind-up.
	RollNoticeRange = 64.0
	// RollDistance is how far, in world pixels, one roll runs in its
	// straight line, at the enemy's speed, before it stops dizzy on its own.
	RollDistance = 64.0
	// RollDizzyTime is how long a roll enemy stays stopped and dizzy after a
	// roll, the only stretch in which it can be hit.
	RollDizzyTime = 1200 * time.Millisecond
)

// roll is the roll behaviour: when the critter is near it winds up for the
// telegraph, picks the line to the critter and rolls along it, hurting with
// its body, until it has covered RollDistance or a wall cuts it short (see
// Blocked), then stops dizzy for RollDizzyTime before winding up again. The
// line never changes once picked, so a child who steps aside during the
// wind-up is safe.
type roll struct {
	clock     Clock
	telegraph time.Duration
	speed     float64
	run       time.Duration // how long a roll of RollDistance takes

	phase    Phase
	start    time.Duration // clock time the current phase began
	dir      geom.Vec      // unit direction of the current roll
	covered  float64       // distance rolled so far in the current roll
	reported Phase         // the Phase last reported in an Action
}

// newRoll returns a roll behaviour for def; def.Speed must be positive.
func newRoll(def EnemyDef, clock Clock) *roll {
	run := time.Duration(RollDistance / def.Speed * float64(time.Second))
	return &roll{clock: clock, telegraph: def.Telegraph(), speed: def.Speed, run: run}
}

// Step implements Behaviour. Phase ends are exact clock times, so the
// wind-up lasts exactly the definition's telegraph and a roll always covers
// exactly RollDistance however the steps fall: each step moves the enemy
// from the distance it had rolled to the distance it should have rolled by
// now. The step in which the roll ends still reports Attack, so every roll
// has at least one step with a hazard; the dizzy stop that follows, the only
// stretch in which Vulnerable reports true, begins on the next step.
func (r *roll) Step(self, target geom.Vec) Action {
	now := r.clock()

	for {
		switch r.phase {
		case Idle:
			if target.Sub(self).Len() > RollNoticeRange {
				return r.report(Action{Phase: Idle})
			}
			r.phase, r.start = Telegraph, now
			r.dir = target.Sub(self).Normalized()
		case Telegraph:
			end := r.start + r.telegraph
			if now < end {
				return r.report(Action{Phase: Telegraph})
			}
			r.phase, r.start, r.covered = Attack, end, 0
		case Attack:
			end := r.start + r.run
			total := RollDistance
			if now < end {
				total = r.speed * (now - r.start).Seconds()
			}
			move := r.dir.Scale(total - r.covered)
			r.covered = total
			if now >= end {
				r.phase, r.start = Recover, end
			}
			return r.report(Action{Phase: Attack, Move: move, Hazards: []geom.Rect{bodyHazard(self)}})
		case Recover:
			if now < r.start+RollDizzyTime {
				return r.report(Action{Phase: Recover})
			}
			r.phase = Idle
		}
	}
}

// Blocked implements Blockable: a roll whose move was cut short by a wall or
// the map's edge stops there and is dizzy from now, for RollDizzyTime,
// instead of pushing on against the wall. Ending the roll at the first cut
// also keeps the enemy in its line: it never slides along a wall toward a
// child who stepped aside. In the step that already ended the roll on its
// own, the dizzy stop has begun and keeps its start.
func (r *roll) Blocked() Action {
	if r.phase == Attack {
		r.phase, r.start = Recover, r.clock()
	}
	return r.report(Action{Phase: r.phase})
}

// Vulnerable reports whether the roller can be hit: only once the dizzy stop
// that follows a roll has actually been reported, not in the step whose
// Action still shows the roll's last hazard.
func (r *roll) Vulnerable() bool {
	return r.reported == Recover
}

// report records a's Phase as the one last reported, for Vulnerable, and
// returns a unchanged.
func (r *roll) report(a Action) Action {
	r.reported = a.Phase
	return a
}
