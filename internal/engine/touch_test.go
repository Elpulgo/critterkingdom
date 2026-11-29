package engine

import (
	"strings"
	"testing"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// screen is a 1000 by 600 touch screen at one screen pixel per CSS pixel.
// Its paw button is centred at 924,524 and its gear button at 48,48.
var screen = touchLayout{screenW: 1000, screenH: 600, unit: 1}

func TestGameRejectsMissingTouchArtwork(t *testing.T) {
	if _, err := NewGame(nil, Options{}); err == nil || !strings.Contains(err.Error(), "paw_button") {
		t.Fatalf("got %v, want missing paw artwork", err)
	}
}

func touchAt(id ebiten.TouchID, x, y float64) touchPoint {
	return touchPoint{id: id, pos: geom.Vec{X: x, Y: y}}
}

func TestTouch_TheNewestFingerOnTheWorldSteers(t *testing.T) {
	var tc touchControls
	first, second := touchAt(1, 600, 200), touchAt(2, 700, 300)
	ticks := []struct {
		name    string
		fingers []touchPoint
		want    geom.Vec
	}{
		{"one finger", []touchPoint{first}, geom.Vec{X: 600, Y: 200}},
		{"a second finger takes over", []touchPoint{second, first}, geom.Vec{X: 700, Y: 300}},
		{"the first steers again when the second lifts", []touchPoint{first}, geom.Vec{X: 600, Y: 200}},
	}
	for _, tk := range ticks {
		in := tc.step(tk.fingers, screen)
		if !in.pointing || in.point != tk.want {
			t.Fatalf("%s: pointing %v at %v, want pointing at %v", tk.name, in.pointing, in.point, tk.want)
		}
	}
}

func TestTouch_ThePawButtonPressesOnceWhenAFingerLandsOnIt(t *testing.T) {
	var tc touchControls
	tc.step([]touchPoint{touchAt(1, 600, 200)}, screen) // the first touch shows the buttons
	tc.step(nil, screen)

	onButton := []touchPoint{touchAt(2, 924, 524)}
	if in := tc.step(onButton, screen); !in.paw || in.pointing {
		t.Fatalf("finger lands on the button: paw %v, pointing %v; want paw and no walking", in.paw, in.pointing)
	}
	if in := tc.step(onButton, screen); in.paw {
		t.Fatalf("finger held on the button: paw pressed again, want one press per tap")
	}
}

func TestTouch_TheLeftHalfSteersWithAPadOnlyWhenThePadIsEnabled(t *testing.T) {
	// The finger touches down at 100,500 and slides right by 0.9 of the pad's
	// radius of 64.
	down, slid := touchAt(1, 100, 500), touchAt(1, 157.6, 500)
	tests := []struct {
		name         string
		pad          bool
		wantMove     geom.Vec
		wantPointing bool
	}{
		{"with the pad the finger steers right", true, geom.Vec{X: 1}, false},
		{"without the pad the finger walks to where it is", false, geom.Vec{}, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			tc := touchControls{padEnabled: tt.pad}
			tc.step([]touchPoint{down}, screen)
			in := tc.step([]touchPoint{slid}, screen)
			if in.move != tt.wantMove || in.pointing != tt.wantPointing {
				t.Errorf("move %v, pointing %v; want move %v, pointing %v", in.move, in.pointing, tt.wantMove, tt.wantPointing)
			}
		})
	}
}

func TestTouch_AFingerLandingAnywhereTapsOnceWhereItLanded(t *testing.T) {
	tests := []struct {
		name string
		pad  bool
		at   touchPoint
	}{
		{"on the world", false, touchAt(2, 600, 200)},
		{"on the paw button", false, touchAt(2, 924, 524)},
		{"on the pad half with the pad enabled", true, touchAt(2, 100, 500)},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			tc := touchControls{padEnabled: tt.pad}
			tc.step([]touchPoint{touchAt(1, 700, 100)}, screen) // the first touch shows the buttons
			tc.step(nil, screen)

			if in := tc.step([]touchPoint{tt.at}, screen); !in.tap || in.tapAt != tt.at.pos {
				t.Fatalf("finger lands: tap %v at %v, want a tap at %v", in.tap, in.tapAt, tt.at.pos)
			}
			if in := tc.step([]touchPoint{tt.at}, screen); in.tap {
				t.Fatalf("finger held: tapped again, want one tap per touch")
			}
		})
	}
}

func TestTouch_UnderAnOverlayANewFingerOnlyTaps(t *testing.T) {
	// The pad finger touches down at 100,500 and slides right by 0.9 of the
	// pad's radius of 64.
	tests := []struct {
		name       string
		down, slid touchPoint
	}{
		{"on the paw button", touchAt(2, 924, 524), touchAt(2, 924, 524)},
		{"on the pad half", touchAt(2, 100, 500), touchAt(2, 157.6, 500)},
		{"on the world", touchAt(2, 600, 200), touchAt(2, 620, 200)},
		{"on the gear button", touchAt(2, 48, 48), touchAt(2, 105.6, 48)},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			tc := touchControls{padEnabled: true}
			tc.step([]touchPoint{touchAt(1, 700, 100)}, screen) // the first touch shows the buttons
			tc.step(nil, screen)
			tc.modal = true

			in := tc.step([]touchPoint{tt.down}, screen)
			if !in.tap || in.tapAt != tt.down.pos {
				t.Fatalf("finger lands: tap %v at %v, want a tap at %v", in.tap, in.tapAt, tt.down.pos)
			}
			if in.paw || in.settings || in.pointing || !in.move.IsZero() {
				t.Fatalf("finger lands: paw %v, settings %v, pointing %v, move %v; want none", in.paw, in.settings, in.pointing, in.move)
			}
			if in := tc.step([]touchPoint{tt.slid}, screen); in.paw || in.pointing || !in.move.IsZero() {
				t.Fatalf("finger slides: paw %v, pointing %v, move %v; want none", in.paw, in.pointing, in.move)
			}

			// The overlay closes while the finger is still down: it keeps
			// doing nothing until it lifts.
			tc.modal = false
			if in := tc.step([]touchPoint{tt.slid}, screen); in.paw || in.pointing || !in.move.IsZero() {
				t.Fatalf("finger held after the overlay closed: paw %v, pointing %v, move %v; want none", in.paw, in.pointing, in.move)
			}
		})
	}
}

func TestTouch_SwitchingThePadOffMidHoldStopsTheSteeringAndTheNextFingerPoints(t *testing.T) {
	g, err := NewGame(nil, Options{UIImages: touchArtwork()})
	if err != nil {
		t.Fatalf("NewGame: %v", err)
	}
	g.SetTouchPad(true)
	tc := &g.input.touch

	// The finger touches down at 100,500 and slides right by 0.9 of the pad's
	// radius of 64.
	down, slid := touchAt(1, 100, 500), touchAt(1, 157.6, 500)
	tc.step([]touchPoint{down}, screen)
	if in := tc.step([]touchPoint{slid}, screen); in.move != (geom.Vec{X: 1}) || in.pointing {
		t.Fatalf("pad switched on: move %v, pointing %v; want the finger to steer right", in.move, in.pointing)
	}

	g.SetTouchPad(false)
	for _, tick := range []string{"the tick of the switch", "the finger still held"} {
		if in := tc.step([]touchPoint{slid}, screen); !in.move.IsZero() || in.pointing {
			t.Fatalf("pad switched off, %s: move %v, pointing %v; want the finger to do nothing", tick, in.move, in.pointing)
		}
	}

	tc.step(nil, screen) // the finger lifts
	next := touchAt(2, 100, 500)
	if in := tc.step([]touchPoint{next}, screen); !in.move.IsZero() || !in.pointing || in.point != next.pos {
		t.Fatalf("next finger on the left half: move %v, pointing %v at %v; want it to walk to %v", in.move, in.pointing, in.point, next.pos)
	}
}

// gearPress is what one device asked for on one tick, as far as the gear
// button is concerned.
type gearPress struct {
	settings, paw, pointing bool
	move                    geom.Vec
}

func TestGear_PressingTheGearAsksForTheSettingsOnceAndNeverWalksTheCritter(t *testing.T) {
	// The press lands on the gear at 48,48 and slides right by 0.9 of the
	// pad's radius of 64, far enough to steer the pad or walk there.
	down, slid := geom.Vec{X: 48, Y: 48}, geom.Vec{X: 105.6, Y: 48}
	fingerOn := func(pad bool) func(at geom.Vec, landing bool) gearPress {
		tc := touchControls{padEnabled: pad}
		return func(at geom.Vec, _ bool) gearPress {
			in := tc.step([]touchPoint{{id: 1, pos: at}}, screen)
			return gearPress{in.settings, in.paw, in.pointing, in.move}
		}
	}
	tests := []struct {
		name  string
		press func(at geom.Vec, landing bool) gearPress
	}{
		{"a finger with the pad off", fingerOn(false)},
		{"a finger with the pad on, although the gear lies in the pad's half", fingerOn(true)},
		{"a left click", func() func(at geom.Vec, landing bool) gearPress {
			var m mouseControls
			return func(at geom.Vec, landing bool) gearPress {
				in := m.step(true, landing, at, screen, false)
				return gearPress{settings: in.settings, pointing: in.pointing}
			}
		}()},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := tt.press(down, true); got != (gearPress{settings: true}) {
				t.Fatalf("press lands on the gear: %+v; want settings only", got)
			}
			if got := tt.press(down, false); got != (gearPress{}) {
				t.Fatalf("press held on the gear: %+v; want nothing", got)
			}
			if got := tt.press(slid, false); got != (gearPress{}) {
				t.Fatalf("press held and slid off the gear: %+v; want nothing", got)
			}
		})
	}
}

// touchArtwork is a stand-in for every image NewGame needs: the touch tests
// never look at the pictures, only at what the fingers do.
func touchArtwork() map[string]*ebiten.Image {
	images := make(map[string]*ebiten.Image)
	for _, name := range []string{"paw_button", "joystick_ring", "joystick_knob", gearImage} {
		images[name] = ebiten.NewImage(1, 1)
	}
	return images
}

// padGame returns a game made with the touch pad on, as -pad or ?pad=1 starts
// it, whose touch screen is the 1000 by 600 screen.
func padGame(t *testing.T) *Game {
	t.Helper()
	g, err := NewGame(nil, Options{TouchPad: true, UIImages: touchArtwork()})
	if err != nil {
		t.Fatalf("NewGame: %v", err)
	}
	g.screenW, g.screenH, g.unit = 1000, 600, 1
	return g
}

func TestGame_WithThePadTurnedOffDuringPlayATouchInThePadZoneWalksThere_AndTurnedOnAgainItSteers(t *testing.T) {
	// The finger touches down at 100,500 on the pad half and slides right by
	// 0.9 of the pad's radius of 64.
	down, slid := touchAt(1, 100, 500), touchAt(1, 157.6, 500)
	g := padGame(t)
	tc := &g.input.touch

	g.SetTouchPad(false)
	tc.step([]touchPoint{down}, g.touchLayout())
	in := tc.step([]touchPoint{slid}, g.touchLayout())
	if !in.pointing || in.point != slid.pos || !in.move.IsZero() {
		t.Fatalf("pad off: pointing %v at %v, move %v; want pointing at %v and no move", in.pointing, in.point, in.move, slid.pos)
	}
	tc.step(nil, g.touchLayout())

	g.SetTouchPad(true)
	tc.step([]touchPoint{down}, g.touchLayout())
	in = tc.step([]touchPoint{slid}, g.touchLayout())
	if in.pointing || in.move != (geom.Vec{X: 1}) {
		t.Fatalf("pad on again: pointing %v, move %v; want move %v and no pointing", in.pointing, in.move, geom.Vec{X: 1})
	}
}

func TestGame_AFingerSteeringWithThePadStopsWhenThePadIsTurnedOff(t *testing.T) {
	down, slid := touchAt(1, 100, 500), touchAt(1, 157.6, 500)
	g := padGame(t)
	tc := &g.input.touch
	tc.step([]touchPoint{down}, g.touchLayout())
	if in := tc.step([]touchPoint{slid}, g.touchLayout()); in.move != (geom.Vec{X: 1}) {
		t.Fatalf("before the pad is turned off: move %v; want %v", in.move, geom.Vec{X: 1})
	}

	g.SetTouchPad(false)
	if in := tc.step([]touchPoint{slid}, g.touchLayout()); in.pointing || !in.move.IsZero() {
		t.Fatalf("finger held after the pad is turned off: pointing %v, move %v; want neither", in.pointing, in.move)
	}
}
