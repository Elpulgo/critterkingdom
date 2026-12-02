package entity

import (
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// queenFeetHalfWidth and queenFeetHeight size the Queen's collision box
	// against walls, with its bottom centre at Pos: the lower middle of its
	// 48 px sprite, the same proportion as the Crab's, so her body may
	// overlap a wall's top a little but a pass stops where it visibly bumps
	// into one.
	queenFeetHalfWidth = 20.0
	queenFeetHeight    = 20.0
)

// QueenGrumblebee is the tree_roots boss, in the world: where she stands, her
// row of stars, her phase script, and the ending in which she gets hungry
// and is fed into a friend. She only takes hits while she rests on her root
// knot.
type QueenGrumblebee struct {
	// Pos is where the Queen's feet touch the ground, in world pixels.
	Pos geom.Vec
	// Walls, when non-nil, constrains her flight against solid scenery.
	Walls Walls

	script *combat.QueenScript // nil once hungry or a friend from the start
	stars  int
	action combat.QueenAction // what the Queen did in the last Update
	hungry bool
	friend bool
}

// NewQueenGrumblebee returns a Queen standing at pos with all
// combat.QueenStars stars, running her phase script on clock. On
// combat.PresetLittleExplorer her flight and blobs are slower; her stars and
// stage times are the same.
func NewQueenGrumblebee(pos geom.Vec, clock combat.Clock, preset combat.Preset) *QueenGrumblebee {
	return &QueenGrumblebee{Pos: pos, script: combat.NewQueen(clock, preset), stars: combat.QueenStars}
}

// NewHungryQueenGrumblebee returns a Queen standing at pos that is already
// hungry, with no stars left, waiting to be fed. She never moves or hurts.
// It takes the game clock like NewQueenGrumblebee but has no script to run
// on it.
func NewHungryQueenGrumblebee(pos geom.Vec, _ combat.Clock) *QueenGrumblebee {
	return &QueenGrumblebee{Pos: pos, hungry: true}
}

// NewFriendQueenGrumblebee returns a Queen standing at pos that is already a
// friend: no stars, no script, nothing that hurts, and she cannot be hit or
// fed. It takes the game clock like NewQueenGrumblebee but has no script to
// run on it.
func NewFriendQueenGrumblebee(pos geom.Vec, _ combat.Clock) *QueenGrumblebee {
	return &QueenGrumblebee{Pos: pos, friend: true}
}

// Position returns where the Queen's feet touch the ground: the same point
// as the public Pos field, as a method so the world package's boss registry
// can move any boss without knowing it is a QueenGrumblebee.
func (q *QueenGrumblebee) Position() geom.Vec {
	return q.Pos
}

// SetWalls sets the walls the Queen's flight slides along: the same field as
// the public Walls, as a method for the same reason as Position.
func (q *QueenGrumblebee) SetWalls(w Walls) {
	q.Walls = w
}

// Stars returns how many stars the Queen has left in her row.
func (q *QueenGrumblebee) Stars() int {
	return q.stars
}

// Hungry reports whether the Queen has lost her last star and is waiting for
// a berry.
func (q *QueenGrumblebee) Hungry() bool {
	return q.hungry
}

// Friend reports whether the Queen has been fed and is a friend.
func (q *QueenGrumblebee) Friend() bool {
	return q.friend
}

// Stage returns the stage of the Queen's phase script in the last Update. A
// hungry Queen or a friend is QueenIdle.
func (q *QueenGrumblebee) Stage() combat.QueenStage {
	return q.action.Stage
}

// Hazards returns the boxes that hurt the critter after the last Update: her
// flying body or the honey-blobs in flight. A hungry Queen or a friend has
// none.
func (q *QueenGrumblebee) Hazards() []geom.Rect {
	return q.action.Hazards
}

// Box returns the Queen's combat.QueenSize square sprite box, with its
// bottom centre at Pos.
func (q *QueenGrumblebee) Box() geom.Rect {
	return combat.QueenBox(q.Pos)
}

// HurtBox returns the part of the Queen that a swing must touch to hit her.
func (q *QueenGrumblebee) HurtBox() geom.Rect {
	return combat.HurtBox(q.Box())
}

// feetBox is the Queen's collision box against walls, with its bottom centre
// at Pos.
func (q *QueenGrumblebee) feetBox() geom.Rect {
	return geom.Rect{
		Min: geom.Vec{X: q.Pos.X - queenFeetHalfWidth, Y: q.Pos.Y - queenFeetHeight},
		Max: geom.Vec{X: q.Pos.X + queenFeetHalfWidth, Y: q.Pos.Y},
	}
}

// Hit lands a hit on the Queen and returns true only while she rests on her
// root knot: then she loses exactly one star, whatever the damage. A hit
// that leaves stars ends the rest, so the script winds up her next pass and
// no second hit lands until the next rest; the hit that takes the last star
// makes her hungry instead. It does nothing and returns false in every
// other stage, when hungry, when a friend, and when damage is not positive.
func (q *QueenGrumblebee) Hit(damage int) bool {
	if damage <= 0 || q.hungry || q.friend || q.script == nil || !q.script.Vulnerable() {
		return false
	}
	q.stars--
	if q.stars > 0 {
		q.script.Wake()
		return true
	}
	q.stars = 0
	q.hungry = true
	q.script = nil
	q.action = combat.QueenAction{}
	return true
}

// Feed gives a hungry Queen her berry: she stops being hungry, becomes a
// friend and Feed returns true. It does nothing and returns false when the
// Queen is not hungry, so she befriends only once.
func (q *QueenGrumblebee) Feed() bool {
	if !q.hungry {
		return false
	}
	q.hungry, q.friend = false, true
	return true
}

// Update steps the Queen's phase script toward the critter at target and
// moves her. The move slides along Walls and her feet never leave area; when
// a wall or area cuts a pass short, the script is told, so the pass stops
// there and the spit wind-up starts. A hungry Queen or a friend does
// nothing.
func (q *QueenGrumblebee) Update(target geom.Vec, area geom.Rect) {
	if q.script == nil {
		return
	}
	q.action = q.script.Step(q.Pos, target)
	move := q.action.Move
	next := area.Clamp(q.Pos.Add(move))
	if q.Walls != nil {
		next = q.Pos.Add(q.Walls.Slide(q.feetBox(), next.Sub(q.Pos)))
	}
	if cutShort(move, next.Sub(q.Pos)) {
		q.action = q.script.Blocked()
	}
	q.Pos = next
}
