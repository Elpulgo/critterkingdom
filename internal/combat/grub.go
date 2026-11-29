package combat

import (
	"fmt"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The Grumbling Grub's numbers (docs/PLAN.md §2.7). The Grub is a boss, so it
// is code rather than an enemies.json entry. Stage times are tuning values for
// the playtests; they are the same on every preset.
const (
	// GrubSize is the width and height, in world pixels, of the Grub's
	// sprite box. The box's bottom centre is the Grub's position.
	GrubSize = 32.0
	// GrubStars is how many stars the Grub's health row starts with; each
	// hit while it sulks takes one.
	GrubStars = 5
	// GrubDamage is how many petals the rolling Grub or one of its blobs
	// takes from the critter.
	GrubDamage = 1
	// GrubNoticeRange is how near, in world pixels, the critter must come
	// before the Grub starts its script. Once started, the script loops.
	GrubNoticeRange = 96.0

	// GrubRollWindUpTime is how long the Grub shakes and tucks in before a roll.
	GrubRollWindUpTime = time.Second
	// GrubRollSpeed is how fast, in world pixels per second, the Grub rolls
	// on Explorer.
	GrubRollSpeed = 80.0
	// GrubRollSpeedLittle is how fast the Grub rolls on Little Explorer.
	GrubRollSpeedLittle = 50.0
	// GrubRollMax is the longest a roll lasts when no wall stops it first.
	GrubRollMax = 1500 * time.Millisecond

	// GrubSpitWindUpTime is how long the Grub puffs its cheeks before spitting.
	GrubSpitWindUpTime = time.Second
	// GrubBlobs is how many glow-blobs one spit sends.
	GrubBlobs = 3
	// GrubBlobEvery is the time between one blob's launch and the next.
	GrubBlobEvery = 500 * time.Millisecond
	// GrubBlobSpeed is how fast, in world pixels per second, a blob travels
	// on Explorer: well below the critter's walk, so a child can step aside.
	GrubBlobSpeed = 45.0
	// GrubBlobSpeedLittle is how fast a blob travels on Little Explorer.
	GrubBlobSpeedLittle = 30.0
	// GrubBlobFlight is how long a blob flies before it vanishes. It is the
	// same on every preset, so the spit lasts as long on Little Explorer.
	GrubBlobFlight = 3 * time.Second
	// GrubBlobRange is how far, in world pixels, a blob's centre travels on
	// Explorer before it vanishes: GrubBlobSpeed for GrubBlobFlight.
	GrubBlobRange = GrubBlobSpeed * 3
	// GrubBlobRangeLittle is how far a blob travels on Little Explorer:
	// GrubBlobSpeedLittle for GrubBlobFlight.
	GrubBlobRangeLittle = GrubBlobSpeedLittle * 3
	// GrubBlobSize is the width and height, in world pixels, of the box a
	// blob hurts with: bigger than a puff spore.
	GrubBlobSize = 14.0

	// GrubSulkTime is how long the Grub sulks, tired, after a spit: the only
	// stage in which it takes hits.
	GrubSulkTime = 3 * time.Second
)

// GrubStage is where the Grub is in its phase script.
type GrubStage int

// The Grub's stages. After GrubIdle they loop in this order.
const (
	// GrubIdle waits until the critter comes within GrubNoticeRange.
	GrubIdle GrubStage = iota
	// GrubRollWindUp is the telegraph before a roll; nothing hurts.
	GrubRollWindUp
	// GrubRoll rolls in a straight line; its body hurts.
	GrubRoll
	// GrubSpitWindUp is the telegraph before a spit; nothing hurts.
	GrubSpitWindUp
	// GrubSpit sends glow-blobs; only the blobs hurt.
	GrubSpit
	// GrubSulk is the tired pause; nothing hurts and the Grub can be hit.
	GrubSulk
)

// String returns the stage's name.
func (s GrubStage) String() string {
	switch s {
	case GrubIdle:
		return "GrubIdle"
	case GrubRollWindUp:
		return "GrubRollWindUp"
	case GrubRoll:
		return "GrubRoll"
	case GrubSpitWindUp:
		return "GrubSpitWindUp"
	case GrubSpit:
		return "GrubSpit"
	case GrubSulk:
		return "GrubSulk"
	}
	return fmt.Sprintf("GrubStage(%d)", int(s))
}

// GrubAction is what the Grub does during one step.
type GrubAction struct {
	// Stage is the stage the Grub is in for this step.
	Stage GrubStage
	// Move is the displacement, in world pixels, the Grub wants this step.
	// It is only ever non-zero in GrubRoll.
	Move geom.Vec
	// Hazards are the boxes that hurt the critter this step: the Grub's body
	// in GrubRoll, the blobs in flight in GrubSpit, none otherwise.
	Hazards []geom.Rect
}

// GrubBox returns the sprite box of the Grub standing at pos: GrubSize square
// with pos at its bottom centre.
func GrubBox(pos geom.Vec) geom.Rect {
	return geom.Rect{
		Min: geom.Vec{X: pos.X - GrubSize/2, Y: pos.Y - GrubSize},
		Max: geom.Vec{X: pos.X + GrubSize/2, Y: pos.Y},
	}
}

// grubBlob is one glow-blob of the current spit.
type grubBlob struct {
	launch time.Duration // clock time it left the Grub
	from   geom.Vec      // centre of the Grub's sprite box at launch
	dir    geom.Vec      // unit direction toward the critter at launch
}

// GrubScript is the Grumbling Grub's phase script: idle until the critter is
// near, then forever roll wind-up, roll, spit wind-up, spit and sulk. Every
// stage ends at an exact clock time, so the script plays the same however
// coarse the steps are.
type GrubScript struct {
	clock     Clock
	rollSpeed float64
	blobSpeed float64

	stage     GrubStage
	start     time.Duration // clock time the current stage began
	dir       geom.Vec      // unit direction of the current roll
	dirLocked bool          // whether dir was picked for the current roll
	covered   float64       // distance rolled so far in the current roll
	blobs     []grubBlob    // blobs launched so far in the current spit
}

// NewGrub returns the Grub's phase script reading game time from clock. On
// PresetLittleExplorer the roll and the blobs are slower; every stage time is
// the same on both presets.
func NewGrub(clock Clock, preset Preset) *GrubScript {
	g := &GrubScript{clock: clock, rollSpeed: GrubRollSpeed, blobSpeed: GrubBlobSpeed}
	if preset == PresetLittleExplorer {
		g.rollSpeed, g.blobSpeed = GrubRollSpeedLittle, GrubBlobSpeedLittle
	}
	return g
}

// Step reads the clock and returns what the Grub standing at self does this
// step toward the critter at target. Both positions are bottom-centre points
// in world pixels.
//
// The roll's line is picked toward the critter when its wind-up starts (or,
// after Wake, at the first Step of the wind-up) and never changes. A roll
// covers its speed times the time rolled, measured from the roll's start, and
// the step in which it reaches GrubRollMax still reports GrubRoll. Each blob
// is aimed at the critter in the step it is launched in, and placed from the
// time since its launch; it vanishes once it has flown GrubBlobFlight, and
// the spit ends when the last one does.
func (g *GrubScript) Step(self, target geom.Vec) GrubAction {
	now := g.clock()

	for {
		switch g.stage {
		case GrubIdle:
			if target.Sub(self).Len() > GrubNoticeRange {
				return GrubAction{Stage: GrubIdle}
			}
			g.enter(GrubRollWindUp, now)
		case GrubRollWindUp:
			if !g.dirLocked {
				g.dir, g.dirLocked = target.Sub(self).Normalized(), true
			}
			end := g.start + GrubRollWindUpTime
			if now < end {
				return GrubAction{Stage: GrubRollWindUp}
			}
			g.enter(GrubRoll, end)
		case GrubRoll:
			end := g.start + GrubRollMax
			total := g.rollSpeed * (min(now, end) - g.start).Seconds()
			move := g.dir.Scale(total - g.covered)
			g.covered = total
			hazard := HurtBox(GrubBox(self))
			if now >= end {
				g.enter(GrubSpitWindUp, end)
			}
			return GrubAction{Stage: GrubRoll, Move: move, Hazards: []geom.Rect{hazard}}
		case GrubSpitWindUp:
			end := g.start + GrubSpitWindUpTime
			if now < end {
				return GrubAction{Stage: GrubSpitWindUp}
			}
			g.enter(GrubSpit, end)
		case GrubSpit:
			end := g.start + time.Duration(GrubBlobs-1)*GrubBlobEvery + GrubBlobFlight
			if now >= end {
				g.enter(GrubSulk, end)
				continue
			}
			for len(g.blobs) < GrubBlobs {
				launch := g.start + time.Duration(len(g.blobs))*GrubBlobEvery
				if now < launch {
					break
				}
				from := geom.Vec{X: self.X, Y: self.Y - GrubSize/2}
				g.blobs = append(g.blobs, grubBlob{launch: launch, from: from, dir: target.Sub(from).Normalized()})
			}
			return GrubAction{Stage: GrubSpit, Hazards: g.blobsAt(now)}
		case GrubSulk:
			end := g.start + GrubSulkTime
			if now < end {
				return GrubAction{Stage: GrubSulk}
			}
			g.enter(GrubRollWindUp, end)
		}
	}
}

// Blocked tells the script that the Move of the last Step was cut short by a
// wall or the map's edge. A roll stops there and the spit wind-up starts now;
// in the step that already ended the roll the wind-up keeps its start. It
// returns what the Grub does for the rest of that step.
func (g *GrubScript) Blocked() GrubAction {
	if g.stage == GrubRoll {
		g.enter(GrubSpitWindUp, g.clock())
	}
	return GrubAction{Stage: g.stage}
}

// Vulnerable reports whether the Grub can be hit: only while it sulks.
func (g *GrubScript) Vulnerable() bool {
	return g.stage == GrubSulk
}

// Wake ends a sulk early, as a landed hit does: the roll wind-up starts now
// and lasts its full time. In any other stage it does nothing.
func (g *GrubScript) Wake() {
	if g.stage == GrubSulk {
		g.enter(GrubRollWindUp, g.clock())
	}
}

// enter starts stage at clock time start and clears the per-stage state.
func (g *GrubScript) enter(stage GrubStage, start time.Duration) {
	g.stage, g.start = stage, start
	switch stage {
	case GrubRollWindUp:
		g.dirLocked = false
	case GrubRoll:
		g.covered = 0
	case GrubSpit:
		g.blobs = g.blobs[:0]
	}
}

// blobsAt returns the hurt boxes of the blobs in flight at clock time now, in
// launch order.
func (g *GrubScript) blobsAt(now time.Duration) []geom.Rect {
	const h = GrubBlobSize / 2
	var boxes []geom.Rect
	for _, b := range g.blobs {
		flown := now - b.launch
		if flown >= GrubBlobFlight {
			continue
		}
		c := b.from.Add(b.dir.Scale(g.blobSpeed * flown.Seconds()))
		boxes = append(boxes, geom.Rect{
			Min: geom.Vec{X: c.X - h, Y: c.Y - h},
			Max: geom.Vec{X: c.X + h, Y: c.Y + h},
		})
	}
	return boxes
}
