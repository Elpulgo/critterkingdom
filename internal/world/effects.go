package world

import (
	"math"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// burstKind is the kind of a burst of particles.
type burstKind int

const (
	// burstPop is the small pop of white dots where a hit lands.
	burstPop burstKind = iota
	// burstPoof is the burst of flowers and hearts a defeated enemy poofs
	// into.
	burstPoof
	// burstHearts is the fan of hearts that rises above a petted companion.
	burstHearts
)

// The shape of each burst: how many particles fly out, how far, in world
// pixels, and for how many seconds.
const (
	popCount    = 6
	popDistance = 8.0
	popLife     = 0.2

	poofCount    = 8
	poofDistance = 14.0
	poofLife     = 0.6

	heartsCount    = 5
	heartsDistance = 10.0
	heartsLife     = 0.8
)

// particleKind is what a particle of a burst looks like.
type particleKind int

const (
	particleDot particleKind = iota
	particleFlower
	particleHeart
)

// particle is one particle of a burst at its burst's age: what it looks like,
// where it is in world pixels and how opaque it is, from 0 to 1.
type particle struct {
	kind  particleKind
	pos   geom.Vec
	alpha float64
}

// burst is one burst of particles: its kind, where it started and how many
// seconds ago.
type burst struct {
	kind burstKind
	pos  geom.Vec
	age  float64
}

// effects holds the bursts of particles under way. It is driven only by the
// time it is aged by, so the same hits always look the same.
type effects struct {
	bursts []burst
}

// add starts a burst of kind at pos.
func (fx *effects) add(kind burstKind, pos geom.Vec) {
	fx.bursts = append(fx.bursts, burst{kind: kind, pos: pos})
}

// update ages every burst by dt seconds and drops each that has outlived its
// life.
func (fx *effects) update(dt float64) {
	kept := fx.bursts[:0]
	for _, b := range fx.bursts {
		b.age += dt
		if b.age <= b.life() {
			kept = append(kept, b)
		}
	}
	clear(fx.bursts[len(kept):])
	fx.bursts = kept
}

// reset drops every burst.
func (fx *effects) reset() {
	clear(fx.bursts)
	fx.bursts = fx.bursts[:0]
}

// particles returns every particle of every burst under way. The particles
// of a burst fly out from its position at evenly spaced angles, the first
// straight to the right, slowing as they go, and fade from opaque to clear
// over the burst's life. A pop's particles are dots; a poof's alternate
// flower and heart, starting with a flower. A hearts burst's particles are
// all hearts and fly out only upwards, fanned evenly from up and to the right
// to up and to the left.
func (fx *effects) particles() []particle {
	var out []particle
	for _, b := range fx.bursts {
		t := math.Min(1, b.age/b.life())
		// Easing out: fast at first, coming to rest at the full distance.
		spread := 1 - (1-t)*(1-t)
		count, dist := popCount, popDistance
		switch b.kind {
		case burstPoof:
			count, dist = poofCount, poofDistance
		case burstHearts:
			count, dist = heartsCount, heartsDistance
		}
		for i := range count {
			kind := particleDot
			angle := 2 * math.Pi * float64(i) / float64(count)
			switch b.kind {
			case burstPoof:
				kind = particleFlower
				if i%2 == 1 {
					kind = particleHeart
				}
			case burstHearts:
				kind = particleHeart
				// Y grows downwards, so negative angles point up.
				angle = -math.Pi * float64(i+1) / float64(count+1)
			}
			sin, cos := math.Sincos(angle)
			out = append(out, particle{
				kind:  kind,
				pos:   b.pos.Add(geom.Vec{X: cos, Y: sin}.Scale(dist * spread)),
				alpha: 1 - t,
			})
		}
	}
	return out
}

// life is how many seconds the burst lasts.
func (b burst) life() float64 {
	switch b.kind {
	case burstPoof:
		return poofLife
	case burstHearts:
		return heartsLife
	}
	return popLife
}

// rectCenter returns the centre of r.
func rectCenter(r geom.Rect) geom.Vec {
	return r.Min.Add(r.Max).Scale(0.5)
}
