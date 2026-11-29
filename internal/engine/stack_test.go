package engine_test

import (
	"slices"
	"strings"
	"testing"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// The room is a 6x4-tile map, 96x64 world pixels, with the critter starting
// at (24,40) facing down and the baker standing 20 px in front of it at
// (24,60), so a paw press talks to the baker.
const room = `{
	"orientation": "orthogonal", "infinite": false,
	"width": 6, "height": 4, "tilewidth": 128, "tileheight": 128,
	"properties": [{"name": "biome", "type": "string", "value": "village"}],
	"layers": [
		{"name": "collision", "type": "objectgroup", "objects": []},
		{"name": "objects", "type": "objectgroup", "objects": [
			{"id": 1, "name": "start", "type": "player_spawn", "x": 192, "y": 320, "point": true},
			{"id": 2, "type": "npc", "x": 192, "y": 480, "point": true,
				"properties": [{"name": "id", "type": "string", "value": "baker_badger"}]}
		]}
	]
}`

// roomView fits the whole room, so the camera stays at 0,0 and a pointer's
// view position is its world position.
var roomView = engine.View{Scale: 1, W: 96, H: 64}

func newRoomScene(t *testing.T) *world.Scene {
	t.Helper()
	s, err := world.NewScene(nil, func(string) (*world.Map, error) { return world.LoadMap([]byte(room)) }, "room")
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s
}

// tick is one tick at 60 ticks per second with the input in.
func tick(in engine.Input) engine.Frame {
	return engine.Frame{Input: in, View: roomView, DT: 1.0 / 60}
}

// critterState returns the lines of the scene's debug overlay that say where
// the critter stands, which way it faces, and where it walks to, if anywhere.
func critterState(s *world.Scene) []string {
	var got []string
	for _, l := range s.DebugLines() {
		if strings.HasPrefix(l, "critter ") || strings.HasPrefix(l, "walk to ") {
			got = append(got, l)
		}
	}
	return got
}

// tapToClose stands in for an overlay such as the dialogue box, which is
// built in another package on top of the stack: it closes on the first tap.
type tapToClose struct{ done bool }

func (o *tapToClose) Update(f engine.Frame) error {
	o.done = o.done || f.Input.Tap
	return nil
}
func (o *tapToClose) DrawWorld(engine.Canvas)         {}
func (o *tapToClose) DrawUI(*ebiten.Image, engine.UI) {}
func (o *tapToClose) Done() bool                      { return o.done }

func update(t *testing.T, s *engine.Stack, f engine.Frame) {
	t.Helper()
	if err := s.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

func TestStack_AnOverlayPausesTheWorldSoWalkingAndPawDoNothing(t *testing.T) {
	scene := newRoomScene(t)
	stack := engine.NewStack(scene)
	stack.Push(&tapToClose{})
	before := critterState(scene)

	walk := engine.Input{Move: geom.Vec{X: 1}, Pointing: true, Point: geom.Vec{X: 80, Y: 40}}
	paw := walk
	paw.Paw = true
	update(t, stack, tick(paw))
	for range 30 {
		update(t, stack, tick(walk))
	}

	if got := critterState(scene); !slices.Equal(got, before) {
		t.Errorf("critter after walking under the overlay = %q; want it to stand as before, %q", got, before)
	}
	if in, ok := scene.TakeInteraction(); ok {
		t.Errorf("paw under the overlay started an interaction with %q; want none", in.NPC)
	}
	if !stack.Overlaid() {
		t.Errorf("the overlay is gone without having finished")
	}
}

func TestStack_APressThatClosesAnOverlayDoesNotWalkTheCritterUntilPressedAgain(t *testing.T) {
	scene := newRoomScene(t)
	stack := engine.NewStack(scene)
	stack.Push(&tapToClose{})
	before := critterState(scene)
	there := geom.Vec{X: 80, Y: 40}

	// The press lands, closes the overlay and is held.
	update(t, stack, tick(engine.Input{Tap: true, Pointing: true, Point: there}))
	if stack.Overlaid() {
		t.Fatalf("the overlay is still up after the tap that closed it")
	}
	for range 30 {
		update(t, stack, tick(engine.Input{Pointing: true, Point: there}))
	}
	if got := critterState(scene); !slices.Equal(got, before) {
		t.Fatalf("critter while the closing press is held = %q; want it to stand as before, %q", got, before)
	}

	// Let go and press again: now the critter walks there.
	update(t, stack, tick(engine.Input{}))
	update(t, stack, tick(engine.Input{Tap: true, Pointing: true, Point: there}))
	if got := critterState(scene); slices.Equal(got, before) {
		t.Errorf("critter after a new press = %q; want it walking towards %v", got, there)
	}
}

// titleLike stands in for a base scene such as the title, which is built in
// another package: it is modal while modal is set, records whether it was
// updated, drawn, and whether it saw the pointer held, and calls onTap on a
// tap.
type titleLike struct {
	modal          bool
	onTap          func()
	updated, drawn int
	pointing       []bool
}

func (s *titleLike) Update(f engine.Frame) error {
	s.updated++
	s.pointing = append(s.pointing, f.Input.Pointing)
	if f.Input.Tap && s.onTap != nil {
		s.onTap()
	}
	return nil
}
func (s *titleLike) DrawWorld(engine.Canvas)         { s.drawn++ }
func (s *titleLike) DrawUI(*ebiten.Image, engine.UI) { s.drawn++ }
func (s *titleLike) Modal() bool                     { return s.modal }

func TestStack_SetBaseHandsUpdateAndDrawingToTheNewBaseOnlyAndDropsOverlays(t *testing.T) {
	old := &titleLike{}
	stack := engine.NewStack(old)
	overlay := &tapToClose{}
	stack.Push(overlay)
	next := &titleLike{}

	stack.SetBase(next)
	update(t, stack, tick(engine.Input{Tap: true}))
	stack.DrawWorld(engine.Canvas{})
	stack.DrawUI(nil, engine.UI{})

	if old.updated != 0 || old.drawn != 0 {
		t.Errorf("old base was updated %d and drawn %d times after SetBase; want 0", old.updated, old.drawn)
	}
	if next.updated != 1 || next.drawn != 2 {
		t.Errorf("new base was updated %d and drawn %d times; want 1 and 2", next.updated, next.drawn)
	}
	if overlay.done {
		t.Errorf("the overlay dropped by SetBase still got the tap")
	}
	if stack.Overlaid() {
		t.Errorf("Overlaid() after SetBase to a plain base = true; want the overlay dropped")
	}
}

func TestStack_AHeldPressThatSwappedTheBaseDoesNotReachTheNewBaseUntilLetGo(t *testing.T) {
	next := &titleLike{}
	var stack *engine.Stack
	title := &titleLike{modal: true, onTap: func() { stack.SetBase(next) }}
	stack = engine.NewStack(title)
	there := geom.Vec{X: 80, Y: 40}

	// The press lands on the title, which starts the game, and is held.
	update(t, stack, tick(engine.Input{Tap: true, Pointing: true, Point: there}))
	for range 3 {
		update(t, stack, tick(engine.Input{Pointing: true, Point: there}))
	}
	// Let go and press again.
	update(t, stack, tick(engine.Input{}))
	update(t, stack, tick(engine.Input{Tap: true, Pointing: true, Point: there}))

	want := []bool{false, false, false, false, true}
	if !slices.Equal(next.pointing, want) {
		t.Errorf("Pointing seen by the new base = %v; want %v", next.pointing, want)
	}
}

func TestStack_AModalBaseReportsOverlaidSoTheTouchControlsStayAway(t *testing.T) {
	title := &titleLike{modal: true}
	stack := engine.NewStack(title)
	if !stack.Overlaid() {
		t.Errorf("Overlaid() with a modal base and no overlays = false; want true")
	}

	title.modal = false
	if stack.Overlaid() {
		t.Errorf("Overlaid() with a base that stopped being modal = true; want false")
	}

	stack.SetBase(newRoomScene(t))
	if stack.Overlaid() {
		t.Errorf("Overlaid() with the world scene as base = true; want false")
	}
}

func TestStack_AnOverlayThatSetsANewBaseIsDroppedWithoutPanicking(t *testing.T) {
	next := &titleLike{}
	stack := engine.NewStack(&titleLike{})
	stack.Push(&swapOnTap{stack: stack, next: next})

	update(t, stack, tick(engine.Input{Tap: true}))
	update(t, stack, tick(engine.Input{}))

	if stack.Overlaid() {
		t.Errorf("Overlaid() after an overlay set a plain base = true; want false")
	}
	if next.updated != 1 {
		t.Errorf("new base was updated %d times; want 1", next.updated)
	}
}

// swapOnTap is an overlay that sets a new base on a tap and reports Done at
// once, as a menu that starts another scene might.
type swapOnTap struct {
	stack *engine.Stack
	next  engine.Scene
	done  bool
}

func (o *swapOnTap) Update(f engine.Frame) error {
	if f.Input.Tap {
		o.stack.SetBase(o.next)
		o.done = true
	}
	return nil
}
func (o *swapOnTap) DrawWorld(engine.Canvas)         {}
func (o *swapOnTap) DrawUI(*ebiten.Image, engine.UI) {}
func (o *swapOnTap) Done() bool                      { return o.done }
