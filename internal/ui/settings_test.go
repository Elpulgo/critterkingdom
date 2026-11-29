package ui_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/settings"
	"github.com/Elpulgo/critterkingdom/internal/ui"
)

func TestLayoutSettings_EveryButtonIsABigTouchTargetOnScreenAndApartFromTheOthers(t *testing.T) {
	cases := []struct {
		name             string
		screenW, screenH float64
		unit             float64
		// least is 64 CSS px in screen pixels.
		least float64
	}{
		{"phone held upright", 320, 480, 1, 64},
		{"laptop", 1024, 768, 1, 64},
		{"iPad at unit 2", 2048, 1536, 2, 128},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			l := ui.LayoutSettings(tc.screenW, tc.screenH, tc.unit)

			targets := append(l.Buttons[:], l.Close)
			for i, r := range targets {
				if w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y; w < tc.least || h < tc.least {
					t.Errorf("target %d is %.0fx%.0f screen px, want at least %.0f each way", i, w, h, tc.least)
				}
				if r.Min.X < 0 || r.Min.Y < 0 || r.Max.X > tc.screenW || r.Max.Y > tc.screenH {
					t.Errorf("target %d at %v is off the %.0fx%.0f screen", i, r, tc.screenW, tc.screenH)
				}
				for j, o := range targets[:i] {
					if r.Min.X < o.Max.X && o.Min.X < r.Max.X && r.Min.Y < o.Max.Y && o.Min.Y < r.Max.Y {
						t.Errorf("targets %d at %v and %d at %v overlap", j, o, i, r)
					}
				}
			}
		})
	}
}

// openSettings returns the settings screen showing current, and the list of
// settings it has reported through onChange so far.
func openSettings(t *testing.T, current settings.Settings) (*ui.Settings, *[]settings.Settings) {
	t.Helper()
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	var reported []settings.Settings
	s := ui.NewSettings(font, current, func(n settings.Settings) { reported = append(reported, n) })
	return s, &reported
}

// tick runs one tick of s on the phone screen the dialogue tests use.
func tick(t *testing.T, s *ui.Settings, in engine.Input) {
	t.Helper()
	f := engine.Frame{Input: in, DT: 1.0 / 60, ScreenW: screenW, ScreenH: screenH, Unit: unit}
	if err := s.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

// centre is the middle of r.
func centre(r geom.Rect) geom.Vec {
	return geom.Vec{X: (r.Min.X + r.Max.X) / 2, Y: (r.Min.Y + r.Max.Y) / 2}
}

func TestSettings_TappingAButtonFlipsOnlyItsOwnSettingAndReportsIt(t *testing.T) {
	cases := []struct {
		name   string
		button int
		want   settings.Settings
	}{
		{"sound", ui.SettingSound, settings.Settings{Sound: false, ReadAloud: true, Controls: settings.ControlsTap, Peaceful: false}},
		{"read-aloud", ui.SettingReadAloud, settings.Settings{Sound: true, ReadAloud: false, Controls: settings.ControlsTap, Peaceful: false}},
		{"controls", ui.SettingControls, settings.Settings{Sound: true, ReadAloud: true, Controls: settings.ControlsPad, Peaceful: false}},
		{"Peaceful mode", ui.SettingPeaceful, settings.Settings{Sound: true, ReadAloud: true, Controls: settings.ControlsTap, Peaceful: true}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s, reported := openSettings(t, settings.Defaults())
			l := ui.LayoutSettings(screenW, screenH, unit)

			tick(t, s, tapAt(centre(l.Buttons[tc.button])))

			if len(*reported) != 1 || (*reported)[0] != tc.want {
				t.Fatalf("reported %+v, want exactly one change to %+v", *reported, tc.want)
			}
			if got := s.Current(); got != tc.want {
				t.Errorf("screen shows %+v, want %+v", got, tc.want)
			}
			if s.Done() {
				t.Error("the screen closed after a tap on a setting, want it to stay open")
			}
		})
	}
}

func TestSettings_MoveHighlightsAButtonAndPawFlipsIt_ControlsAlternateTapAndPad(t *testing.T) {
	s, reported := openSettings(t, settings.Defaults())
	right := engine.Input{Move: geom.Vec{X: 1}}
	left := engine.Input{Move: geom.Vec{X: -1}}

	// Three pushes right reach the controls button; a key held for a second
	// tick does not move it further.
	tick(t, s, right)
	tick(t, s, engine.Input{})
	tick(t, s, right)
	tick(t, s, engine.Input{})
	tick(t, s, right)
	tick(t, s, right)
	if got := s.Highlighted(); got != ui.SettingControls {
		t.Fatalf("after three pushes right button %d is highlighted, want the controls button %d", got, ui.SettingControls)
	}

	tick(t, s, engine.Input{Paw: true})
	tick(t, s, engine.Input{Paw: true})
	pad := settings.Settings{Sound: true, ReadAloud: true, Controls: settings.ControlsPad}
	tapToWalk := settings.Settings{Sound: true, ReadAloud: true, Controls: settings.ControlsTap}
	if want := []settings.Settings{pad, tapToWalk}; len(*reported) != 2 || (*reported)[0] != want[0] || (*reported)[1] != want[1] {
		t.Fatalf("two paws on controls reported %+v, want %+v", *reported, want)
	}

	tick(t, s, engine.Input{})
	tick(t, s, left)
	tick(t, s, engine.Input{Paw: true})
	noReadAloud := settings.Settings{Sound: true, ReadAloud: false, Controls: settings.ControlsTap}
	if got := s.Current(); got != noReadAloud {
		t.Errorf("after a push left and paw the screen shows %+v, want read-aloud off: %+v", got, noReadAloud)
	}
}

func TestSettings_CloseButtonMenuOrATapOutsideThePanelClosesWithoutChangingAnything(t *testing.T) {
	l := ui.LayoutSettings(screenW, screenH, unit)
	cases := []struct {
		name string
		in   engine.Input
	}{
		{"close button", tapAt(centre(l.Close))},
		{"menu button", engine.Input{Menu: true}},
		{"tap outside the panel", corner},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s, reported := openSettings(t, settings.Defaults())

			tick(t, s, tc.in)

			if !s.Done() {
				t.Error("the screen is still open, want it closed")
			}
			if len(*reported) != 0 || s.Current() != settings.Defaults() {
				t.Errorf("closing reported %+v and shows %+v, want nothing changed", *reported, s.Current())
			}
		})
	}
}
