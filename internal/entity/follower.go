package entity

import "github.com/Elpulgo/critterkingdom/internal/geom"

// FollowDistance is how far behind its leader a follower stands, measured
// along the path the leader walked, in world pixels: about a step.
const FollowDistance = 14.0

// Follower is a companion that walks a step behind its leader. It records
// the leader's positions and stands on that trail FollowDistance behind the
// leader, so it rounds corners where the leader did. It ignores walls: the
// leader walked the trail, so the trail is clear.
type Follower struct {
	// Pos is where the follower's feet touch the ground, in world pixels.
	Pos    geom.Vec
	Facing Facing

	// trail is the path from Pos to the leader's last recorded position,
	// oldest point first. trail[0] is always Pos.
	trail []geom.Vec
}

// NewFollower returns a follower standing at pos, facing down, with an empty
// trail.
func NewFollower(pos geom.Vec) *Follower {
	f := &Follower{}
	f.Place(pos)
	return f
}

// Place puts the follower at pos and forgets the trail, as on a warp. Its
// facing is kept.
func (f *Follower) Place(pos geom.Vec) {
	f.Pos = pos
	f.trail = append(f.trail[:0], pos)
}

// Update records that the leader's feet are at leader and moves the follower
// to the point on the trail FollowDistance behind it. While the trail is
// shorter than that, the follower stays where it is. A leader that has not
// moved since the last update leaves the follower as it is.
func (f *Follower) Update(leader geom.Vec) {
	if leader == f.trail[len(f.trail)-1] {
		return
	}
	f.trail = append(f.trail, leader)

	remain := FollowDistance
	for i := len(f.trail) - 1; i > 0; i-- {
		seg := f.trail[i].Sub(f.trail[i-1])
		l := seg.Len()
		if l < remain {
			remain -= l
			continue
		}
		p := f.trail[i].Sub(seg.Scale(remain / l))
		f.Facing = f.Facing.Toward(p.Sub(f.Pos))
		f.Pos = p
		// Drop the trail behind the follower: it starts at the new Pos.
		n := copy(f.trail[1:], f.trail[i:])
		f.trail[0] = p
		f.trail = f.trail[:n+1]
		return
	}
}
