package combat

import (
	"math"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// AimRange is how far ahead, in world pixels, the aim-assist cone reaches.
	AimRange = 40.0
	// AimHalfAngle is the half-width of the aim-assist cone, in radians (45 degrees).
	AimHalfAngle = math.Pi / 4
)

// Aim returns the unit vector toward the nearest enemy inside the aim-assist
// cone in front of origin along facing, or facing normalized when no enemy is
// inside the cone. A zero facing has no cone and returns the zero vector.
func Aim(origin, facing geom.Vec, enemies []geom.Vec) geom.Vec {
	f := facing.Normalized()
	if f.IsZero() {
		return geom.Vec{}
	}

	best := f
	bestDist := math.Inf(1)
	for _, enemy := range enemies {
		if !InAimCone(origin, f, enemy) {
			continue
		}
		to := enemy.Sub(origin)
		if dist := to.Len(); dist < bestDist {
			bestDist = dist
			best = to.Normalized()
		}
	}
	return best
}

// InAimCone reports whether p lies inside the aim-assist cone in front of
// origin along facing: no farther than AimRange from origin and no more than
// AimHalfAngle off facing. origin itself is outside the cone, and a zero
// facing has no cone.
func InAimCone(origin, facing, p geom.Vec) bool {
	f := facing.Normalized()
	to := p.Sub(origin)
	dist := to.Len()
	if f.IsZero() || dist == 0 || dist > AimRange {
		return false
	}
	dir := to.Normalized()
	return dir.X*f.X+dir.Y*f.Y >= math.Cos(AimHalfAngle)-1e-9
}
