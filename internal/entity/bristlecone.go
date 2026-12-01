package entity

import (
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
	// made for the step to count as unblocked. Once the Bristlecone sits
	// flush against a wall, a roll aimed mostly along it keeps almost all of
	// that projected distance (only the small into-wall sliver is clamped to
	// nothing), so it stays comfortably above this fraction and the roll
	// slides on; a roll stopped nearly head-on, or pinned in a corner, loses
	// far more than this and counts as blocked.
	bristleconeRollProgress = 0.9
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
// fell far enough short of wanted along wanted's own direction to count as a
// genuine stop, rather than a wall the Bristlecone is sliding along. Once it
// sits flush against a wall, a roll aimed mostly along that wall still wants
// a small step into it every tick; Slide clamps that sliver to nothing on
// the wall's axis but passes the rest, so made stays almost as long as
// wanted when projected back onto wanted's direction. Only a roll that is
// stopped near head-on, or pinned where both axes are blocked, loses more
// than bristleconeRollProgress of that projection, which is what should make
// it bump and shed.
func rollBlocked(wanted, made geom.Vec) bool {
	length := wanted.Len()
	if length == 0 {
		return false
	}
	dir := wanted.Normalized()
	progress := made.X*dir.X + made.Y*dir.Y
	return progress < length*bristleconeRollProgress
}
