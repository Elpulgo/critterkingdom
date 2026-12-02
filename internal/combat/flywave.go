package combat

import (
	"math"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// FlyWaveNoticeRange is how near, in world pixels, the critter must come
	// before a fly_wave enemy starts its wind-up.
	FlyWaveNoticeRange = 56.0
	// FlyWaveDistance is how far, in world pixels, one pass flies toward
	// where the critter was when the pass began, at the enemy's speed,
	// before it rests.
	FlyWaveDistance = 48.0
	// FlyWaveAmplitude is how far, in world pixels, a pass sways to each
	// side of its straight line.
	FlyWaveAmplitude = 8.0
	// FlyWaveRecover is how long a fly_wave enemy hovers, resting, after a
	// pass before winding up again.
	FlyWaveRecover = 800 * time.Millisecond
)

// flyWave is the fly_wave behaviour: when the critter is near it buzzes for
// the telegraph, picks the line to the critter and flies along it, swaying
// side to side in one lazy, full sine wave that starts and ends on the line,
// hurting with its body all the while, until it has covered FlyWaveDistance,
// then hovers resting for FlyWaveRecover before winding up again. The line
// never changes once picked, so a child who steps aside during the wind-up
// is safe.
//
// Unlike roll or charge, flyWave does not implement Blockable: a wall or the
// map's edge simply slides its move the way entity.Enemy already slides
// every enemy's move against Walls, the same as hop_toward and puff. A bee
// is small and never in a straight dash, so sliding along whatever it meets
// is simplest and keeps every enemy's walls working the one way.
type flyWave struct {
	clock     Clock
	telegraph time.Duration
	speed     float64
	run       time.Duration // how long a pass of FlyWaveDistance takes, and one full sway cycle

	phase   Phase
	start   time.Duration // clock time the current phase began
	dir     geom.Vec      // unit direction of the current pass
	perp    geom.Vec      // unit direction perpendicular to dir, the sway axis
	covered float64       // distance flown along dir so far in the current pass
	swayed  float64       // offset along perp applied so far in the current pass
}

// newFlyWave returns a fly_wave behaviour for def; def.Speed must be
// positive.
func newFlyWave(def EnemyDef, clock Clock) *flyWave {
	run := time.Duration(FlyWaveDistance / def.Speed * float64(time.Second))
	return &flyWave{clock: clock, telegraph: def.Telegraph(), speed: def.Speed, run: run}
}

// Step implements Behaviour. Phase ends are exact clock times, so the
// wind-up lasts exactly the definition's telegraph and a pass always covers
// exactly FlyWaveDistance along its line, with exactly one full sway cycle,
// however the steps fall: each step moves the enemy from the distance and
// sway it had reached to those it should have reached by now. The step in
// which the pass ends still reports Attack, so every pass has at least one
// step with a hazard.
func (f *flyWave) Step(self, target geom.Vec) Action {
	now := f.clock()

	for {
		switch f.phase {
		case Idle:
			if target.Sub(self).Len() > FlyWaveNoticeRange {
				return Action{Phase: Idle}
			}
			f.phase, f.start = Telegraph, now
			f.dir = target.Sub(self).Normalized()
			f.perp = geom.Vec{X: -f.dir.Y, Y: f.dir.X}
		case Telegraph:
			end := f.start + f.telegraph
			if now < end {
				return Action{Phase: Telegraph}
			}
			f.phase, f.start, f.covered, f.swayed = Attack, end, 0, 0
		case Attack:
			end := f.start + f.run
			elapsed, total := f.run, FlyWaveDistance
			if now < end {
				elapsed, total = now-f.start, f.speed*(now-f.start).Seconds()
			}
			sway := FlyWaveAmplitude * math.Sin(2*math.Pi*elapsed.Seconds()/f.run.Seconds())
			move := f.dir.Scale(total - f.covered).Add(f.perp.Scale(sway - f.swayed))
			f.covered, f.swayed = total, sway
			if now >= end {
				f.phase, f.start = Recover, end
			}
			return Action{Phase: Attack, Move: move, Hazards: []geom.Rect{bodyHazard(self)}}
		case Recover:
			if now < f.start+FlyWaveRecover {
				return Action{Phase: Recover}
			}
			f.phase = Idle
		}
	}
}
