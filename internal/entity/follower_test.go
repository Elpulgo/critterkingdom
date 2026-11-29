package entity

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// walkLeader moves a leader from `from` along each leg in turn, one tick's
// walk (WalkSpeed/60) at a time, updating f after every step, and returns
// where the leader ends.
func walkLeader(f *Follower, from geom.Vec, legs ...geom.Vec) geom.Vec {
	const step = WalkSpeed / 60
	pos := from
	for _, leg := range legs {
		end := pos.Add(leg)
		for pos != end {
			if end.Sub(pos).Len() <= step {
				pos = end
			} else {
				pos = pos.Add(end.Sub(pos).ClampLen(step))
			}
			f.Update(pos)
		}
	}
	return pos
}

func TestFollower_StaysAStepBehindOnThePathTheLeaderWalked(t *testing.T) {
	start := geom.Vec{X: 100, Y: 50}
	tests := []struct {
		name       string
		legs       []geom.Vec
		wantPos    geom.Vec
		wantFacing Facing
	}{
		{
			name:       "a straight walk right leaves it 14 px behind on the line",
			legs:       []geom.Vec{{X: 40}},
			wantPos:    geom.Vec{X: 126, Y: 50},
			wantFacing: FacingRight,
		},
		{
			name:       "around a corner it is on the vertical leg, not the diagonal",
			legs:       []geom.Vec{{X: 30}, {Y: 30}},
			wantPos:    geom.Vec{X: 130, Y: 66},
			wantFacing: FacingDown,
		},
		{
			name:       "just past a corner it is still on the first leg",
			legs:       []geom.Vec{{X: 30}, {Y: 6}},
			wantPos:    geom.Vec{X: 122, Y: 50},
			wantFacing: FacingRight,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := NewFollower(start)
			walkLeader(f, start, tt.legs...)
			if !near(f.Pos, tt.wantPos) || f.Facing != tt.wantFacing {
				t.Errorf("follower at %v facing %v, want %v facing %v", f.Pos, f.Facing, tt.wantPos, tt.wantFacing)
			}
		})
	}
}

func TestFollower_StandsStillWhileTheLeaderDoes(t *testing.T) {
	start := geom.Vec{X: 100, Y: 50}
	f := NewFollower(start)
	leader := walkLeader(f, start, geom.Vec{X: 40})
	pos, facing := f.Pos, f.Facing

	for range 30 {
		f.Update(leader)
	}

	if f.Pos != pos || f.Facing != facing {
		t.Errorf("follower moved to %v facing %v while the leader stood at %v, want %v facing %v", f.Pos, f.Facing, leader, pos, facing)
	}
}

func TestFollower_PlaceMovesItAndForgetsTheTrail(t *testing.T) {
	start := geom.Vec{X: 100, Y: 50}
	f := NewFollower(start)
	walkLeader(f, start, geom.Vec{X: 40})

	warp := geom.Vec{X: 300, Y: 200}
	f.Place(warp)
	if f.Pos != warp {
		t.Fatalf("after Place(%v) follower at %v", warp, f.Pos)
	}
	// The leader arrives at the same spot and walks less than a step: with
	// the old trail forgotten the follower waits where it was placed.
	f.Update(warp)
	walkLeader(f, warp, geom.Vec{Y: -10})

	if f.Pos != warp {
		t.Errorf("follower at %v after the leader walked 10 px from the warp, want it still at %v", f.Pos, warp)
	}
}
