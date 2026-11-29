package minigame_test

import (
	"slices"
	"testing"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/minigame"
)

// The screen is a small phone held upright, at unit 1.
const screenW, screenH, unit = 320, 568, 1

// Ticks at 60 ticks per second: the giggle lasts 0.8 s and the hearts and
// the hop-off 1.5 s.
const (
	giggleTicks = 48
	endTicks    = 90
)

// snacks are the three snacks offered, left to right.
var snacks = [3]inventory.Item{
	{ID: "berry", Icon: "berry", Snack: true},
	{ID: "cookie", Icon: "cookie", Snack: true},
	{ID: "nut", Icon: "nut", Snack: true},
}

// The icons, by where they are shown.
const (
	berryIcon = iota
	cookieIcon
	nutIcon
)

// heard stands in for the audio device: it keeps the names of the sounds
// played, in order.
type heard struct{ names []string }

func (h *heard) PlaySound(name string) { h.names = append(h.names, name) }

// round is a Snack Time overlay with a critter that likes the snack likes,
// with what it played and reported.
type round struct {
	*minigame.SnackTime
	sounds   *heard
	outcomes []critter.Outcome
}

func newRound(likes string) *round {
	r := &round{sounds: &heard{}}
	sp := &critter.Species{ID: "frog", Name: critter.Text{"en": "Frog"}, Likes: likes}
	r.SnackTime = minigame.NewSnackTime(nil, sp, snacks, r.sounds, func(o critter.Outcome) {
		r.outcomes = append(r.outcomes, o)
	})
	return r
}

// step runs one tick of 1/60 s with the input in.
func (r *round) step(t *testing.T, in engine.Input) {
	t.Helper()
	f := engine.Frame{Input: in, DT: 1.0 / 60, ScreenW: screenW, ScreenH: screenH, Unit: unit}
	if err := r.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

// wait runs n ticks with no input.
func (r *round) wait(t *testing.T, n int) {
	t.Helper()
	for range n {
		r.step(t, engine.Input{})
	}
}

// tapIcon is a tap in the middle of icon i.
func tapIcon(i int) engine.Input {
	ic := minigame.LayoutSnackTime(screenW, screenH, unit).Icons[i]
	return engine.Input{Tap: true, TapAt: geom.Vec{X: (ic.Min.X + ic.Max.X) / 2, Y: (ic.Min.Y + ic.Max.Y) / 2}}
}

func TestSnackTime_RightSnackBefriendsReportsItOnceAndClosesAfterTheHearts(t *testing.T) {
	r := newRound("cookie")

	r.step(t, tapIcon(cookieIcon))

	if !slices.Equal(r.outcomes, []critter.Outcome{critter.Befriended}) {
		t.Fatalf("outcomes after the right snack = %v, want just Befriended", r.outcomes)
	}
	if want := []string{"befriend", "hearts"}; !slices.Equal(r.sounds.names, want) {
		t.Errorf("sounds = %v, want %v", r.sounds.names, want)
	}
	if got := r.Phase(); got != minigame.Hearts {
		t.Errorf("phase = %v, want Hearts", got)
	}
	r.wait(t, endTicks-1)
	if r.Done() {
		t.Fatalf("closed before the hearts had been shown for 1.5 s")
	}
	r.wait(t, 1)
	if !r.Done() {
		t.Fatalf("still open after the hearts had been shown for 1.5 s")
	}
	r.step(t, tapIcon(cookieIcon))
	if len(r.outcomes) != 1 {
		t.Errorf("outcomes after closing = %v, want Befriended reported once", r.outcomes)
	}
}

func TestSnackTime_WrongSnackGigglesAndLetsThePlayerTryAgain(t *testing.T) {
	r := newRound("cookie")

	r.step(t, tapIcon(berryIcon))

	if want := []string{"wrong_snack"}; !slices.Equal(r.sounds.names, want) {
		t.Errorf("sounds = %v, want %v", r.sounds.names, want)
	}
	if got := r.Phase(); got != minigame.Giggling {
		t.Errorf("phase = %v, want Giggling", got)
	}
	if got := r.TriesLeft(); got != 2 {
		t.Errorf("tries left = %d, want 2", got)
	}
	if r.Done() || len(r.outcomes) != 0 {
		t.Fatalf("a wrong snack ended the round: done %v, outcomes %v", r.Done(), r.outcomes)
	}

	r.wait(t, giggleTicks)
	if got := r.Phase(); got != minigame.Choosing {
		t.Fatalf("phase after the giggle = %v, want Choosing", got)
	}
	r.step(t, tapIcon(cookieIcon))
	if !slices.Equal(r.outcomes, []critter.Outcome{critter.Befriended}) {
		t.Errorf("outcomes after the right snack on the second try = %v, want just Befriended", r.outcomes)
	}
}

func TestSnackTime_ThirdWrongSnackMakesTheCritterHopOff(t *testing.T) {
	r := newRound("cookie")

	for try := 1; try <= 2; try++ {
		r.step(t, tapIcon(berryIcon))
		r.wait(t, giggleTicks)
	}
	if len(r.outcomes) != 0 {
		t.Fatalf("outcomes after two wrong snacks = %v, want none", r.outcomes)
	}
	r.step(t, tapIcon(berryIcon))

	if !slices.Equal(r.outcomes, []critter.Outcome{critter.HoppedOff}) {
		t.Fatalf("outcomes after the third wrong snack = %v, want just HoppedOff", r.outcomes)
	}
	if got := r.Phase(); got != minigame.HoppingOff {
		t.Errorf("phase = %v, want HoppingOff", got)
	}
	if got := r.TriesLeft(); got != 0 {
		t.Errorf("tries left = %d, want 0", got)
	}
	r.wait(t, endTicks-1)
	if r.Done() {
		t.Fatalf("closed before the hop-off had been shown for 1.5 s")
	}
	r.wait(t, 1)
	if !r.Done() {
		t.Fatalf("still open after the hop-off had been shown for 1.5 s")
	}
	if len(r.outcomes) != 1 {
		t.Errorf("outcomes after closing = %v, want HoppedOff reported once", r.outcomes)
	}
}

func TestSnackTime_InputDuringTheGiggleIsIgnored(t *testing.T) {
	cases := []struct {
		name string
		in   engine.Input
	}{
		{"a second tap on the same wrong snack", tapIcon(berryIcon)},
		{"a tap on the right snack", tapIcon(cookieIcon)},
		{"a paw press", engine.Input{Paw: true}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := newRound("cookie")
			r.step(t, tapIcon(berryIcon))
			r.wait(t, giggleTicks-2)

			r.step(t, tc.in)

			if got := r.TriesLeft(); got != 2 {
				t.Errorf("tries left = %d, want still 2", got)
			}
			if len(r.outcomes) != 0 || len(r.sounds.names) != 1 {
				t.Errorf("outcomes %v and sounds %v, want none beyond the first giggle", r.outcomes, r.sounds.names)
			}
			if got := r.Phase(); got != minigame.Giggling {
				t.Errorf("phase = %v, want still Giggling", got)
			}
		})
	}
}

func TestSnackTime_LeftRightAndPawOfferTheHighlightedSnack(t *testing.T) {
	left := engine.Input{Move: geom.Vec{X: -1}}
	right := engine.Input{Move: geom.Vec{X: 1}}
	none := engine.Input{}
	cases := []struct {
		name  string
		likes string
		moves []engine.Input
	}{
		{"paw at once offers the middle snack", "cookie", nil},
		{"left offers the first snack", "berry", []engine.Input{none, left}},
		{"right offers the last snack", "nut", []engine.Input{none, right}},
		{"left twice stops at the first snack", "berry", []engine.Input{none, left, none, left}},
		{"right twice stops at the last snack", "nut", []engine.Input{none, right, none, right}},
		{"holding right moves one snack only", "cookie", []engine.Input{none, left, none, right, right, right}},
		{"right held from before the round opened does not move the highlight", "cookie", []engine.Input{right}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := newRound(tc.likes)
			for _, in := range tc.moves {
				r.step(t, in)
			}

			r.step(t, engine.Input{Paw: true})

			if !slices.Equal(r.outcomes, []critter.Outcome{critter.Befriended}) {
				t.Errorf("outcomes = %v, want the %s it likes offered and Befriended", r.outcomes, tc.likes)
			}
		})
	}
}

func TestSnackTime_MenuAndTapsOutsideTheIconsDoNothing(t *testing.T) {
	l := minigame.LayoutSnackTime(screenW, screenH, unit)
	between := geom.Vec{X: (l.Icons[0].Max.X + l.Icons[1].Min.X) / 2, Y: (l.Icons[0].Min.Y + l.Icons[0].Max.Y) / 2}
	cases := []struct {
		name string
		in   engine.Input
	}{
		{"menu", engine.Input{Menu: true}},
		{"a tap in the screen corner", engine.Input{Tap: true, TapAt: geom.Vec{X: 1, Y: 1}}},
		{"a tap on the panel between two icons", engine.Input{Tap: true, TapAt: between}},
		{"a tap on the species name", engine.Input{Tap: true, TapAt: l.Name.Min.Add(geom.Vec{X: 4, Y: 4})}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := newRound("cookie")

			r.step(t, tc.in)
			r.wait(t, endTicks)

			if r.Done() {
				t.Errorf("the round closed")
			}
			if got := r.TriesLeft(); got != 3 {
				t.Errorf("tries left = %d, want still 3", got)
			}
			if got := r.Phase(); got != minigame.Choosing {
				t.Errorf("phase = %v, want Choosing", got)
			}
			if len(r.outcomes) != 0 || len(r.sounds.names) != 0 {
				t.Errorf("outcomes %v and sounds %v, want none", r.outcomes, r.sounds.names)
			}
		})
	}
}

func TestSnackTime_DrawsEveryPhaseWithoutPanicking(t *testing.T) {
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	// The last snack's icon has no placeholder drawing.
	withUnknownIcon := snacks
	withUnknownIcon[nutIcon].Icon = "no_such_icon"
	phases := []struct {
		name  string
		likes string
		taps  []int
		want  minigame.Phase
	}{
		{"choosing", "cookie", nil, minigame.Choosing},
		{"giggle", "cookie", []int{nutIcon}, minigame.Giggling},
		{"hearts", "nut", []int{nutIcon}, minigame.Hearts},
		{"hop-off", "cookie", []int{nutIcon, nutIcon, nutIcon}, minigame.HoppingOff},
	}
	for _, icons := range []struct {
		name   string
		snacks [3]inventory.Item
	}{
		{"shipped icons", snacks},
		{"an unknown icon", withUnknownIcon},
	} {
		for _, ph := range phases {
			t.Run(icons.name+"/"+ph.name, func(t *testing.T) {
				sp := &critter.Species{ID: "frog", Name: critter.Text{"en": "Frog"}, Likes: ph.likes}
				r := &round{sounds: &heard{}}
				r.SnackTime = minigame.NewSnackTime(font, sp, icons.snacks, r.sounds, nil)
				for i, icon := range ph.taps {
					if i > 0 {
						r.wait(t, giggleTicks)
					}
					r.step(t, tapIcon(icon))
				}
				if got := r.Phase(); got != ph.want {
					t.Fatalf("phase = %v, want %v", got, ph.want)
				}
				screen := ebiten.NewImage(screenW, screenH)
				defer screen.Deallocate()

				// Draw at the start of the phase and part of the way through
				// its reaction, when the wobble and the hearts are moving.
				for range 3 {
					r.SnackTime.DrawUI(screen, engine.UI{Unit: unit})
					r.wait(t, giggleTicks/3)
				}
			})
		}
	}
}
