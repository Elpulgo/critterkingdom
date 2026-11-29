package world

import (
	"math"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// checkParticles fails unless fx's particles are want, positions and alpha
// to within a thousandth.
func checkParticles(t *testing.T, fx *effects, want []particle) {
	t.Helper()
	got := fx.particles()
	if len(got) != len(want) {
		t.Fatalf("%d particles %v; want %d", len(got), got, len(want))
	}
	for i := range want {
		g, w := got[i], want[i]
		if g.kind != w.kind || math.Abs(g.pos.X-w.pos.X) > 1e-3 || math.Abs(g.pos.Y-w.pos.Y) > 1e-3 || math.Abs(g.alpha-w.alpha) > 1e-3 {
			t.Errorf("particle %d = %+v; want %+v", i, g, w)
		}
	}
}

func TestEffects_APopSpreadsSixDotsFromTheHitPointToEightPixelsAndEndsAfterAFifthOfASecond(t *testing.T) {
	// The dots fly out at 0, 60, 120, ... degrees, easing out: at half their
	// life, 0.1 s, they have gone 1-(1-0.5)^2 = 3/4 of the way, 6 px.
	dots := func(r, alpha float64) []particle {
		c, s := 0.5*r, 0.8660254*r // cos and sin of 60 degrees times r
		at := func(x, y float64) particle {
			return particle{kind: particleDot, pos: geom.Vec{X: 10 + x, Y: 20 + y}, alpha: alpha}
		}
		return []particle{at(r, 0), at(c, s), at(-c, s), at(-r, 0), at(-c, -s), at(c, -s)}
	}
	var fx effects
	fx.add(burstPop, geom.Vec{X: 10, Y: 20})

	checkParticles(t, &fx, dots(0, 1))
	fx.update(0.1)
	checkParticles(t, &fx, dots(6, 0.5))
	fx.update(0.1)
	checkParticles(t, &fx, dots(8, 0))
	fx.update(1.0 / 60)
	checkParticles(t, &fx, nil)
}

func TestEffects_APoofAlternatesFlowersAndHeartsFadingOutOverSixTenthsOfASecond(t *testing.T) {
	// Eight particles at 0, 45, 90, ... degrees; at 0.3 s they have gone 3/4
	// of 14 px, 10.5 px, and are half faded.
	poof := func(r, alpha float64) []particle {
		d := 0.7071068 * r // cos 45 degrees times r
		xy := [][2]float64{{r, 0}, {d, d}, {0, r}, {-d, d}, {-r, 0}, {-d, -d}, {0, -r}, {d, -d}}
		out := make([]particle, len(xy))
		for i, p := range xy {
			kind := particleFlower
			if i%2 == 1 {
				kind = particleHeart
			}
			out[i] = particle{kind: kind, pos: geom.Vec{X: 40 + p[0], Y: 30 + p[1]}, alpha: alpha}
		}
		return out
	}
	var fx effects
	fx.add(burstPoof, geom.Vec{X: 40, Y: 30})

	checkParticles(t, &fx, poof(0, 1))
	fx.update(0.3)
	checkParticles(t, &fx, poof(10.5, 0.5))
	fx.update(0.3)
	checkParticles(t, &fx, poof(14, 0))
	fx.update(1.0 / 60)
	checkParticles(t, &fx, nil)
}
