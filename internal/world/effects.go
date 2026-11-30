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
	// burstSparkle is the ring of stars that flies out where the critter
	// gets something.
	burstSparkle
	// burstHearts is the row of hearts that rises where the critter makes a
	// friend, picks up a heart or pets its companion.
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

	sparkleBurstCount    = 6
	sparkleBurstDistance = 12.0
	sparkleBurstLife     = 0.5

	// heartsSpacing is how far apart the hearts start, side by side, and
	// heartsRise how far they rise.
	heartsCount   = 3
	heartsSpacing = 6.0
	heartsRise    = 16.0
	heartsLife    = 0.8
)

// particleKind is what a particle of a burst looks like.
type particleKind int

const (
	particleDot particleKind = iota
	particleFlower
	particleHeart
	particleSparkle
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

// particles returns every particle of every burst under way, each fading
// from opaque to clear over its burst's life and slowing as it goes. The
// particles of a pop, poof or sparkle burst fly out from its position at
// evenly spaced angles: a pop's and a poof's starting straight to the right,
// a sparkle burst's straight up. A pop's particles are dots, a sparkle
// burst's stars, and a poof's alternate flower and heart, starting with a
// flower. A hearts burst's hearts start side by side, centred on its
// position, and rise straight up.
func (fx *effects) particles() []particle {
	return fx.appendParticles(nil)
}

// appendParticles appends the particles particles returns to dst and returns
// the extended slice, so a caller drawing them every frame can reuse one
// buffer.
func (fx *effects) appendParticles(out []particle) []particle {
	for _, b := range fx.bursts {
		t := math.Min(1, b.age/b.life())
		// Easing out: fast at first, coming to rest at the full distance.
		spread := 1 - (1-t)*(1-t)
		alpha := 1 - t
		if b.kind == burstHearts {
			for i := range heartsCount {
				x := heartsSpacing * float64(i-(heartsCount-1)/2)
				out = append(out, particle{
					kind:  particleHeart,
					pos:   b.pos.Add(geom.Vec{X: x, Y: -heartsRise * spread}),
					alpha: alpha,
				})
			}
			continue
		}
		count, dist, start := popCount, popDistance, 0.0
		switch b.kind {
		case burstPoof:
			count, dist = poofCount, poofDistance
		case burstSparkle:
			count, dist, start = sparkleBurstCount, sparkleBurstDistance, -math.Pi/2
		}
		for i := range count {
			kind := particleDot
			switch b.kind {
			case burstPoof:
				kind = particleFlower
				if i%2 == 1 {
					kind = particleHeart
				}
			case burstSparkle:
				kind = particleSparkle
			}
			sin, cos := math.Sincos(start + 2*math.Pi*float64(i)/float64(count))
			out = append(out, particle{
				kind:  kind,
				pos:   b.pos.Add(geom.Vec{X: cos, Y: sin}.Scale(dist * spread)),
				alpha: alpha,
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
	case burstSparkle:
		return sparkleBurstLife
	case burstHearts:
		return heartsLife
	}
	return popLife
}

// rectCenter returns the centre of r.
func rectCenter(r geom.Rect) geom.Vec {
	return r.Min.Add(r.Max).Scale(0.5)
}
