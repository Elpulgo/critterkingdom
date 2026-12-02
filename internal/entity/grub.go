package entity

import (
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// grubFeetHalfWidth and grubFeetHeight size the Grub's 24 by 12 collision
	// box against walls, with its bottom centre at Pos: the lower middle of
	// its 32 px sprite, so its body may overlap a wall's top a little but a
	// roll stops where it visibly bumps into one.
	grubFeetHalfWidth = 12.0
	grubFeetHeight    = 12.0
)

// Grub is the Grumbling Grub, the boss, in the world: where it stands, its
// row of stars, its phase script, and the ending in which it gets hungry and
// is fed into a friend. It only takes hits while it sulks.
type Grub struct {
	// Pos is where the Grub's feet touch the ground, in world pixels.
	Pos geom.Vec
	// Walls, when non-nil, constrains its roll against solid scenery.
	Walls Walls

	script *combat.GrubScript // nil once hungry or a friend from the start
	stars  int
	action combat.GrubAction // what the Grub did in the last Update
	hungry bool
	friend bool
}

// NewGrub returns a Grub standing at pos with all combat.GrubStars stars,
// running its phase script on clock. On combat.PresetLittleExplorer its roll
// and blobs are slower; its stars and stage times are the same.
func NewGrub(pos geom.Vec, clock combat.Clock, preset combat.Preset) *Grub {
	return &Grub{Pos: pos, script: combat.NewGrub(clock, preset), stars: combat.GrubStars}
}

// NewHungryGrub returns a Grub standing at pos that is already hungry, with
// no stars left, waiting to be fed. It never moves or hurts. It takes the
// game clock like NewGrub but has no script to run on it.
func NewHungryGrub(pos geom.Vec, _ combat.Clock) *Grub {
	return &Grub{Pos: pos, hungry: true}
}

// NewFriendGrub returns a Grub standing at pos that is already a friend: no
// stars, no script, nothing that hurts, and it cannot be hit or fed. It takes
// the game clock like NewGrub but has no script to run on it.
func NewFriendGrub(pos geom.Vec, _ combat.Clock) *Grub {
	return &Grub{Pos: pos, friend: true}
}

// Position returns where the Grub's feet touch the ground: the same point
// as the public Pos field, as a method so the world package's boss registry
// can move any boss without knowing it is a Grub.
func (g *Grub) Position() geom.Vec {
	return g.Pos
}

// SetWalls sets the walls the Grub's roll slides along: the same field as
// the public Walls, as a method for the same reason as Position.
func (g *Grub) SetWalls(w Walls) {
	g.Walls = w
}

// Stars returns how many stars the Grub has left in its row.
func (g *Grub) Stars() int {
	return g.stars
}

// Hungry reports whether the Grub has lost its last star and is waiting for a
// berry.
func (g *Grub) Hungry() bool {
	return g.hungry
}

// Friend reports whether the Grub has been fed and is a friend.
func (g *Grub) Friend() bool {
	return g.friend
}

// Stage returns the stage of the Grub's phase script in the last Update. A
// hungry Grub or a friend is GrubIdle.
func (g *Grub) Stage() combat.GrubStage {
	return g.action.Stage
}

// Hazards returns the boxes that hurt the critter after the last Update: the
// rolling body or the blobs in flight. A hungry Grub or a friend has none.
func (g *Grub) Hazards() []geom.Rect {
	return g.action.Hazards
}

// Box returns the Grub's combat.GrubSize square sprite box, with its bottom
// centre at Pos.
func (g *Grub) Box() geom.Rect {
	return combat.GrubBox(g.Pos)
}

// HurtBox returns the part of the Grub that a swing must touch to hit it.
func (g *Grub) HurtBox() geom.Rect {
	return combat.HurtBox(g.Box())
}

// feetBox is the Grub's collision box against walls, with its bottom centre
// at Pos.
func (g *Grub) feetBox() geom.Rect {
	return geom.Rect{
		Min: geom.Vec{X: g.Pos.X - grubFeetHalfWidth, Y: g.Pos.Y - grubFeetHeight},
		Max: geom.Vec{X: g.Pos.X + grubFeetHalfWidth, Y: g.Pos.Y},
	}
}

// Hit lands a hit on the Grub and returns true only while it sulks: then it
// loses exactly one star, whatever the damage. A hit that leaves stars ends
// the sulk, so the script winds up its next roll and no second hit lands
// until the next sulk; the hit that takes the last star makes it hungry
// instead. It does nothing and returns false in every other stage, when
// hungry, when a friend, and when damage is not positive.
func (g *Grub) Hit(damage int) bool {
	if damage <= 0 || g.hungry || g.friend || g.script == nil || !g.script.Vulnerable() {
		return false
	}
	g.stars--
	if g.stars > 0 {
		g.script.Wake()
		return true
	}
	g.stars = 0
	g.hungry = true
	g.script = nil
	g.action = combat.GrubAction{}
	return true
}

// Feed gives a hungry Grub its berry: it stops being hungry, becomes a friend
// and Feed returns true. It does nothing and returns false when the Grub is
// not hungry, so it befriends only once.
func (g *Grub) Feed() bool {
	if !g.hungry {
		return false
	}
	g.hungry, g.friend = false, true
	return true
}

// Update steps the Grub's phase script toward the critter at target and
// moves it. The move slides along Walls and the Grub's feet never leave area;
// when a wall or area cuts a roll short, the script is told, so the roll
// stops there and the spit wind-up starts. A hungry Grub or a friend does
// nothing.
func (g *Grub) Update(target geom.Vec, area geom.Rect) {
	if g.script == nil {
		return
	}
	g.action = g.script.Step(g.Pos, target)
	move := g.action.Move
	next := area.Clamp(g.Pos.Add(move))
	if g.Walls != nil {
		next = g.Pos.Add(g.Walls.Slide(g.feetBox(), next.Sub(g.Pos)))
	}
	if cutShort(move, next.Sub(g.Pos)) {
		g.action = g.script.Blocked()
	}
	g.Pos = next
}
