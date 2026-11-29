package ui

import (
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/settings"
)

// Settings is the overlay where the player switches sound, read-aloud,
// controls (tap or pad) and Peaceful mode with four big picture buttons.
//
// A tap on a button flips that setting; so does paw on the button Move left
// or right has highlighted. Every flip is reported at once to the onChange
// function given to NewSettings, which applies and stores it. The close
// button, the menu button or a tap outside the panel closes the screen.
type Settings struct {
	// font is the game's font, kept for drawing.
	font *text.GoTextFaceSource

	current  settings.Settings
	onChange func(settings.Settings)

	highlight int
	// lastMoveX is the sign of Move.X on the last tick (-1, 0 or 1), so a
	// held key or stick moves the highlight one step, not one per tick.
	lastMoveX int
	done      bool
}

// A Settings screen is an overlay on the scene stack.
var _ engine.Overlay = (*Settings)(nil)

// NewSettings returns the settings overlay showing current. onChange is
// called with the whole new settings each time the player flips one; it may
// be nil. font is the game's font.
func NewSettings(font *text.GoTextFaceSource, current settings.Settings, onChange func(settings.Settings)) *Settings {
	return &Settings{
		font:      font,
		current:   current,
		onChange:  onChange,
		highlight: noHighlight,
	}
}

// Current returns the settings as the screen shows them now.
func (s *Settings) Current() settings.Settings {
	return s.current
}

// Highlighted returns the setting button Move has highlighted, such as
// SettingSound, or -1 when none is.
func (s *Settings) Highlighted() int {
	return s.highlight
}

// Done reports whether the screen has been closed.
func (s *Settings) Done() bool {
	return s.done
}

// Update turns this tick's input into flips, highlight moves or closing the
// screen, hit-testing taps against LayoutSettings. Pointing is ignored.
func (s *Settings) Update(f engine.Frame) error {
	if s.done {
		return nil
	}
	in := f.Input
	if in.Menu {
		s.done = true
		return nil
	}
	if in.Tap {
		l := LayoutSettings(f.ScreenW, f.ScreenH, f.Unit)
		if s.tap(in, l) {
			return nil
		}
	}
	s.move(in.Move.X)
	if in.Paw && s.highlight != noHighlight {
		s.flip(s.highlight)
	}
	return nil
}

// tap handles a tap against the layout l. It reports whether the tap closed
// the screen.
func (s *Settings) tap(in engine.Input, l SettingsLayout) bool {
	if l.Close.Contains(in.TapAt) || !l.Panel.Contains(in.TapAt) {
		s.done = true
		return true
	}
	for i, r := range l.Buttons {
		if r.Contains(in.TapAt) {
			s.flip(i)
		}
	}
	return false
}

// move steps the highlight when Move.X has just been pushed left or right.
// With nothing highlighted, right highlights the first button and left the
// last; after that each push steps one button, stopping at either end.
func (s *Settings) move(x float64) {
	dir := 0
	switch {
	case x < 0:
		dir = -1
	case x > 0:
		dir = 1
	}
	pushed := dir != 0 && dir != s.lastMoveX
	s.lastMoveX = dir
	if !pushed {
		return
	}
	switch {
	case s.highlight == noHighlight && dir > 0:
		s.highlight = 0
	case s.highlight == noHighlight:
		s.highlight = settingCount - 1
	default:
		s.highlight = min(max(s.highlight+dir, 0), settingCount-1)
	}
}

// flip switches the setting of button i and reports the new settings.
func (s *Settings) flip(i int) {
	switch i {
	case SettingSound:
		s.current.Sound = !s.current.Sound
	case SettingReadAloud:
		s.current.ReadAloud = !s.current.ReadAloud
	case SettingControls:
		if s.current.Controls == settings.ControlsPad {
			s.current.Controls = settings.ControlsTap
		} else {
			s.current.Controls = settings.ControlsPad
		}
	case SettingPeaceful:
		s.current.Peaceful = !s.current.Peaceful
	}
	if s.onChange != nil {
		s.onChange(s.current)
	}
}

// DrawWorld draws nothing: the settings screen is all interface.
func (s *Settings) DrawWorld(engine.Canvas) {}
