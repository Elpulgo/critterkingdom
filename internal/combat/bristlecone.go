package combat

import (
	"fmt"
	"math"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The Bristlecone's numbers (the Bramble Thicket boss). Like the Grub it is a
// boss, so it is code rather than an enemies.json entry. Stage times are
// tuning values for the playtests; they are the same on every preset.
const (
	// BristleconeSize is the width and height, in world pixels, of the
	// Bristlecone's sprite box. The box's bottom centre is its position.
	BristleconeSize = 48.0
	// BristleconeStars is how many stars the Bristlecone's health row starts
	// with; each hit while it is dizzy takes one.
	BristleconeStars = 5
	// BristleconeDamage is how many petals the rolling Bristlecone or one of
	// its shed pinecones takes from the critter.
	BristleconeDamage = 1
	// BristleconeNoticeRange is how near, in world pixels, the critter must
	// come before the Bristlecone starts its phase script. Once started, the
	// script loops.
	BristleconeNoticeRange = 96.0

	// BristleconeRollWindUpTime is how long the Bristlecone shakes its
	// branches before a roll.
	BristleconeRollWindUpTime = time.Second
	// BristleconeRollSpeed is how fast, in world pixels per second, the
	// Bristlecone rolls on Explorer.
	BristleconeRollSpeed = 80.0
	// BristleconeRollSpeedLittle is how fast it rolls on Little Explorer.
	BristleconeRollSpeedLittle = 50.0
	// BristleconeRollMax is the longest a roll lasts when no wall stops it
	// first.
	BristleconeRollMax = 1500 * time.Millisecond

	// BristleconeShedCount is how many pinecones one wall bump or spent roll
	// sheds.
	BristleconeShedCount = 3
	// BristleconeShedSpeed is how fast, in world pixels per second, a shed
	// pinecone flies on Explorer.
	BristleconeShedSpeed = 45.0
	// BristleconeShedSpeedLittle is how fast a pinecone flies on Little
	// Explorer.
	BristleconeShedSpeedLittle = 30.0
	// BristleconeShedFlight is how long a shed pinecone flies before it
	// vanishes. It is the same on every preset, so the burst lasts as long on
	// Little Explorer.
	BristleconeShedFlight = time.Second
	// BristleconeShedSize is the width and height, in world pixels, of the
	// box a shed pinecone hurts with.
	BristleconeShedSize = 14.0

	// BristleconeDizzyTime is how long the Bristlecone stays dizzy after
	// shedding its pinecones: the only stage in which it takes hits.
	BristleconeDizzyTime = 3 * time.Second
)

// BristleconeStage is where the Bristlecone is in its phase script.
type BristleconeStage int

// The Bristlecone's stages. After BristleconeIdle they loop in this order.
const (
	// BristleconeIdle waits until the critter comes within
	// BristleconeNoticeRange.
	BristleconeIdle BristleconeStage = iota
	// BristleconeRollWindUp is the telegraph before a roll; nothing hurts.
	BristleconeRollWindUp
	// BristleconeRoll rolls in a straight line; its body hurts.
	BristleconeRoll
	// BristleconeShed throws its shed pinecones outward after the roll ends
	// or bumps a wall; only the pinecones hurt.
	BristleconeShed
	// BristleconeDizzy is the stopped, dizzy pause; nothing hurts and the
	// Bristlecone can be hit.
	BristleconeDizzy
)

// String returns the stage's name.
func (s BristleconeStage) String() string {
	switch s {
	case BristleconeIdle:
		return "BristleconeIdle"
	case BristleconeRollWindUp:
		return "BristleconeRollWindUp"
	case BristleconeRoll:
		return "BristleconeRoll"
	case BristleconeShed:
		return "BristleconeShed"
	case BristleconeDizzy:
		return "BristleconeDizzy"
	}
	return fmt.Sprintf("BristleconeStage(%d)", int(s))
}

// BristleconeAction is what the Bristlecone does during one step.
type BristleconeAction struct {
	// Stage is the stage the Bristlecone is in for this step.
	Stage BristleconeStage
	// Move is the displacement, in world pixels, the Bristlecone wants this
	// step. It is only ever non-zero in BristleconeRoll.
	Move geom.Vec
	// Hazards are the boxes that hurt the critter this step: the
	// Bristlecone's body in BristleconeRoll, the pinecones in flight in
	// BristleconeShed, none otherwise.
	Hazards []geom.Rect
}

// BristleconeBox returns the sprite box of the Bristlecone standing at pos:
// BristleconeSize square with pos at its bottom centre.
func BristleconeBox(pos geom.Vec) geom.Rect {
	return geom.Rect{
		Min: geom.Vec{X: pos.X - BristleconeSize/2, Y: pos.Y - BristleconeSize},
		Max: geom.Vec{X: pos.X + BristleconeSize/2, Y: pos.Y},
	}
}

// bristleconePinecone is one pinecone of the current shed burst.
type bristleconePinecone struct {
	from geom.Vec // centre of the Bristlecone's sprite box at the shed
	dir  geom.Vec // unit direction the pinecone flies
}

// BristleconeScript is the Bristlecone's phase script: idle until the critter
// is near, then forever roll wind-up, roll, shed and dizzy. Every stage ends
// at an exact clock time, so the script plays the same however coarse the
// steps are.
type BristleconeScript struct {
	clock     Clock
	rollSpeed float64
	shedSpeed float64

	stage     BristleconeStage
	start     time.Duration // clock time the current stage began
	dir       geom.Vec      // unit direction of the current roll
	dirLocked bool          // whether dir was picked for the current roll
	covered   float64       // distance rolled so far in the current roll
	pinecones []bristleconePinecone
}

// NewBristlecone returns the Bristlecone's phase script reading game time
// from clock. On PresetLittleExplorer the roll and the pinecones are slower;
// every stage time is the same on both presets.
func NewBristlecone(clock Clock, preset Preset) *BristleconeScript {
	b := &BristleconeScript{clock: clock, rollSpeed: BristleconeRollSpeed, shedSpeed: BristleconeShedSpeed}
	if preset == PresetLittleExplorer {
		b.rollSpeed, b.shedSpeed = BristleconeRollSpeedLittle, BristleconeShedSpeedLittle
	}
	return b
}

// Step reads the clock and returns what the Bristlecone standing at self does
// this step toward the critter at target. Both positions are bottom-centre
// points in world pixels.
//
// The roll's line is picked toward the critter when its wind-up starts (or,
// after Wake, at the first Step of the wind-up) and never changes. A roll
// covers its speed times the time rolled, measured from the roll's start, and
// the step in which it reaches BristleconeRollMax still reports
// BristleconeRoll. The shed throws BristleconeShedCount pinecones all at
// once, fanned out behind the line it rolled, in the step the roll ends; they
// vanish once they have flown BristleconeShedFlight, which ends the shed.
func (b *BristleconeScript) Step(self, target geom.Vec) BristleconeAction {
	now := b.clock()

	for {
		switch b.stage {
		case BristleconeIdle:
			if target.Sub(self).Len() > BristleconeNoticeRange {
				return BristleconeAction{Stage: BristleconeIdle}
			}
			b.enter(BristleconeRollWindUp, now)
		case BristleconeRollWindUp:
			if !b.dirLocked {
				b.dir, b.dirLocked = target.Sub(self).Normalized(), true
			}
			end := b.start + BristleconeRollWindUpTime
			if now < end {
				return BristleconeAction{Stage: BristleconeRollWindUp}
			}
			b.enter(BristleconeRoll, end)
		case BristleconeRoll:
			end := b.start + BristleconeRollMax
			total := b.rollSpeed * (min(now, end) - b.start).Seconds()
			move := b.dir.Scale(total - b.covered)
			b.covered = total
			hazard := HurtBox(BristleconeBox(self))
			if now >= end {
				b.enter(BristleconeShed, end)
			}
			return BristleconeAction{Stage: BristleconeRoll, Move: move, Hazards: []geom.Rect{hazard}}
		case BristleconeShed:
			end := b.start + BristleconeShedFlight
			if now >= end {
				b.enter(BristleconeDizzy, end)
				continue
			}
			if len(b.pinecones) == 0 {
				b.pinecones = shedPinecones(self, b.dir)
			}
			return BristleconeAction{Stage: BristleconeShed, Hazards: b.pineconesAt(now)}
		case BristleconeDizzy:
			end := b.start + BristleconeDizzyTime
			if now < end {
				return BristleconeAction{Stage: BristleconeDizzy}
			}
			b.enter(BristleconeRollWindUp, end)
		}
	}
}

// Blocked tells the script that the Move of the last Step was cut short by a
// wall or the map's edge: the Bristlecone has bumped it. A roll stops there
// and sheds its pinecones from now; in the step that already ended the roll
// on its own the shed keeps its start. It returns what the Bristlecone does
// for the rest of that step.
func (b *BristleconeScript) Blocked() BristleconeAction {
	if b.stage == BristleconeRoll {
		b.enter(BristleconeShed, b.clock())
	}
	return BristleconeAction{Stage: b.stage}
}

// Vulnerable reports whether the Bristlecone can be hit: only while it is
// dizzy.
func (b *BristleconeScript) Vulnerable() bool {
	return b.stage == BristleconeDizzy
}

// Wake ends a dizzy spell early, as a landed hit does: the roll wind-up
// starts now and lasts its full time. In any other stage it does nothing.
func (b *BristleconeScript) Wake() {
	if b.stage == BristleconeDizzy {
		b.enter(BristleconeRollWindUp, b.clock())
	}
}

// enter starts stage at clock time start and clears the per-stage state.
func (b *BristleconeScript) enter(stage BristleconeStage, start time.Duration) {
	b.stage, b.start = stage, start
	switch stage {
	case BristleconeRollWindUp:
		b.dirLocked = false
	case BristleconeRoll:
		b.covered = 0
	case BristleconeShed:
		b.pinecones = nil
	}
}

// shedPinecones returns the BristleconeShedCount pinecones a Bristlecone at
// self, having just rolled along rollDir, sheds: fanned evenly back across
// the direction it came from, so they scatter away from the wall it bumped.
// They fly out from the body, at the centre of the Bristlecone's sprite box,
// not from its feet.
func shedPinecones(self, rollDir geom.Vec) []bristleconePinecone {
	from := geom.Vec{X: self.X, Y: self.Y - BristleconeSize/2}
	back := rollDir.Scale(-1)
	angle := math.Atan2(back.Y, back.X)
	const spread = math.Pi / 3 // 60 degrees between the outer two pinecones
	cones := make([]bristleconePinecone, BristleconeShedCount)
	for i := range cones {
		offset := spread * (float64(i)/float64(BristleconeShedCount-1) - 0.5)
		a := angle + offset
		cones[i] = bristleconePinecone{from: from, dir: geom.Vec{X: math.Cos(a), Y: math.Sin(a)}}
	}
	return cones
}

// pineconesAt returns the hurt boxes of the pinecones in flight at clock time
// now.
func (b *BristleconeScript) pineconesAt(now time.Duration) []geom.Rect {
	const h = BristleconeShedSize / 2
	flown := now - b.start
	if flown < 0 {
		flown = 0
	}
	var boxes []geom.Rect
	for _, p := range b.pinecones {
		c := p.from.Add(p.dir.Scale(b.shedSpeed * flown.Seconds()))
		boxes = append(boxes, geom.Rect{
			Min: geom.Vec{X: c.X - h, Y: c.Y - h},
			Max: geom.Vec{X: c.X + h, Y: c.Y + h},
		})
	}
	return boxes
}
