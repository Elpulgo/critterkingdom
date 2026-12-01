package entity

import (
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// crabFeetHalfWidth and crabFeetHeight size the Crab's collision box
	// against walls, with its bottom centre at Pos: the lower middle of its
	// 48 px sprite, so its body may overlap a wall's top a little but a
	// scuttle stops where it visibly bumps into one.
	crabFeetHalfWidth = 20.0
	crabFeetHeight    = 20.0
)

// CrankyCrab is the Shell Grotto boss, in the world: where it stands, its
// row of stars, its phase script, and the ending in which it gets hungry and
// is fed into a friend. It only takes hits while it is tired.
type CrankyCrab struct {
	// Pos is where the Crab's feet touch the ground, in world pixels.
	Pos geom.Vec
	// Walls, when non-nil, constrains its scuttle against solid scenery.
	Walls Walls

	script *combat.CrabScript // nil once hungry or a friend from the start
	stars  int
	action combat.CrabAction // what the Crab did in the last Update
	hungry bool
	friend bool
}

// NewCrankyCrab returns a Crab standing at pos with all combat.CrabStars
// stars, running its phase script on clock. On combat.PresetLittleExplorer
// its scuttle and bubbles are slower; its stars and stage times are the
// same.
func NewCrankyCrab(pos geom.Vec, clock combat.Clock, preset combat.Preset) *CrankyCrab {
	return &CrankyCrab{Pos: pos, script: combat.NewCrab(clock, preset), stars: combat.CrabStars}
}

// NewHungryCrankyCrab returns a Crab standing at pos that is already hungry,
// with no stars left, waiting to be fed. It never moves or hurts. It takes
// the game clock like NewCrankyCrab but has no script to run on it.
func NewHungryCrankyCrab(pos geom.Vec, _ combat.Clock) *CrankyCrab {
	return &CrankyCrab{Pos: pos, hungry: true}
}

// NewFriendCrankyCrab returns a Crab standing at pos that is already a
// friend: no stars, no script, nothing that hurts, and it cannot be hit or
// fed. It takes the game clock like NewCrankyCrab but has no script to run
// on it.
func NewFriendCrankyCrab(pos geom.Vec, _ combat.Clock) *CrankyCrab {
	return &CrankyCrab{Pos: pos, friend: true}
}

// Position returns where the Crab's feet touch the ground: the same point
// as the public Pos field, as a method so the world package's boss registry
// can move any boss without knowing it is a CrankyCrab.
func (c *CrankyCrab) Position() geom.Vec {
	return c.Pos
}

// SetWalls sets the walls the Crab's scuttle slides along: the same field as
// the public Walls, as a method for the same reason as Position.
func (c *CrankyCrab) SetWalls(w Walls) {
	c.Walls = w
}

// Stars returns how many stars the Crab has left in its row.
func (c *CrankyCrab) Stars() int {
	return c.stars
}

// Hungry reports whether the Crab has lost its last star and is waiting for
// a berry.
func (c *CrankyCrab) Hungry() bool {
	return c.hungry
}

// Friend reports whether the Crab has been fed and is a friend.
func (c *CrankyCrab) Friend() bool {
	return c.friend
}

// Stage returns the stage of the Crab's phase script in the last Update. A
// hungry Crab or a friend is CrabIdle.
func (c *CrankyCrab) Stage() combat.CrabStage {
	return c.action.Stage
}

// Hazards returns the boxes that hurt the critter after the last Update: the
// scuttling body or the bubbles in flight. A hungry Crab or a friend has
// none.
func (c *CrankyCrab) Hazards() []geom.Rect {
	return c.action.Hazards
}

// Box returns the Crab's combat.CrabSize square sprite box, with its bottom
// centre at Pos.
func (c *CrankyCrab) Box() geom.Rect {
	return combat.CrabBox(c.Pos)
}

// HurtBox returns the part of the Crab that a swing must touch to hit it.
func (c *CrankyCrab) HurtBox() geom.Rect {
	return combat.HurtBox(c.Box())
}

// feetBox is the Crab's collision box against walls, with its bottom centre
// at Pos.
func (c *CrankyCrab) feetBox() geom.Rect {
	return geom.Rect{
		Min: geom.Vec{X: c.Pos.X - crabFeetHalfWidth, Y: c.Pos.Y - crabFeetHeight},
		Max: geom.Vec{X: c.Pos.X + crabFeetHalfWidth, Y: c.Pos.Y},
	}
}

// Hit lands a hit on the Crab and returns true only while it is tired: then
// it loses exactly one star, whatever the damage. A hit that leaves stars
// ends the tired spell, so the script winds up its next scuttle and no
// second hit lands until the next tired spell; the hit that takes the last
// star makes it hungry instead. It does nothing and returns false in every
// other stage, when hungry, when a friend, and when damage is not positive.
func (c *CrankyCrab) Hit(damage int) bool {
	if damage <= 0 || c.hungry || c.friend || c.script == nil || !c.script.Vulnerable() {
		return false
	}
	c.stars--
	if c.stars > 0 {
		c.script.Wake()
		return true
	}
	c.stars = 0
	c.hungry = true
	c.script = nil
	c.action = combat.CrabAction{}
	return true
}

// Feed gives a hungry Crab its berry: it stops being hungry, becomes a
// friend and Feed returns true. It does nothing and returns false when the
// Crab is not hungry, so it befriends only once.
func (c *CrankyCrab) Feed() bool {
	if !c.hungry {
		return false
	}
	c.hungry, c.friend = false, true
	return true
}

// Update steps the Crab's phase script toward the critter at target and
// moves it. The move slides along Walls and the Crab's feet never leave
// area; when a wall or area cuts a scuttle short, the script is told, so the
// scuttle stops there and the bubble wind-up starts. A hungry Crab or a
// friend does nothing.
//
// Unlike the Bristlecone's roll, a scuttle only ever wants to move along X
// (see combat.CrabScript): cutShort's plain length comparison is enough to
// catch a wall or the map's edge cutting it short, with no angled-wall case
// to tell apart from a slide, because there is nothing to slide along on an
// axis-locked move. That is also what keeps the Crab in its room: it is
// placed off the row any doorway sits on (see the Shell Grotto map), so a
// move that can only ever change X can never drift onto that row to find a
// gap, however far a scuttle reaches or however near the critter gets.
func (c *CrankyCrab) Update(target geom.Vec, area geom.Rect) {
	if c.script == nil {
		return
	}
	c.action = c.script.Step(c.Pos, target)
	move := c.action.Move
	next := area.Clamp(c.Pos.Add(move))
	if c.Walls != nil {
		next = c.Pos.Add(c.Walls.Slide(c.feetBox(), next.Sub(c.Pos)))
	}
	if cutShort(move, next.Sub(c.Pos)) {
		c.action = c.script.Blocked()
	}
	c.Pos = next
}
