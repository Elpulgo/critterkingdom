package entity

import (
	"math"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// bristleconeFeetHalfWidth and bristleconeFeetHeight size the
	// Bristlecone's collision box against walls, with its bottom centre at
	// Pos: the lower middle of its 48 px sprite, so its body may overlap a
	// wall's top a little but a roll stops where it visibly bumps into one.
	bristleconeFeetHalfWidth = 18.0
	bristleconeFeetHeight    = 18.0

	// bristleconeRollProgress is the least fraction of a roll step's wanted
	// distance, measured along the roll's own direction, that must still get
	// made for the step to count as unblocked on that measure alone. See
	// rollBlocked for the other measure, which catches a wall taken mostly
	// head-on even when this fraction is still cleared.
	bristleconeRollProgress = 0.5

	// bristleconeAxisSlack is how much shorter, in world pixels, a step's
	// move may come out on one axis than it wanted and still count as not
	// clamped on that axis: a tolerance for floating-point roundoff, not a
	// game-feel number.
	bristleconeAxisSlack = 1e-6
)

// Bristlecone is the Bramble Thicket boss, in the world: where it stands, its
// row of stars, its phase script, and the ending in which it gets hungry and
// is fed into a friend. It only takes hits while it is dizzy.
type Bristlecone struct {
	// Pos is where the Bristlecone's feet touch the ground, in world pixels.
	Pos geom.Vec
	// Walls, when non-nil, constrains its roll against solid scenery.
	Walls Walls

	script *combat.BristleconeScript // nil once hungry or a friend from the start
	stars  int
	action combat.BristleconeAction // what the Bristlecone did in the last Update
	hungry bool
	friend bool
}

// NewBristlecone returns a Bristlecone standing at pos with all
// combat.BristleconeStars stars, running its phase script on clock. On
// combat.PresetLittleExplorer its roll and pinecones are slower; its stars
// and stage times are the same.
func NewBristlecone(pos geom.Vec, clock combat.Clock, preset combat.Preset) *Bristlecone {
	return &Bristlecone{Pos: pos, script: combat.NewBristlecone(clock, preset), stars: combat.BristleconeStars}
}

// NewHungryBristlecone returns a Bristlecone standing at pos that is already
// hungry, with no stars left, waiting to be fed. It never moves or hurts. It
// takes the game clock like NewBristlecone but has no script to run on it.
func NewHungryBristlecone(pos geom.Vec, _ combat.Clock) *Bristlecone {
	return &Bristlecone{Pos: pos, hungry: true}
}

// NewFriendBristlecone returns a Bristlecone standing at pos that is already
// a friend: no stars, no script, nothing that hurts, and it cannot be hit or
// fed. It takes the game clock like NewBristlecone but has no script to run
// on it.
func NewFriendBristlecone(pos geom.Vec, _ combat.Clock) *Bristlecone {
	return &Bristlecone{Pos: pos, friend: true}
}

// Position returns where the Bristlecone's feet touch the ground: the same
// point as the public Pos field, as a method so the world package's boss
// registry can move any boss without knowing it is a Bristlecone.
func (b *Bristlecone) Position() geom.Vec {
	return b.Pos
}

// SetWalls sets the walls the Bristlecone's roll slides along: the same
// field as the public Walls, as a method for the same reason as Position.
func (b *Bristlecone) SetWalls(w Walls) {
	b.Walls = w
}

// Stars returns how many stars the Bristlecone has left in its row.
func (b *Bristlecone) Stars() int {
	return b.stars
}

// Hungry reports whether the Bristlecone has lost its last star and is
// waiting for a berry.
func (b *Bristlecone) Hungry() bool {
	return b.hungry
}

// Friend reports whether the Bristlecone has been fed and is a friend.
func (b *Bristlecone) Friend() bool {
	return b.friend
}

// Stage returns the stage of the Bristlecone's phase script in the last
// Update. A hungry Bristlecone or a friend is BristleconeIdle.
func (b *Bristlecone) Stage() combat.BristleconeStage {
	return b.action.Stage
}

// Hazards returns the boxes that hurt the critter after the last Update: the
// rolling body or the pinecones in flight. A hungry Bristlecone or a friend
// has none.
func (b *Bristlecone) Hazards() []geom.Rect {
	return b.action.Hazards
}

// Box returns the Bristlecone's combat.BristleconeSize square sprite box,
// with its bottom centre at Pos.
func (b *Bristlecone) Box() geom.Rect {
	return combat.BristleconeBox(b.Pos)
}

// HurtBox returns the part of the Bristlecone that a swing must touch to hit
// it.
func (b *Bristlecone) HurtBox() geom.Rect {
	return combat.HurtBox(b.Box())
}

// feetBox is the Bristlecone's collision box against walls, with its bottom
// centre at Pos.
func (b *Bristlecone) feetBox() geom.Rect {
	return geom.Rect{
		Min: geom.Vec{X: b.Pos.X - bristleconeFeetHalfWidth, Y: b.Pos.Y - bristleconeFeetHeight},
		Max: geom.Vec{X: b.Pos.X + bristleconeFeetHalfWidth, Y: b.Pos.Y},
	}
}

// Hit lands a hit on the Bristlecone and returns true only while it is
// dizzy: then it loses exactly one star, whatever the damage. A hit that
// leaves stars ends the dizzy spell, so the script winds up its next roll
// and no second hit lands until the next dizzy spell; the hit that takes the
// last star makes it hungry instead. It does nothing and returns false in
// every other stage, when hungry, when a friend, and when damage is not
// positive.
func (b *Bristlecone) Hit(damage int) bool {
	if damage <= 0 || b.hungry || b.friend || b.script == nil || !b.script.Vulnerable() {
		return false
	}
	b.stars--
	if b.stars > 0 {
		b.script.Wake()
		return true
	}
	b.stars = 0
	b.hungry = true
	b.script = nil
	b.action = combat.BristleconeAction{}
	return true
}

// Feed gives a hungry Bristlecone its berry: it stops being hungry, becomes
// a friend and Feed returns true. It does nothing and returns false when the
// Bristlecone is not hungry, so it befriends only once.
func (b *Bristlecone) Feed() bool {
	if !b.hungry {
		return false
	}
	b.hungry, b.friend = false, true
	return true
}

// Update steps the Bristlecone's phase script toward the critter at target
// and moves it. The move slides along Walls and the Bristlecone's feet never
// leave area; when a wall or area cuts a roll short enough to count as
// blocked (see rollBlocked), the script is told, so the roll stops there and
// sheds its pinecones. A hungry Bristlecone or a friend does nothing.
func (b *Bristlecone) Update(target geom.Vec, area geom.Rect) {
	if b.script == nil {
		return
	}
	b.action = b.script.Step(b.Pos, target)
	move := b.action.Move
	next := area.Clamp(b.Pos.Add(move))
	if b.Walls != nil {
		next = b.Pos.Add(b.Walls.Slide(b.feetBox(), next.Sub(b.Pos)))
	}
	if rollBlocked(move, next.Sub(b.Pos)) {
		b.action = b.script.Blocked()
	}
	b.Pos = next
}

// rollBlocked reports whether made, the move actually achieved this step,
// counts as a genuine stop against a wall or the map's edge, rather than a
// wall the Bristlecone is sliding along. Two measures decide it, either of
// which is enough:
//
//   - the axis a wall clamped carries the larger share of wanted: a wall hit
//     head-on, or a roll aimed more than 45 degrees into it, so even a small
//     shortfall on that axis is the roll losing its main direction, not a
//     sliver of sideways drift.
//   - progress along wanted's own direction falls below
//     bristleconeRollProgress of wanted's length: a corner, or a step that
//     barely moves at all, whichever axis is to blame.
//
// Once the Bristlecone sits flush against a wall, a roll aimed mostly along
// it only ever has the small into-wall component clamped; that axis carries
// the smaller share of wanted and the projected progress stays high, so the
// roll slides on rather than bumping.
func rollBlocked(wanted, made geom.Vec) bool {
	length := wanted.Len()
	if length == 0 {
		return false
	}
	dir := wanted.Normalized()
	progress := made.X*dir.X + made.Y*dir.Y
	if progress < length*bristleconeRollProgress {
		return true
	}

	clampedX := axisClamped(wanted.X, made.X)
	clampedY := axisClamped(wanted.Y, made.Y)
	switch {
	case clampedX && !clampedY:
		return math.Abs(wanted.X) > math.Abs(wanted.Y)
	case clampedY && !clampedX:
		return math.Abs(wanted.Y) > math.Abs(wanted.X)
	default:
		return false
	}
}

// axisClamped reports whether a wall or the map's edge shortened made below
// what was wanted on a single axis, beyond floating-point roundoff.
func axisClamped(wantedAxis, madeAxis float64) bool {
	return math.Abs(madeAxis) < math.Abs(wantedAxis)-bristleconeAxisSlack
}
