package combat

import (
	"fmt"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The Cranky Crab's numbers (the Shell Grotto boss). Like the Grub and the
// Bristlecone it is a boss, so it is code rather than an enemies.json entry.
// Stage times are tuning values for the playtests; they are the same on
// every preset.
const (
	// CrabSize is the width and height, in world pixels, of the Crab's
	// sprite box. The box's bottom centre is the Crab's position.
	CrabSize = 48.0
	// CrabStars is how many stars the Crab's health row starts with; each
	// hit while it is tired takes one.
	CrabStars = 5
	// CrabNoticeRange is how near, in world pixels, the critter must come
	// before the Crab starts its script. Once started, the script loops.
	CrabNoticeRange = 96.0

	// CrabScuttleWindUpTime is how long the Crab clacks its claws before a
	// scuttle.
	CrabScuttleWindUpTime = time.Second
	// CrabScuttleSpeed is how fast, in world pixels per second, the Crab
	// scuttles on Explorer.
	CrabScuttleSpeed = 80.0
	// CrabScuttleSpeedLittle is how fast it scuttles on Little Explorer.
	CrabScuttleSpeedLittle = 50.0
	// CrabScuttleMax is the longest a scuttle lasts when no wall stops it
	// first.
	CrabScuttleMax = 1500 * time.Millisecond

	// CrabBubbleWindUpTime is how long the Crab puffs up before spitting
	// bubbles.
	CrabBubbleWindUpTime = time.Second
	// CrabBubbles is how many bubbles one spit sends.
	CrabBubbles = 3
	// CrabBubbleEvery is the time between one bubble's launch and the next.
	CrabBubbleEvery = 500 * time.Millisecond
	// CrabBubbleSpeed is how fast, in world pixels per second, a bubble
	// travels on Explorer: slow, well below the critter's walk, so a child
	// can step aside.
	CrabBubbleSpeed = 45.0
	// CrabBubbleSpeedLittle is how fast a bubble travels on Little Explorer.
	CrabBubbleSpeedLittle = 30.0
	// CrabBubbleFlight is how long a bubble flies before it vanishes. It is
	// the same on every preset, so the spit lasts as long on Little
	// Explorer.
	CrabBubbleFlight = 3 * time.Second
	// CrabBubbleSize is the width and height, in world pixels, of the box a
	// bubble hurts with.
	CrabBubbleSize = 14.0

	// CrabTiredTime is how long the Crab stays tired after a spit: the only
	// stage in which it takes hits.
	CrabTiredTime = 3 * time.Second
)

// CrabStage is where the Crab is in its phase script.
type CrabStage int

// The Crab's stages. After CrabIdle they loop in this order.
const (
	// CrabIdle waits until the critter comes within CrabNoticeRange.
	CrabIdle CrabStage = iota
	// CrabScuttleWindUp is the telegraph before a scuttle; nothing hurts.
	CrabScuttleWindUp
	// CrabScuttle charges sideways in a straight line; its body hurts.
	CrabScuttle
	// CrabBubbleWindUp is the telegraph before a bubble spit; nothing hurts.
	CrabBubbleWindUp
	// CrabBubbleSpit sends bubbles; only the bubbles hurt.
	CrabBubbleSpit
	// CrabTired is the worn-out pause; nothing hurts and the Crab can be
	// hit.
	CrabTired
)

// String returns the stage's name.
func (s CrabStage) String() string {
	switch s {
	case CrabIdle:
		return "CrabIdle"
	case CrabScuttleWindUp:
		return "CrabScuttleWindUp"
	case CrabScuttle:
		return "CrabScuttle"
	case CrabBubbleWindUp:
		return "CrabBubbleWindUp"
	case CrabBubbleSpit:
		return "CrabBubbleSpit"
	case CrabTired:
		return "CrabTired"
	}
	return fmt.Sprintf("CrabStage(%d)", int(s))
}

// CrabAction is what the Crab does during one step.
type CrabAction struct {
	// Stage is the stage the Crab is in for this step.
	Stage CrabStage
	// Move is the displacement, in world pixels, the Crab wants this step.
	// It is only ever non-zero in CrabScuttle, and then only along X: the
	// Crab scuttles sideways, never up or down.
	Move geom.Vec
	// Hazards are the boxes that hurt the critter this step: the Crab's
	// body in CrabScuttle, the bubbles in flight in CrabBubbleSpit, none
	// otherwise.
	Hazards []geom.Rect
}

// CrabBox returns the sprite box of the Crab standing at pos: CrabSize
// square with pos at its bottom centre.
func CrabBox(pos geom.Vec) geom.Rect {
	return geom.Rect{
		Min: geom.Vec{X: pos.X - CrabSize/2, Y: pos.Y - CrabSize},
		Max: geom.Vec{X: pos.X + CrabSize/2, Y: pos.Y},
	}
}

// crabBubble is one bubble of the current spit.
type crabBubble struct {
	launch time.Duration // clock time it left the Crab
	from   geom.Vec      // centre of the Crab's sprite box at launch
	dir    geom.Vec      // unit direction toward the critter at launch
}

// CrabScript is the Cranky Crab's phase script: idle until the critter is
// near, then forever scuttle wind-up, scuttle, bubble wind-up, bubble spit
// and tired. Every stage ends at an exact clock time, so the script plays
// the same however coarse the steps are.
//
// Unlike the Grub's roll or the Bristlecone's, the scuttle only ever moves
// along the X axis: see dir in enter. A scuttle aimed straight at the
// critter would let the Crab walk out of its room through any doorway on
// its row, however far off; locking it sideways means the only way to leave
// the room along X is through a gap in that same row, so placing the Crab
// off the row that holds a doorway (see the entity's CrankyCrab) makes the
// room's side walls a guarantee, not a tuning number.
type CrabScript struct {
	clock        Clock
	scuttleSpeed float64
	bubbleSpeed  float64

	stage     CrabStage
	start     time.Duration // clock time the current stage began
	dir       geom.Vec      // unit direction of the current scuttle, X only
	dirLocked bool          // whether dir was picked for the current scuttle
	covered   float64       // distance scuttled so far in the current scuttle
	bubbles   []crabBubble  // bubbles launched so far in the current spit
}

// NewCrab returns the Crab's phase script reading game time from clock. On
// PresetLittleExplorer the scuttle and the bubbles are slower; every stage
// time is the same on both presets.
func NewCrab(clock Clock, preset Preset) *CrabScript {
	c := &CrabScript{clock: clock, scuttleSpeed: CrabScuttleSpeed, bubbleSpeed: CrabBubbleSpeed}
	if preset == PresetLittleExplorer {
		c.scuttleSpeed, c.bubbleSpeed = CrabScuttleSpeedLittle, CrabBubbleSpeedLittle
	}
	return c
}

// Step reads the clock and returns what the Crab standing at self does this
// step toward the critter at target. Both positions are bottom-centre
// points in world pixels.
//
// The scuttle's direction is picked toward the critter's side when its
// wind-up starts (or, after Wake, at the first Step of the wind-up) and
// never changes for that scuttle: right when the critter is to the right or
// exactly level, left otherwise. A scuttle covers its speed times the time
// scuttled, measured from the scuttle's start, and the step in which it
// reaches CrabScuttleMax still reports CrabScuttle. Each bubble is aimed at
// the critter in the step it is launched in, and placed from the time since
// its launch; it vanishes once it has flown CrabBubbleFlight, and the spit
// ends when the last one does.
func (c *CrabScript) Step(self, target geom.Vec) CrabAction {
	now := c.clock()

	for {
		switch c.stage {
		case CrabIdle:
			if target.Sub(self).Len() > CrabNoticeRange {
				return CrabAction{Stage: CrabIdle}
			}
			c.enter(CrabScuttleWindUp, now)
		case CrabScuttleWindUp:
			if !c.dirLocked {
				c.dir, c.dirLocked = scuttleDir(self, target), true
			}
			end := c.start + CrabScuttleWindUpTime
			if now < end {
				return CrabAction{Stage: CrabScuttleWindUp}
			}
			c.enter(CrabScuttle, end)
		case CrabScuttle:
			end := c.start + CrabScuttleMax
			total := c.scuttleSpeed * (min(now, end) - c.start).Seconds()
			move := c.dir.Scale(total - c.covered)
			c.covered = total
			hazard := HurtBox(CrabBox(self))
			if now >= end {
				c.enter(CrabBubbleWindUp, end)
			}
			return CrabAction{Stage: CrabScuttle, Move: move, Hazards: []geom.Rect{hazard}}
		case CrabBubbleWindUp:
			end := c.start + CrabBubbleWindUpTime
			if now < end {
				return CrabAction{Stage: CrabBubbleWindUp}
			}
			c.enter(CrabBubbleSpit, end)
		case CrabBubbleSpit:
			end := c.start + time.Duration(CrabBubbles-1)*CrabBubbleEvery + CrabBubbleFlight
			if now >= end {
				c.enter(CrabTired, end)
				continue
			}
			for len(c.bubbles) < CrabBubbles {
				launch := c.start + time.Duration(len(c.bubbles))*CrabBubbleEvery
				if now < launch {
					break
				}
				from := geom.Vec{X: self.X, Y: self.Y - CrabSize/2}
				c.bubbles = append(c.bubbles, crabBubble{launch: launch, from: from, dir: target.Sub(from).Normalized()})
			}
			return CrabAction{Stage: CrabBubbleSpit, Hazards: c.bubblesAt(now)}
		case CrabTired:
			end := c.start + CrabTiredTime
			if now < end {
				return CrabAction{Stage: CrabTired}
			}
			c.enter(CrabScuttleWindUp, end)
		}
	}
}

// Blocked tells the script that the Move of the last Step was cut short by a
// wall or the map's edge: the Crab has bumped it. A scuttle stops there and
// the bubble wind-up starts now; in the step that already ended the scuttle
// on its own the wind-up keeps its start. It returns what the Crab does for
// the rest of that step.
func (c *CrabScript) Blocked() CrabAction {
	if c.stage == CrabScuttle {
		c.enter(CrabBubbleWindUp, c.clock())
	}
	return CrabAction{Stage: c.stage}
}

// Vulnerable reports whether the Crab can be hit: only while it is tired.
func (c *CrabScript) Vulnerable() bool {
	return c.stage == CrabTired
}

// Wake ends a tired spell early, as a landed hit does: the scuttle wind-up
// starts now and lasts its full time. In any other stage it does nothing.
func (c *CrabScript) Wake() {
	if c.stage == CrabTired {
		c.enter(CrabScuttleWindUp, c.clock())
	}
}

// enter starts stage at clock time start and clears the per-stage state.
func (c *CrabScript) enter(stage CrabStage, start time.Duration) {
	c.stage, c.start = stage, start
	switch stage {
	case CrabScuttleWindUp:
		c.dirLocked = false
	case CrabScuttle:
		c.covered = 0
	case CrabBubbleSpit:
		c.bubbles = c.bubbles[:0]
	}
}

// scuttleDir returns the unit direction, along X only, a scuttle from self
// toward target goes: right when target is to the right of self or exactly
// level, left otherwise.
func scuttleDir(self, target geom.Vec) geom.Vec {
	if target.X < self.X {
		return geom.Vec{X: -1}
	}
	return geom.Vec{X: 1}
}

// bubblesAt returns the hurt boxes of the bubbles in flight at clock time
// now, in launch order.
func (c *CrabScript) bubblesAt(now time.Duration) []geom.Rect {
	const h = CrabBubbleSize / 2
	var boxes []geom.Rect
	for _, b := range c.bubbles {
		flown := now - b.launch
		if flown >= CrabBubbleFlight {
			continue
		}
		p := b.from.Add(b.dir.Scale(c.bubbleSpeed * flown.Seconds()))
		boxes = append(boxes, geom.Rect{
			Min: geom.Vec{X: p.X - h, Y: p.Y - h},
			Max: geom.Vec{X: p.X + h, Y: p.Y + h},
		})
	}
	return boxes
}
