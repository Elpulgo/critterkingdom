package combat

import (
	"fmt"
	"math"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The Queen Grumblebee's numbers (the tree_roots boss). Like the Grub, the
// Bristlecone and the Crab, she is a boss, so she is code rather than an
// enemies.json entry. Stage times are tuning values for the playtests; they
// are the same on every preset.
const (
	// QueenSize is the width and height, in world pixels, of the Queen's
	// sprite box. The box's bottom centre is the Queen's position.
	QueenSize = 48.0
	// QueenStars is how many stars the Queen's health row starts with; each
	// hit while she rests takes one.
	QueenStars = 5
	// QueenNoticeRange is how near, in world pixels, the critter must come
	// before the Queen starts her script. Once started, the script loops.
	QueenNoticeRange = 96.0

	// QueenFlyWindUpTime is how long the Queen buzzes in place before a pass.
	QueenFlyWindUpTime = time.Second
	// QueenFlySpeed is how fast, in world pixels per second, the Queen's
	// wavy flight carries her forward on Explorer.
	QueenFlySpeed = 70.0
	// QueenFlySpeedLittle is how fast she flies forward on Little Explorer.
	QueenFlySpeedLittle = 45.0
	// QueenFlyMax is the longest a pass lasts when no wall stops it first.
	QueenFlyMax = 1500 * time.Millisecond
	// QueenFlyAmplitude is how far, in world pixels, a pass sways to each
	// side of its straight line.
	QueenFlyAmplitude = 16.0
	// QueenFlyWavePeriod is how long one full sway, side to side and back,
	// takes during a pass.
	QueenFlyWavePeriod = 500 * time.Millisecond

	// QueenSpitWindUpTime is how long the Queen puffs up before spitting.
	QueenSpitWindUpTime = time.Second
	// QueenBlobs is how many honey-blobs one spit sends: the same count as
	// the Grub's glow-blobs (see combat.GrubScript).
	QueenBlobs = GrubBlobs
	// QueenBlobEvery is the time between one honey-blob's launch and the
	// next: the same as the Grub's.
	QueenBlobEvery = GrubBlobEvery
	// QueenBlobSpeed is how fast, in world pixels per second, a honey-blob
	// travels on Explorer: the same slow speed as the Grub's glow-blob, well
	// below the critter's walk, so a child can step aside.
	QueenBlobSpeed = GrubBlobSpeed
	// QueenBlobSpeedLittle is how fast a honey-blob travels on Little
	// Explorer: the same as the Grub's.
	QueenBlobSpeedLittle = GrubBlobSpeedLittle
	// QueenBlobFlight is how long a honey-blob flies before it vanishes: the
	// same as the Grub's, so the spit lasts as long on Little Explorer.
	QueenBlobFlight = GrubBlobFlight
	// QueenBlobSize is the width and height, in world pixels, of the box a
	// honey-blob hurts with: the same as the Grub's glow-blob.
	QueenBlobSize = GrubBlobSize

	// QueenRestTime is how long the Queen rests on her root knot after a
	// spit: the only stage in which she takes hits.
	QueenRestTime = 3 * time.Second
)

// QueenStage is where the Queen is in her phase script.
type QueenStage int

// The Queen's stages. After QueenIdle they loop in this order.
const (
	// QueenIdle waits until the critter comes within QueenNoticeRange.
	QueenIdle QueenStage = iota
	// QueenFlyWindUp is the telegraph before a pass; nothing hurts.
	QueenFlyWindUp
	// QueenFly flies a wavy pass toward the critter; her body hurts.
	QueenFly
	// QueenSpitWindUp is the telegraph before a spit; nothing hurts.
	QueenSpitWindUp
	// QueenSpit sends honey-blobs; only the blobs hurt.
	QueenSpit
	// QueenRest is the pause on her root knot; nothing hurts and she can be
	// hit.
	QueenRest
)

// String returns the stage's name.
func (s QueenStage) String() string {
	switch s {
	case QueenIdle:
		return "QueenIdle"
	case QueenFlyWindUp:
		return "QueenFlyWindUp"
	case QueenFly:
		return "QueenFly"
	case QueenSpitWindUp:
		return "QueenSpitWindUp"
	case QueenSpit:
		return "QueenSpit"
	case QueenRest:
		return "QueenRest"
	}
	return fmt.Sprintf("QueenStage(%d)", int(s))
}

// QueenAction is what the Queen does during one step.
type QueenAction struct {
	// Stage is the stage the Queen is in for this step.
	Stage QueenStage
	// Move is the displacement, in world pixels, the Queen wants this step.
	// It is only ever non-zero in QueenFly.
	Move geom.Vec
	// Hazards are the boxes that hurt the critter this step: the Queen's
	// body in QueenFly, the honey-blobs in flight in QueenSpit, none
	// otherwise.
	Hazards []geom.Rect
}

// QueenBox returns the sprite box of the Queen standing at pos: QueenSize
// square with pos at its bottom centre.
func QueenBox(pos geom.Vec) geom.Rect {
	return geom.Rect{
		Min: geom.Vec{X: pos.X - QueenSize/2, Y: pos.Y - QueenSize},
		Max: geom.Vec{X: pos.X + QueenSize/2, Y: pos.Y},
	}
}

// QueenScript is the Queen Grumblebee's phase script: idle until the critter
// is near, then forever fly wind-up, a wavy flight pass, spit wind-up,
// honey-blob spit and a rest on her root knot. Every stage ends at an exact
// clock time, so the script plays the same however coarse the steps are.
//
// The pass's line is picked toward the critter once, at the wind-up, exactly
// as the Grub's roll is (see combat.GrubScript): she may drift diagonally, so
// her room must have no doorway within QueenNoticeRange of her spawn (the
// same rule the Grub's and the Bristlecone's rooms already keep), rather than
// an axis lock like the Crab's.
type QueenScript struct {
	clock     Clock
	flySpeed  float64
	blobSpeed float64

	stage     QueenStage
	start     time.Duration // clock time the current stage began
	dir       geom.Vec      // unit direction of the current pass
	perp      geom.Vec      // unit direction perpendicular to dir, the sway axis
	dirLocked bool          // whether dir and perp were picked for the current pass
	covered   float64       // distance flown along dir so far in the current pass
	swayed    float64       // offset along perp applied so far in the current pass
	blobs     []spitProjectile
}

// NewQueen returns the Queen's phase script reading game time from clock. On
// PresetLittleExplorer her flight and her blobs are slower; every stage time
// is the same on both presets.
func NewQueen(clock Clock, preset Preset) *QueenScript {
	q := &QueenScript{clock: clock, flySpeed: QueenFlySpeed, blobSpeed: QueenBlobSpeed}
	if preset == PresetLittleExplorer {
		q.flySpeed, q.blobSpeed = QueenFlySpeedLittle, QueenBlobSpeedLittle
	}
	return q
}

// Step reads the clock and returns what the Queen standing at self does this
// step toward the critter at target. Both positions are bottom-centre points
// in world pixels.
//
// The pass's line is picked toward the critter when its wind-up starts (or,
// after Wake, at the first Step of the wind-up) and never changes; she sways
// side to side of that line as she goes, the offset a sine wave of
// QueenFlyAmplitude over QueenFlyWavePeriod, so the net forward progress
// still matches flySpeed times the time flown. A pass covers at most
// QueenFlyMax before winding up a spit, and the step in which it reaches
// that still reports QueenFly. Each honey-blob is aimed at the critter in the
// step it is launched in, and placed from the time since its launch; it
// vanishes once it has flown QueenBlobFlight, and the spit ends when the
// last one does.
func (q *QueenScript) Step(self, target geom.Vec) QueenAction {
	now := q.clock()

	for {
		switch q.stage {
		case QueenIdle:
			if target.Sub(self).Len() > QueenNoticeRange {
				return QueenAction{Stage: QueenIdle}
			}
			q.enter(QueenFlyWindUp, now)
		case QueenFlyWindUp:
			if !q.dirLocked {
				q.dir = target.Sub(self).Normalized()
				q.perp, q.dirLocked = geom.Vec{X: -q.dir.Y, Y: q.dir.X}, true
			}
			end := q.start + QueenFlyWindUpTime
			if now < end {
				return QueenAction{Stage: QueenFlyWindUp}
			}
			q.enter(QueenFly, end)
		case QueenFly:
			end := q.start + QueenFlyMax
			elapsed := min(now, end) - q.start
			total := q.flySpeed * elapsed.Seconds()
			sway := QueenFlyAmplitude * math.Sin(2*math.Pi*elapsed.Seconds()/QueenFlyWavePeriod.Seconds())
			move := q.dir.Scale(total - q.covered).Add(q.perp.Scale(sway - q.swayed))
			q.covered, q.swayed = total, sway
			hazard := HurtBox(QueenBox(self))
			if now >= end {
				q.enter(QueenSpitWindUp, end)
			}
			return QueenAction{Stage: QueenFly, Move: move, Hazards: []geom.Rect{hazard}}
		case QueenSpitWindUp:
			end := q.start + QueenSpitWindUpTime
			if now < end {
				return QueenAction{Stage: QueenSpitWindUp}
			}
			q.enter(QueenSpit, end)
		case QueenSpit:
			end := q.start + time.Duration(QueenBlobs-1)*QueenBlobEvery + QueenBlobFlight
			if now >= end {
				q.enter(QueenRest, end)
				continue
			}
			for len(q.blobs) < QueenBlobs {
				launch := q.start + time.Duration(len(q.blobs))*QueenBlobEvery
				if now < launch {
					break
				}
				from := geom.Vec{X: self.X, Y: self.Y - QueenSize/2}
				q.blobs = append(q.blobs, launchSpit(launch, from, target))
			}
			return QueenAction{Stage: QueenSpit, Hazards: spitHazards(q.blobs, now, q.blobSpeed, QueenBlobSize, QueenBlobFlight)}
		case QueenRest:
			end := q.start + QueenRestTime
			if now < end {
				return QueenAction{Stage: QueenRest}
			}
			q.enter(QueenFlyWindUp, end)
		}
	}
}

// Blocked tells the script that the Move of the last Step was cut short by a
// wall or the map's edge. A pass stops there and the spit wind-up starts now;
// in the step that already ended the pass the wind-up keeps its start. It
// returns what the Queen does for the rest of that step.
func (q *QueenScript) Blocked() QueenAction {
	if q.stage == QueenFly {
		q.enter(QueenSpitWindUp, q.clock())
	}
	return QueenAction{Stage: q.stage}
}

// Vulnerable reports whether the Queen can be hit: only while she rests on
// her root knot.
func (q *QueenScript) Vulnerable() bool {
	return q.stage == QueenRest
}

// Wake ends a rest early, as a landed hit does: the fly wind-up starts now
// and lasts its full time. In any other stage it does nothing.
func (q *QueenScript) Wake() {
	if q.stage == QueenRest {
		q.enter(QueenFlyWindUp, q.clock())
	}
}

// enter starts stage at clock time start and clears the per-stage state.
func (q *QueenScript) enter(stage QueenStage, start time.Duration) {
	q.stage, q.start = stage, start
	switch stage {
	case QueenFlyWindUp:
		q.dirLocked = false
	case QueenFly:
		q.covered, q.swayed = 0, 0
	case QueenSpit:
		q.blobs = q.blobs[:0]
	}
}
